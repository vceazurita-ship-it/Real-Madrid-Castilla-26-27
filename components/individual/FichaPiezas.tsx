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
import { ChevronRight, Film, Play } from "lucide-react";

import type { RatedEntry } from "@/lib/ratings/compute";
import { enApp, normalizaClipsCastilla, type DocClipsCastilla, type JugadorClipsPropios, type PartidoClipsPropios } from "@/lib/opta-clips-castilla";
import { normalizePlayerName } from "@/lib/playerImages";

export type Sesion = { FECHA: string; OBJETIVO_OFENSIVO: string; OBJETIVO_DEFENSIVO: string; OBJETIVO_MENTAL: string; MODALIDAD?: string; QUIEN?: string };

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

export function DeUnVistazo({ entradas, sesiones, hoy, alTab }: { entradas: RatedEntry[]; sesiones: Sesion[]; hoy: string; alTab: (t: "valoraciones" | "seguimiento" | "mejora" | "opta") => void }) {
  const conNota = entradas.filter((e) => e.entry.rating > 0);
  const media = conNota.length ? conNota.reduce((s, e) => s + e.entry.rating, 0) / conNota.length : null;
  const ult3 = conNota.slice(-3);
  const media3 = ult3.length === 3 ? ult3.reduce((s, e) => s + e.entry.rating, 0) / 3 : null;
  const minutos = entradas.reduce((s, e) => s + (e.entry.minutes || 0), 0);
  const titular = entradas.filter((e) => e.entry.starter).length;
  const ultimo = entradas.at(-1) ?? null;
  const ultimaSesion = sesiones.map((s) => isoDe(s.FECHA)).filter(Boolean).sort().at(-1) ?? "";
  const dias = ultimaSesion && hoy ? diasEntre(ultimaSesion, hoy) : null;
  const linea = conNota.slice(-10);

  const tarjetas: { k: string; tab: "valoraciones" | "seguimiento"; titulo: string; cifra: string; pie: string; extra?: React.ReactNode; color?: string }[] = [];
  if (media != null)
    tarjetas.push({
      k: "nota",
      tab: "valoraciones",
      titulo: "Nota del cuerpo técnico",
      cifra: coma(media),
      color: colorNota(media),
      pie: `media en ${conNota.length} partidos${media3 != null ? ` · últimos 3: ${coma(media3)} (${media3 - media >= 0 ? "+" : "−"}${coma(Math.abs(media3 - media))})` : ""}`,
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

export function ResumenSeguimiento({ sesiones }: { sesiones: Sesion[] }) {
  const datos = useMemo(() => {
    const porMes = new Map<string, Record<string, number>>();
    const total: Record<string, number> = { OBJETIVO_OFENSIVO: 0, OBJETIVO_DEFENSIVO: 0, OBJETIVO_MENTAL: 0 };
    const formatos = new Map<string, number>();
    for (const s of sesiones) {
      const iso = isoDe(s.FECHA);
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
    const meses = [...porMes.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-8);
    return { meses, total, formatos: [...formatos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3) };
  }, [sesiones]);
  if (sesiones.length < 3 || !datos.meses.length) return null;
  const max = Math.max(1, ...datos.meses.map(([, f]) => f.n));
  const mas = [...TIPOS].sort((a, b) => datos.total[b.k] - datos.total[a.k])[0];

  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-sm text-white/80">
        Lo más trabajado: <b style={{ color: mas.c }}>{mas.t.toLowerCase()}</b>, en {datos.total[mas.k]} de {sesiones.length} sesiones
        {datos.formatos.length ? <> · formato: {datos.formatos.map(([f, n]) => `${f.toLowerCase()} ${n}`).join(" · ")}</> : null}.
      </p>
      <div className="mt-3 flex min-w-0 items-end gap-2" role="img" aria-label="Sesiones por mes, por objetivo">
        {datos.meses.map(([mes, f]) => (
          <div key={mes} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className="text-[11px] tabular-nums text-white/60">{f.n}</span>
            <div className="flex w-full max-w-[42px] flex-col-reverse overflow-hidden rounded-md bg-white/[0.05]" style={{ height: 90 }}>
              {TIPOS.map((t) => {
                const suma = TIPOS.reduce((s, x) => s + f[x.k], 0) || 1;
                const alto = (f.n / max) * 90 * (f[t.k] / suma);
                return alto > 0 ? <div key={t.k} style={{ height: alto, background: t.c, opacity: 0.85 }} title={`${t.t}: ${f[t.k]}`} /> : null;
              })}
            </div>
            <span className="text-[11px] text-white/55">{MESES[Number(mes.slice(5, 7)) - 1]}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60">
        {TIPOS.map((t) => (
          <span key={t.k}>
            <b style={{ color: t.c }}>■</b> {t.t} {datos.total[t.k]}
          </span>
        ))}
        <span className="text-white/45">· sesiones por mes; una sesión puede trabajar varios objetivos</span>
      </p>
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

/** Sus partidos en `opta:clips-castilla` (sólo administrador). `onCuenta`: cuántos partidos, para que la pestaña sepa si hay algo. */
export function ClipsOptaJugador({ nombres, onCuenta }: { nombres: string[]; onCuenta?: (n: number) => void }) {
  const [doc, setDoc] = useState<DocClipsCastilla | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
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

  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="flex items-center gap-1.5 text-sm font-semibold text-white/85">
            <Film size={15} className="text-[#C8A96B]" aria-hidden /> Sus partidos en vídeo · Opta
          </h4>
          <p className="text-[11px] text-white/55">Cada acción suya del partido, cortada sola del vídeo de Opta; el vídeo completo las junta seguidas.</p>
        </div>
        <Link href="/laboratorio/clips-propios" className="rounded-xl border border-white/12 px-3 py-1.5 text-xs text-white/75 transition hover:border-white/25 hover:text-white">
          Ver y montar sus clips
        </Link>
      </div>
      <ul className="grid min-w-0 gap-3 md:grid-cols-2">
        {suyos.map(({ p, j }) => {
          const clave = `${p.partido}|${j.playerId}`;
          return (
            <li key={clave} className="min-w-0 rounded-xl border border-white/10 bg-black/10 p-3">
              <p className="text-sm font-semibold text-white">
                {p.rival}
                {p.marcador ? <span className="ml-1.5 font-normal tabular-nums text-white/60">{p.marcador}</span> : null}
              </p>
              <p className="text-[12px] text-white/60">
                {fechaCorta(isoDe(p.fecha))} · {j.minutos}′ · {j.clips.length} {j.clips.length === 1 ? "clip" : "clips"}
                {j.rol ? ` · ${j.rol}` : ""}
              </p>
              {j.metricas.length > 0 && (
                <p className="mt-1 text-[11px] text-white/55">{j.metricas.slice(0, 4).map((m) => `${m.label} ${m.valor}`).join(" · ")}</p>
              )}
              {j.completo &&
                (abierto === clave ? (
                  <video className="mt-2 aspect-video w-full rounded-lg bg-black" src={enApp(j.completo.ruta)} controls autoPlay playsInline preload="metadata" />
                ) : (
                  <button type="button" onClick={() => setAbierto(clave)} className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 text-xs font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/20">
                    <Play size={13} aria-hidden /> Ver el vídeo completo ({Math.round(j.completo.segundos / 60)}′)
                  </button>
                ))}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  BORRADOR DEL INFORME                                               */
/* ------------------------------------------------------------------ */

export type BorradorInforme = { RESUMEN_EJECUTIVO: string; FORTALEZAS_INFORME: string; ASPECTOS_MEJORA_INFORME: string; OBJETIVOS: string; OBSERVACIONES_FINALES: string };

/** Lo que ya hay en la ficha, escrito como informe (sólo lo que tiene dato). */
export function borradorInforme(o: { nombre: string; puesto: string; entradas: RatedEntry[]; sesiones: Sesion[]; conBalon?: string; sinBalon?: string; mental?: string }): BorradorInforme {
  const conNota = o.entradas.filter((e) => e.entry.rating > 0);
  const media = conNota.length ? conNota.reduce((s, e) => s + e.entry.rating, 0) / conNota.length : null;
  const ult3 = conNota.slice(-3);
  const media3 = ult3.length === 3 ? ult3.reduce((s, e) => s + e.entry.rating, 0) / 3 : null;
  const minutos = o.entradas.reduce((s, e) => s + (e.entry.minutes || 0), 0);
  const mejor = [...conNota].sort((a, b) => b.entry.rating - a.entry.rating)[0];
  const resumen = [
    `${o.nombre}${o.puesto ? `, ${o.puesto.toLowerCase()}` : ""}.`,
    o.entradas.length ? `${minutos}′ en ${o.entradas.length} partidos.` : "",
    media != null ? `Nota media del cuerpo técnico ${coma(media)} en ${conNota.length} partidos${media3 != null ? `; ${coma(media3)} en los últimos 3` : ""}.` : "",
    mejor ? `Su mejor partido: ${mejor.match.opponent} (${coma(mejor.entry.rating)}).` : "",
    o.sesiones.length ? `${o.sesiones.length} sesiones de seguimiento.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const aspectos = [
    o.conBalon?.trim() ? `Con balón:\n${o.conBalon.trim()}` : "",
    o.sinBalon?.trim() ? `Sin balón:\n${o.sinBalon.trim()}` : "",
    o.mental?.trim() ? `Mental:\n${o.mental.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const vistos = new Set<string>();
  const objetivos: string[] = [];
  for (const s of o.sesiones.slice(0, 8))
    for (const k of ["OBJETIVO_OFENSIVO", "OBJETIVO_DEFENSIVO", "OBJETIVO_MENTAL"] as const) {
      const t = String(s[k] ?? "").trim();
      const llave = t.toLowerCase();
      if (t && !vistos.has(llave) && objetivos.length < 6) {
        vistos.add(llave);
        objetivos.push(`- ${t}`);
      }
    }
  return { RESUMEN_EJECUTIVO: resumen, FORTALEZAS_INFORME: "", ASPECTOS_MEJORA_INFORME: aspectos, OBJETIVOS: objetivos.join("\n"), OBSERVACIONES_FINALES: "" };
}

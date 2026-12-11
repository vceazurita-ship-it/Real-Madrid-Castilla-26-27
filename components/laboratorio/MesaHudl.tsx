"use client";

/**
 * LA MESA DE HUDL (11/12/2026) · Clips rival → Listas de Hudl · sólo administrador.
 *
 * El analista: «el proceso va a ser: yo lo mando a Hudl y desde ahí lo hacemos
 * clipeado; que se pueda obtener clipeado el vídeo de cada jugador que yo mande».
 * Arriba de la subsección, de TODOS los rivales a la vez:
 *   - los cuatro pasos (mandar a Hudl → cortar → montar → revisar y publicar),
 *     con cuántas listas hay en cada uno;
 *   - cada lista mandada, con su paso (lib/hudl-clips.ts → pasoDeLista) y
 *     «Abrir», que lleva a la pestaña de su rival;
 *   - lo mandado a Hudl que no entra, con el porqué y cómo arreglarlo
 *     (`sinLeer`, lo apunta scripts/hudl-clips-rival.mjs);
 *   - «Pedir a Hudl» para no esperar a la noche.
 */

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Clapperboard, Film, MonitorPlay, Scissors, Send } from "lucide-react";

import { BotonPedir } from "@/components/rivals/ClipsDeHudl";
import { montajePendiente, type DocEdicionClips } from "@/lib/clips-edicion";
import { esDelEquipo, pasoDeLista, type DocHudlClips, type PasoHudl } from "@/lib/hudl-clips";
import { nombreDeLista, type DocHudlMontaje } from "@/lib/hudl-montaje";

const ORO = "#C8A96B";
const TONO: Record<PasoHudl["tono"], string> = { espera: "#9AA4B2", marcha: "#E8B44F", bien: "#3FBF9B", mal: "#E8735F" };

const PASOS = [
  { icono: Send, titulo: "Lo mandas a Hudl", detalle: "Una lista «RIVAL - JUGADOR» con sus clips de Wyscout" },
  { icono: Scissors, titulo: "Se corta", detalle: "Cada clip, con 8 s de margen para alargarlo" },
  { icono: Film, titulo: "Se monta", detalle: "Carátula, rótulo por clip y capítulos" },
  { icono: MonitorPlay, titulo: "Lo revisas y publicas", detalle: "Editor, YouTube y descarga" },
] as const;

const haceRato = (iso?: string) => {
  if (!iso) return "";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!(min >= 0)) return "";
  if (min < 60) return `hace ${Math.max(1, min)} min`;
  if (min < 48 * 60) return `hace ${Math.round(min / 60)} h`;
  return `el ${new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" })}`;
};

export function MesaHudl({
  docHudl,
  montaje,
  ediciones,
  rivalElegido,
  onAbrir,
  escudoDe,
}: {
  docHudl: DocHudlClips | null;
  montaje: DocHudlMontaje | null;
  ediciones: DocEdicionClips;
  rivalElegido: string;
  onAbrir: (rival: string) => void;
  escudoDe: (equipo: string) => string | null;
}) {
  const [todas, setTodas] = useState(false);
  const [verSinLeer, setVerSinLeer] = useState(false);

  const filas = useMemo(() => {
    const lista = Object.entries(docHudl?.listas ?? {}).map(([id, l]) => {
      const m = montaje?.listas[id] ?? null;
      const e = ediciones.jugadores[id] ?? null;
      const paso = pasoDeLista(l, m, Boolean(e?.youtube), montajePendiente(e, m?.montaje));
      return { id, l, m, paso, nombre: m?.jugador || nombreDeLista(l) || l.titulo, cuando: m?.en ?? l.bajadaEn ?? l.actualizada ?? "" };
    });
    /* Lo que está en marcha o falla, primero; luego lo más reciente. */
    const peso = (p: PasoHudl) => (p.tono === "mal" ? 0 : p.tono === "marcha" ? 1 : p.tono === "espera" ? 2 : 3);
    return lista.sort((a, b) => peso(a.paso) - peso(b.paso) || String(b.cuando).localeCompare(String(a.cuando)));
  }, [docHudl, montaje, ediciones]);

  const porPaso = [1, 2, 3, 4].map((n) => filas.filter((f) => f.paso.paso === n).length);
  const sinLeer = docHudl?.sinLeer ?? [];
  const visibles = todas ? filas : filas.slice(0, 6);

  return (
    <section aria-label="Mesa de Hudl" className="relative mt-4 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.015] p-4 shadow-[0_20px_60px_-34px_rgba(0,0,0,0.8)] sm:p-5">
      <div className="pointer-events-none absolute -left-20 -top-24 h-56 w-56 rounded-full blur-3xl" style={{ background: ORO, opacity: 0.1 }} />

      <header className="relative flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.18em]" style={{ color: ORO }}>
            Tu mesa de Hudl
          </p>
          <h2 className="mt-0.5 text-lg font-black tracking-tight text-white sm:text-xl">Lo que mandas a Hudl sale cortado y montado</h2>
          <p className="mt-0.5 text-[12px] text-white/55">
            {filas.length} {filas.length === 1 ? "lista" : "listas"} de {new Set(filas.map((f) => f.l.rival)).size} rivales
            {docHudl?.revisadoEn ? ` · Hudl revisado ${haceRato(docHudl.revisadoEn)}` : docHudl?.actualizado ? ` · al día ${haceRato(docHudl.actualizado)}` : ""} · cada noche y al pedirlo
          </p>
        </div>
        <BotonPedir faltan={0} />
      </header>

      {/* Los cuatro pasos, con cuántas listas hay en cada uno. */}
      <ol className="relative mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {PASOS.map((p, i) => {
          const Icono = p.icono;
          return (
            <li key={p.titulo} className="relative flex min-w-0 items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#0B0F14]" style={{ background: `linear-gradient(135deg, ${ORO}, #E9D3A0)` }}>
                <Icono className="h-4 w-4" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-[12.5px] font-bold leading-tight text-white">
                  {i + 1}. {p.titulo}
                </span>
                <span className="block text-[11px] leading-snug text-white/50">{p.detalle}</span>
              </span>
              <span className="ml-auto shrink-0 text-xl font-black tabular-nums leading-none text-white/85" title={`${porPaso[i]} listas en este paso`}>
                {porPaso[i]}
              </span>
            </li>
          );
        })}
      </ol>

      {filas.length > 0 ? (
        <ul className="relative mt-4 divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/10">
          {visibles.map(({ id, l, paso, nombre }) => {
            const escudo = escudoDe(l.rival);
            const suya = Boolean(rivalElegido) && esDelEquipo(l, rivalElegido);
            return (
              <li key={id} className={`flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5 sm:flex-nowrap ${suya ? "bg-[#C8A96B]/[0.06]" : ""}`}>
                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                  {escudo ? <img src={escudo} alt="" className="h-7 w-7 shrink-0 object-contain" /> : <Clapperboard className="h-5 w-5 shrink-0 text-white/40" aria-hidden />}
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-bold text-white">{nombre}</span>
                    <span className="block truncate text-[11px] text-white/50">
                      {l.rival} · «{l.titulo}»
                    </span>
                  </span>
                </span>
                {/* Los cuatro tramos del camino: hechos en su color, el actual con su tono. */}
                <span className="flex w-full items-center gap-2 sm:w-auto">
                  <span className="flex w-24 shrink-0 gap-1" aria-hidden>
                    {[1, 2, 3, 4].map((n) => (
                      <span key={n} className="h-1.5 flex-1 rounded-full" style={{ background: n < paso.paso ? TONO.bien : n === paso.paso ? TONO[paso.tono] : "rgb(var(--rmcf-ink-rgb) / 0.12)" }} />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold sm:w-44 sm:flex-none" style={{ color: TONO[paso.tono] }} title={paso.texto}>
                    {paso.tono === "bien" ? <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> : paso.tono === "mal" ? <AlertTriangle className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> : null}
                    {paso.texto}
                  </span>
                  <button
                    type="button"
                    onClick={() => onAbrir(l.rival)}
                    className="inline-flex min-h-9 shrink-0 items-center rounded-lg border border-white/15 px-3 text-[12px] font-semibold text-white/80 hover:border-[#C8A96B]/60 hover:text-white max-sm:min-h-10"
                  >
                    Abrir
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="relative mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[12.5px] text-white/65">
          Aún no hay listas. Crea en Hudl una lista titulada «RIVAL - JUGADOR» (por ejemplo «ZARAGOZA - JARDI») con sus clips de Wyscout y pulsa «Pedir a Hudl».
        </p>
      )}
      {filas.length > 6 && (
        <button type="button" onClick={() => setTodas((t) => !t)} className="relative mt-2 inline-flex min-h-9 items-center gap-1 text-[12px] font-semibold text-white/65 hover:text-white">
          <ChevronDown className={`h-4 w-4 transition-transform ${todas ? "rotate-180" : ""}`} aria-hidden /> {todas ? "Ver menos" : `Ver las ${filas.length}`}
        </button>
      )}

      {sinLeer.length > 0 && (
        <div className="relative mt-4 rounded-xl border border-amber-300/30 bg-amber-400/[0.07] p-3">
          <button type="button" onClick={() => setVerSinLeer((v) => !v)} aria-expanded={verSinLeer} className="flex w-full items-center gap-2 text-left">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />
            <span className="min-w-0 flex-1 text-[12.5px] font-semibold text-amber-100">
              {sinLeer.length === 1 ? "1 cosa mandada a Hudl no entra" : `${sinLeer.length} cosas mandadas a Hudl no entran`} · mira por qué
            </span>
            <ChevronDown className={`h-4 w-4 shrink-0 text-amber-200 transition-transform ${verSinLeer ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {verSinLeer && (
            <ul className="mt-2 space-y-2">
              {sinLeer.map((s) => (
                <li key={s.id} className="rounded-lg border border-white/10 bg-black/10 p-2.5 text-[12px]">
                  <p className="font-semibold text-white">
                    «{s.titulo}» <span className="font-normal text-white/50">· {s.tipo === "lista" ? `lista${s.clips ? ` de ${s.clips} clips` : ""}` : "vídeo"}{s.en ? ` · ${haceRato(s.en)}` : ""}</span>
                  </p>
                  <p className="text-amber-100/90">{s.por}.</p>
                  {s.consejo && <p className="text-white/60">{s.consejo}.</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

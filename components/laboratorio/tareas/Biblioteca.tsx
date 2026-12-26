"use client";

/**
 * LA BIBLIOTECA DEL CREADOR (26/12/2026): lo guardado, las favoritas y las
 * propuestas anteriores, con buscador y filtro por fase.
 *
 * - Guardadas: `tareas-ia:biblioteca` (hasta 150). Estrella = favorita;
 *   etiquetas propias (las de contenido, fase, tipo y MD salen solas).
 * - Anteriores: `tareas-ia:historial`, las últimas 36 tareas propuestas con
 *   el pedido que las trajo; se piden al abrir la pestaña (no en cada carga:
 *   ver la regla de la bajada de datos de Supabase).
 */

import { useMemo, useState } from "react";
import { BookmarkPlus, Search, Star, Tag, Trash2 } from "lucide-react";

import { Segmentos } from "@/components/ui/kit";
import { formatoPro, minutosTexto, type TareaPro } from "@/lib/laboratorio/tareas-pro";

export type Guardada = TareaPro & { guardadaEn: string; favorita?: boolean; etiquetas?: string[] };
export type Anterior = TareaPro & { propuestaEn: string; pedido?: string };

type Vista = "guardadas" | "favoritas" | "anteriores";

const llano = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const fechaCorta = (iso: string) => (iso ? new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "");

/** Las etiquetas que salen solas: fase, contenido principal, tipo y MD. */
export const etiquetasSolas = (t: TareaPro) => [t.fase, t.objetivoPrincipal, t.tipo, t.md].filter(Boolean) as string[];

export function BibliotecaTareas({
  guardadas,
  anteriores,
  onPideAnteriores,
  onAbrir,
  onBorrar,
  onMarcar,
  onGuardar,
}: {
  guardadas: Guardada[] | null;
  anteriores: Anterior[] | null;
  onPideAnteriores: () => void;
  onAbrir: (t: TareaPro) => void;
  onBorrar: (g: Guardada) => void;
  onMarcar: (g: Guardada, cambio: { favorita?: boolean; etiquetas?: string[] }) => void;
  onGuardar: (t: TareaPro) => void;
}) {
  const [vista, setVista] = useState<Vista>("guardadas");
  const [busca, setBusca] = useState("");
  const [fase, setFase] = useState("");
  const [etiquetando, setEtiquetando] = useState<string | null>(null);
  const [nueva, setNueva] = useState("");

  const guardadasIds = useMemo(() => new Set((guardadas ?? []).map((g) => g.id)), [guardadas]);
  const base: (Guardada | Anterior)[] = useMemo(() => (vista === "anteriores" ? (anteriores ?? []) : (guardadas ?? []).filter((g) => vista === "guardadas" || g.favorita)), [vista, guardadas, anteriores]);
  const fases = useMemo(() => [...new Set(base.map((t) => t.fase).filter(Boolean))], [base]);
  const lista = useMemo(() => {
    const q = llano(busca.trim());
    return base.filter((t) => {
      if (fase && t.fase !== fase) return false;
      if (!q) return true;
      const g = t as Guardada & Anterior;
      return llano([t.titulo, t.objetivoPrincipal, ...t.objetivosSecundarios, t.tipo, t.fase, t.md, formatoPro(t), ...(g.etiquetas ?? []), g.pedido ?? ""].join(" ")).includes(q);
    });
  }, [base, busca, fase]);

  const nFav = (guardadas ?? []).filter((g) => g.favorita).length;

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Segmentos<Vista>
          etiqueta="Qué tareas ver"
          pequeño
          valor={vista}
          onCambia={(v) => {
            setVista(v);
            setFase("");
            if (v === "anteriores" && anteriores === null) onPideAnteriores();
          }}
          opciones={[
            { k: "guardadas", t: "Guardadas", n: guardadas?.length ?? 0 },
            { k: "favoritas", t: "Favoritas", n: nFav },
            { k: "anteriores", t: "Propuestas anteriores", ...(anteriores ? { n: anteriores.length } : {}) },
          ]}
        />
        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 sm:max-w-xs">
          <Search size={14} className="shrink-0 text-white/45" aria-hidden />
          <span className="sr-only">Buscar en la biblioteca</span>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar: último tercio, rondo, MD-3…" className="min-w-0 flex-1 bg-transparent text-[13px] text-white placeholder:text-white/35 focus:outline-none" />
        </label>
      </div>
      {fases.length > 1 && (
        <div className="mt-2 min-w-0">
          <Segmentos<string> etiqueta="Filtrar por fase" pequeño valor={fase} onCambia={setFase} opciones={[{ k: "", t: "Todas" }, ...fases.map((f) => ({ k: f, t: f, n: base.filter((t) => t.fase === f).length }))]} />
        </div>
      )}

      {vista === "anteriores" && anteriores === null ? (
        <p className="mt-3 text-[13px] text-white/50">Cargando las propuestas anteriores…</p>
      ) : lista.length === 0 ? (
        <p className="mt-3 text-[13px] text-white/50">{busca || fase ? "Nada con ese filtro." : vista === "favoritas" ? "Marca con la estrella las que uséis a menudo." : vista === "anteriores" ? "Las propuestas se apuntan aquí según llegan." : "Guarda una tarea para tenerla a mano."}</p>
      ) : (
        <ul className="mt-3 grid min-w-0 gap-2 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((t) => {
            const g = t as Guardada;
            const a = t as Anterior;
            const esGuardada = vista !== "anteriores";
            const propias = g.etiquetas ?? [];
            return (
              <li key={`${t.id}-${a.propuestaEn ?? g.guardadaEn}`} className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                <div className="flex min-w-0 items-start gap-1">
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onAbrir(t)} title="Abrir esta tarea">
                    <span className="block truncate text-sm font-semibold text-white">{t.titulo}</span>
                    <span className="block truncate font-mono text-[11px] tabular-nums text-white/55">
                      {t.md ? `${t.md} · ` : ""}
                      {formatoPro(t)} · {t.espacio.largo}×{t.espacio.ancho} m · {t.series}×{minutosTexto(t.minutos)} · {fechaCorta(esGuardada ? g.guardadaEn : a.propuestaEn)}
                    </span>
                  </button>
                  {esGuardada ? (
                    <>
                      <button type="button" onClick={() => onMarcar(g, { favorita: !g.favorita })} aria-pressed={!!g.favorita} aria-label={g.favorita ? `Quitar de favoritas: ${t.titulo}` : `Favorita: ${t.titulo}`} className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-white/55 hover:bg-white/[0.06] hover:text-white">
                        <Star size={15} aria-hidden className={g.favorita ? "fill-[#E9C46A] text-[#E9C46A]" : ""} />
                      </button>
                      <button type="button" onClick={() => onBorrar(g)} aria-label={`Borrar ${t.titulo}`} className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-white/55 hover:bg-white/[0.06] hover:text-white">
                        <Trash2 size={15} aria-hidden />
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => onGuardar(t)} disabled={guardadasIds.has(t.id)} aria-label={`Guardar ${t.titulo}`} title={guardadasIds.has(t.id) ? "Ya está guardada" : "Guardar en la biblioteca"} className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-white/55 hover:bg-white/[0.06] hover:text-white disabled:opacity-35">
                      <BookmarkPlus size={15} aria-hidden />
                    </button>
                  )}
                </div>
                {!esGuardada && a.pedido && <span className="truncate text-[12px] text-white/50">«{a.pedido}»</span>}
                <div className="flex min-w-0 flex-wrap items-center gap-1">
                  {[...propias, ...etiquetasSolas(t)].slice(0, 5).map((e, i) => (
                    <button
                      key={`${e}-${i}`}
                      type="button"
                      onClick={() => setBusca(e)}
                      title={i < propias.length ? "Etiqueta propia: buscar" : "Buscar con esta etiqueta"}
                      className={`max-w-[12rem] truncate rounded-md border px-1.5 py-0.5 text-[11px] ${i < propias.length ? "border-[#C8A96B]/45 text-[#E9C46A]" : "border-white/10 text-white/60"} hover:text-white`}
                    >
                      {e}
                    </button>
                  ))}
                  {esGuardada &&
                    (etiquetando === t.id ? (
                      <form
                        className="flex min-w-0 items-center gap-1"
                        onSubmit={(ev) => {
                          ev.preventDefault();
                          const e = nueva.trim();
                          if (e) onMarcar(g, { etiquetas: [...propias, e] });
                          setNueva("");
                          setEtiquetando(null);
                        }}
                      >
                        <input autoFocus value={nueva} onChange={(ev) => setNueva(ev.target.value)} onBlur={() => setEtiquetando(null)} maxLength={40} placeholder="Etiqueta…" aria-label="Nueva etiqueta" className="h-6 w-28 rounded-md border border-white/15 bg-white/[0.04] px-1.5 text-[11px] text-white focus:outline-none" />
                      </form>
                    ) : (
                      <button type="button" onClick={() => setEtiquetando(t.id)} aria-label={`Etiquetar ${t.titulo}`} className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-[11px] text-white/45 hover:text-white">
                        <Tag size={11} aria-hidden /> etiqueta
                      </button>
                    ))}
                  {esGuardada && propias.length > 0 && (
                    <button type="button" onClick={() => onMarcar(g, { etiquetas: [] })} className="text-[11px] text-white/35 hover:text-white" title="Quitar las etiquetas propias">
                      ×
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

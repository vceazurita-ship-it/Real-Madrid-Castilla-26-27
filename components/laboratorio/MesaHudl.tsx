"use client";

/**
 * LA MESA DE HUDL (11/12/2026) · Clips rival → Listas de Hudl · sólo administrador.
 *
 * El analista: «el proceso va a ser: yo lo mando a Hudl y desde ahí lo hacemos
 * clipeado; que se pueda obtener clipeado el vídeo de cada jugador que yo mande».
 *   - los cuatro pasos (mandar a Hudl → cortar → montar → revisar y publicar),
 *     con cuántas listas hay en cada uno;
 *   - cada lista mandada, con su paso (lib/hudl-clips.ts → pasoDeLista) y
 *     «Abrir», que lleva a la pestaña de su rival;
 *   - lo mandado a Hudl que no entra, con el porqué y cómo arreglarlo
 *     (`sinLeer`, lo apunta scripts/hudl-clips-rival.mjs);
 *   - «Pedir a Hudl» para no esperar a la noche (el ÚNICO de la pantalla).
 *
 * 25/12/2026 (ronda 2 de los jueces: «con el Europa elegido, media pantalla
 * son listas de Zaragoza, Atlético e Ibiza con "quitada de la app el 1…"
 * cortado»): la mesa se pliega en una línea («4 montados · 15 de otros
 * rivales»); abierta, primero las del rival elegido, las de otros rivales en
 * «Otros rivales (n)» y las quitadas de la app detrás de «Ver». El escudo sale
 * del nombre con su alias («ATL MADRID» es el Atlético Madrileño, no el Madrid).
 */

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, Clapperboard, Film, MonitorPlay, Scissors, Send } from "lucide-react";

import { BotonPedir } from "@/components/rivals/ClipsDeHudl";
import { InfoTip } from "@/components/ui/kit";
import { montajePendiente, type DocEdicionClips } from "@/lib/clips-edicion";
import { esDelEquipo, nombreDeRival, pasoDeLista, type DocHudlClips, type ListaHudl, type PasoHudl } from "@/lib/hudl-clips";
import { nombreDeLista, type DocHudlMontaje, type MontajeLista } from "@/lib/hudl-montaje";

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

type Fila = { id: string; l: ListaHudl; m: MontajeLista | null; paso: PasoHudl; nombre: string; rival: string; cuando: string; retirada: boolean };

function Filas({ filas, onAbrir, escudoDe, resaltar }: { filas: Fila[]; onAbrir: (rival: string) => void; escudoDe: (equipo: string) => string | null; resaltar: boolean }) {
  return (
    <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/10">
      {filas.map(({ id, l, paso, nombre, rival, retirada }) => {
        const escudo = escudoDe(rival);
        /* La quitada de la app, en corto: el porqué completo va al título. */
        const texto = retirada ? `Quitada de la app el ${String(l.retirado).split("-").reverse().join("/")}` : paso.texto;
        return (
          <li key={id} className={`flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5 sm:flex-nowrap ${resaltar ? "bg-[#C8A96B]/[0.06]" : ""}`}>
            <span className="flex min-w-0 flex-1 items-center gap-2.5">
              {escudo ? <img src={escudo} alt="" className="h-7 w-7 shrink-0 object-contain" /> : <Clapperboard className="h-5 w-5 shrink-0 text-white/40" aria-hidden />}
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-bold text-white">{nombre}</span>
                <span className="block truncate text-[11px] text-white/50" title={`${rival} · «${l.titulo}»`}>
                  {rival} · «{l.titulo}»
                </span>
              </span>
            </span>
            {/* Los cuatro tramos del camino: hechos en su color, el actual con su tono. */}
            <span className="flex w-full min-w-0 items-center gap-2 sm:w-auto">
              <span className="flex w-24 shrink-0 gap-1" aria-hidden>
                {[1, 2, 3, 4].map((n) => (
                  <span key={n} className="h-1.5 flex-1 rounded-full" style={{ background: n < paso.paso ? TONO.bien : n === paso.paso ? TONO[paso.tono] : "rgb(var(--rmcf-ink-rgb) / 0.12)" }} />
                ))}
              </span>
              <span className="min-w-0 flex-1 text-[11.5px] font-semibold leading-snug text-white/80 sm:w-48 sm:flex-none" title={paso.texto}>
                <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: TONO[paso.tono] }} aria-hidden />
                {paso.tono === "bien" ? <CheckCircle2 className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> : paso.tono === "mal" ? <AlertTriangle className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> : null}
                {texto}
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
  );
}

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
  const [abierta, setAbierta] = useState(false);
  const [verOtros, setVerOtros] = useState(false);
  const [verRetiradas, setVerRetiradas] = useState(false);
  const [verSinLeer, setVerSinLeer] = useState(false);

  const filas = useMemo<Fila[]>(() => {
    const lista = Object.entries(docHudl?.listas ?? {}).map(([id, l]) => {
      const m = montaje?.listas[id] ?? null;
      const e = ediciones.jugadores[id] ?? null;
      const paso = pasoDeLista(l, m, Boolean(e?.youtube), montajePendiente(e, m?.montaje));
      return {
        id,
        l,
        m,
        paso,
        nombre: m?.jugador || nombreDeLista(l) || l.titulo,
        rival: nombreDeRival(l.rival),
        cuando: m?.en ?? l.bajadaEn ?? l.actualizada ?? "",
        retirada: Boolean(l.retirado) && !l.clips.length && !m?.url,
      };
    });
    /* Lo que está en marcha o falla, primero; luego lo más reciente. */
    const peso = (p: PasoHudl) => (p.tono === "mal" ? 0 : p.tono === "marcha" ? 1 : p.tono === "espera" ? 2 : 3);
    return lista.sort((a, b) => peso(a.paso) - peso(b.paso) || String(b.cuando).localeCompare(String(a.cuando)));
  }, [docHudl, montaje, ediciones]);

  const suyas = filas.filter((f) => Boolean(rivalElegido) && esDelEquipo(f.l, rivalElegido));
  const otras = filas.filter((f) => !suyas.includes(f));
  const otrasVivas = otras.filter((f) => !f.retirada);
  const retiradas = otras.filter((f) => f.retirada);
  const montadas = suyas.filter((f) => f.paso.paso >= 3 && f.paso.tono === "bien").length;
  const porPaso = [1, 2, 3, 4].map((n) => suyas.filter((f) => f.paso.paso === n).length);
  const sinLeer = docHudl?.sinLeer ?? [];
  const alDia = docHudl?.revisadoEn ? `Hudl revisado ${haceRato(docHudl.revisadoEn)}` : docHudl?.actualizado ? `al día ${haceRato(docHudl.actualizado)}` : "";

  /*
  | La línea plegada (ronda 3, 25/12/2026: «Ninguna lista de CE Europa» nombraba
  | lo que no hay): lo que SÍ hay, del rival elegido y de los demás.
  */
  const resumen =
    [
      suyas.length ? `${suyas.length} ${suyas.length === 1 ? "lista" : "listas"} de ${rivalElegido}${montadas ? ` · ${montadas} ${montadas === 1 ? "montada" : "montadas"}` : ""}` : "",
      otras.length ? `${otras.length} ${otras.length === 1 ? "lista" : "listas"} de otros rivales` : "",
    ]
      .filter(Boolean)
      .join(" · ") || "Las listas «RIVAL - JUGADOR» que mandes a Hudl";

  return (
    <section aria-label="Mesa de Hudl" className="relative mt-4 min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4">
      <header className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" onClick={() => setAbierta((v) => !v)} aria-expanded={abierta} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <ChevronDown className={`h-4 w-4 shrink-0 text-white/60 transition-transform ${abierta ? "rotate-180" : ""}`} aria-hidden />
          <span className="min-w-0">
            <span className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em]" style={{ color: ORO }}>
              Archivo de Hudl
            </span>
            <span className="block text-[13px] font-semibold leading-snug text-white">{resumen}</span>
          </span>
        </button>
        <InfoTip etiqueta="Cómo funciona">
          Mandas a Hudl una lista «RIVAL - JUGADOR» con sus clips de Wyscout; cada noche (o al pulsar «Pedir a Hudl») se cortan, se montan con carátula y capítulos y quedan para revisar y publicar. {alDia ? `${alDia}.` : ""} Las listas de un rival ya jugado se quitan de la app tras el partido.
        </InfoTip>
        <BotonPedir faltan={0} />
      </header>

      {abierta && (
        <div className="mt-3 min-w-0 space-y-3">
          {/* Los cuatro pasos, con cuántas listas del rival elegido hay en cada uno. */}
          <ol className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {PASOS.map((p, i) => {
              const Icono = p.icono;
              return (
                <li key={p.titulo} className="flex min-w-0 items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#0B0F14]" style={{ background: ORO }}>
                    <Icono className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-bold leading-tight text-white">
                      {i + 1}. {p.titulo}
                    </span>
                    <span className="block text-[11px] leading-snug text-white/55">{p.detalle}</span>
                  </span>
                  <span className="ml-auto shrink-0 font-mono text-xl font-black tabular-nums leading-none text-white/85" title={`${porPaso[i]} listas de ${rivalElegido} en este paso`}>
                    {porPaso[i]}
                  </span>
                </li>
              );
            })}
          </ol>

          {suyas.length > 0 ? (
            <Filas filas={suyas} onAbrir={onAbrir} escudoDe={escudoDe} resaltar />
          ) : (
            <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[12.5px] text-white/65">
              De {rivalElegido || "este rival"} aún no hay listas. Crea en Hudl una lista titulada «{(rivalElegido || "RIVAL").toLocaleUpperCase("es")} - JUGADOR» con sus clips de Wyscout y pulsa «Pedir a Hudl».
            </p>
          )}

          {otrasVivas.length > 0 && (
            <div className="min-w-0">
              <button type="button" onClick={() => setVerOtros((v) => !v)} aria-expanded={verOtros} className="inline-flex min-h-9 items-center gap-1 text-[12px] font-semibold text-white/70 hover:text-white">
                <ChevronDown className={`h-4 w-4 transition-transform ${verOtros ? "rotate-180" : ""}`} aria-hidden /> Otros rivales ({otrasVivas.length})
              </button>
              {verOtros && <Filas filas={otrasVivas} onAbrir={onAbrir} escudoDe={escudoDe} resaltar={false} />}
            </div>
          )}

          {retiradas.length > 0 && (
            <p className="flex min-w-0 flex-wrap items-center gap-2 text-[12px] text-white/60">
              {retiradas.length} {retiradas.length === 1 ? "lista quitada" : "listas quitadas"} de la app (rivales ya jugados)
              <button type="button" onClick={() => setVerRetiradas((v) => !v)} aria-expanded={verRetiradas} className="font-semibold text-white/80 underline decoration-white/25 underline-offset-2 hover:text-white">
                {verRetiradas ? "Ocultar" : "Ver"}
              </button>
            </p>
          )}
          {verRetiradas && retiradas.length > 0 && <Filas filas={retiradas} onAbrir={onAbrir} escudoDe={escudoDe} resaltar={false} />}
        </div>
      )}

      {/* Lo que no entra es trabajo pendiente: a la vista aunque la mesa esté plegada. */}
      {sinLeer.length > 0 && (
        <div className="mt-3 rounded-xl border border-amber-300/30 bg-amber-400/[0.07] p-3">
          <button type="button" onClick={() => setVerSinLeer((v) => !v)} aria-expanded={verSinLeer} className="flex w-full items-center gap-2 text-left">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden />
            <span className="min-w-0 flex-1 text-[12.5px] font-semibold text-white/85">
              {sinLeer.length === 1 ? "1 cosa mandada a Hudl no entra" : `${sinLeer.length} cosas mandadas a Hudl no entran`} · mira por qué
            </span>
            <ChevronDown className={`h-4 w-4 shrink-0 text-white/60 transition-transform ${verSinLeer ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {verSinLeer && (
            <ul className="mt-2 space-y-2">
              {sinLeer.map((s) => (
                <li key={s.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-[12px]">
                  <p className="font-semibold text-white">
                    «{s.titulo}» <span className="font-normal text-white/50">· {s.tipo === "lista" ? `lista${s.clips ? ` de ${s.clips} clips` : ""}` : "vídeo"}{s.en ? ` · ${haceRato(s.en)}` : ""}</span>
                  </p>
                  <p className="text-white/80">{s.por}.</p>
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

"use client";

/**
 * Laboratorio · Radar semanal de novedades (26/12/2026, sólo admin).
 *
 * El analista: «que pudieras ser proactivo una vez a la semana y recorrieras
 * GitHub, X y cualquier otra fuente para tener la app actualizada con los
 * últimos avances que haya».
 *
 * Cada lunes de madrugada scripts/radar-semanal.mjs busca lo nuevo y lo deja
 * en `radar:semana-<AAAA-WW>`. Aquí se ve semana a semana, con «Me interesa»,
 * «Descartar» y «Hazlo» (lo programa el ordenador del club como una idea de X
 * y lo deja en la rama local `radar/<id>` sin subir: viene de páginas de
 * fuera y lo revisa el analista antes de integrarlo). Datos: /api/radar; forma y
 * reglas: lib/radar.ts.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Hammer, RotateCcw, ThumbsUp, X } from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AbpHeader } from "@/components/abp/ui";
import { Bloque, ESTADO, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { aviso } from "@/lib/avisos";
import {
  ESFUERZOS,
  FUENTES_RADAR,
  accionesRadar,
  cuerpoDeIdea,
  ideaPerdida,
  type AccionRadar,
  type EsfuerzoRadar,
  type FuenteRadar,
  type Hallazgo,
  type IdeaDeHallazgo,
  type IndiceRadar,
  type SemanaRadar,
} from "@/lib/radar";

type Filtro = "pendientes" | "interesa" | "hazlo" | "descartado" | "todos";

const COLOR_FUENTE: Record<FuenteRadar, string> = {
  github: ESTADO.bajo,
  x: ESTADO.neutro,
  producto: ESTADO.alto,
  stack: ESTADO.medio,
  metodologia: ESTADO.bien,
  otro: ESTADO.neutro,
};

const COLOR_ESFUERZO: Record<EsfuerzoRadar, string> = { bajo: ESTADO.bien, medio: ESTADO.medio, alto: ESTADO.alto };

const nombreFuente = (f: FuenteRadar) => FUENTES_RADAR.find((x) => x.k === f)?.t ?? f;

const fechaCorta = (iso?: string) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? new Date(t).toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" }) : "";
};

const deFiltro = (h: Hallazgo, f: Filtro) => (f === "todos" ? true : f === "pendientes" ? h.estado === "nuevo" : h.estado === f);

/** Cómo va lo pedido con «Hazlo», dicho para el analista. */
function EstadoIdea({ idea }: { idea?: IdeaDeHallazgo }) {
  if (!idea) return <Pastilla color={ESTADO.mal}>Su idea no está en la cola</Pastilla>;
  if (idea.rama && idea.estado === "añadida")
    return (
      <Pastilla color={ESTADO.bien} titulo="Programada y comprobada, sin subir: revísala en el ordenador del club e intégrala a mano si vale">
        Lista para revisar · rama {idea.rama}
      </Pastilla>
    );

  switch (idea.estado) {
    case "añadiendo":
      return <Pastilla color={ESTADO.medio}>Programándose en el ordenador del club</Pastilla>;
    case "añadida":
      return (
        <span className="flex min-w-0 flex-col gap-1.5">
          <span className="inline-flex flex-wrap items-center gap-2">
            <Pastilla color={ESTADO.bien}>Hecha</Pastilla>
            {idea.enlace && (
              <Link href={idea.enlace} className="inline-flex items-center gap-1 text-xs font-semibold text-white underline decoration-[#C8A96B] underline-offset-4">
                Ver dónde está <ArrowUpRight size={12} />
              </Link>
            )}
          </span>
          {/* 27/12/2026: qué se hizo, en una línea (lo deja quien la programa). */}
          {idea.resumen && <span className="min-w-0 text-xs text-white/65">{idea.resumen}</span>}
        </span>
      );
    case "fallida":
      return <Pastilla color={ESTADO.mal} titulo={idea.fallo}>No salió: {idea.fallo ?? "sin motivo"}</Pastilla>;
    default:
      return <Pastilla color={ESTADO.neutro}>{idea.estado}</Pastilla>;
  }
}

function Tarjeta({ h, idea, sinIdea, ocupado, onAccion }: { h: Hallazgo; idea?: IdeaDeHallazgo; sinIdea: boolean; ocupado: boolean; onAccion: (a: AccionRadar) => void }) {
  const acciones = accionesRadar(h, sinIdea);
  const atenuada = h.estado === "descartado";

  return (
    <li className={`min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:p-4 ${atenuada ? "opacity-60" : ""}`}>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <Pastilla color={COLOR_FUENTE[h.fuente]}>{nombreFuente(h.fuente)}</Pastilla>
        <Pastilla color={COLOR_ESFUERZO[h.esfuerzo]}>{ESFUERZOS[h.esfuerzo]}</Pastilla>
        {h.estado === "interesa" && <Pastilla color={ORO_CP}>Me interesa</Pastilla>}
        {!h.programable && <Pastilla color={ESTADO.neutro} titulo="Necesita dependencias, scripts del ordenador del club o datos nuevos: se hace a mano con Claude">A mano</Pastilla>}
      </div>

      <h4 className="mt-2 text-base font-semibold leading-snug text-white">{h.titulo}</h4>
      {h.que && <p className="mt-1 text-sm leading-relaxed text-white/70">{h.que}</p>}

      {h.propuesta && (
        <p className="mt-2 border-l-2 border-[#C8A96B] pl-2.5 text-sm leading-relaxed text-white/85">
          <span className="font-semibold text-white">Propuesta: </span>
          {h.propuesta}
        </p>
      )}
      {h.porque && <p className="mt-1.5 text-xs leading-relaxed text-white/55">Para qué: {h.porque}</p>}

      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-xs">
        <a href={h.enlace} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1 font-semibold text-white underline decoration-white/30 underline-offset-4">
          <span className="truncate">{h.origen || "Fuente"}</span>
          <ArrowUpRight size={12} className="shrink-0" />
        </a>
        {h.fecha && <span className="font-mono tabular-nums text-white/50">{fechaCorta(h.fecha)}</span>}
        {h.seccion && (
          <Link href={h.seccion} className="inline-flex items-center gap-1 text-white/75 hover:text-white">
            Mejora: <span className="font-semibold text-white">{h.seccionNombre ?? h.seccion}</span>
          </Link>
        )}
      </div>

      {acciones.includes("hazlo") && (
        <div className="mt-3 min-w-0 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-white/55">Texto propuesto por el radar (de fuentes externas)</p>
          <p className="mt-1.5 whitespace-pre-line break-words text-xs leading-relaxed text-white/75">{cuerpoDeIdea(h)}</p>
        </div>
      )}

      {(acciones.length > 0 || h.estado === "hazlo") && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {h.estado === "hazlo" && <EstadoIdea idea={idea} />}
          {acciones.includes("interesa") && (
            <button type="button" disabled={ocupado} onClick={() => onAccion("interesa")} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white hover:bg-white/[0.06] disabled:opacity-50">
              <ThumbsUp size={14} /> Me interesa
            </button>
          )}
          {acciones.includes("hazlo") && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => onAccion("hazlo")}
              title="Lo programa el ordenador del club con Claude (como una idea de X), lo comprueba y lo deja en una rama local radar/… sin subir: lo revisas tú antes de integrarlo."
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#C8A96B]/70 bg-[#C8A96B]/10 px-3 text-xs font-semibold text-white hover:bg-[#C8A96B]/20 disabled:opacity-50"
            >
              <Hammer size={14} /> {h.estado === "hazlo" ? "Volver a pedir" : "Hazlo"}
            </button>
          )}
          {acciones.includes("descartar") && (
            <button type="button" disabled={ocupado} onClick={() => onAccion("descartar")} aria-label="Descartar" title="Descartar" className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-white/15 text-white/70 hover:bg-white/[0.06] disabled:opacity-50">
              <X size={14} />
            </button>
          )}
          {acciones.includes("recuperar") && (
            <button type="button" disabled={ocupado} onClick={() => onAccion("recuperar")} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-semibold text-white/80 hover:bg-white/[0.06] disabled:opacity-50">
              <RotateCcw size={14} /> Recuperar
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** Cuántos hallazgos de cada fuente: una barra apilada (el gráfico del bloque). */
function BarraFuentes({ hallazgos }: { hallazgos: Hallazgo[] }) {
  const cuentas = FUENTES_RADAR.map((f) => ({ ...f, n: hallazgos.filter((h) => h.fuente === f.k).length })).filter((f) => f.n > 0);
  const total = hallazgos.length;

  if (!total) return null;

  return (
    <div className="min-w-0" data-grafico-datos={JSON.stringify(cuentas.map((c) => ({ fuente: c.t, hallazgos: c.n })))}>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={cuentas.map((c) => `${c.t}: ${c.n}`).join(", ")}>
        {cuentas.map((c) => (
          <span key={c.k} style={{ width: `${(c.n / total) * 100}%`, background: COLOR_FUENTE[c.k] }} title={`${c.t}: ${c.n}`} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/65">
        {cuentas.map((c) => (
          <li key={c.k} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR_FUENTE[c.k] }} aria-hidden />
            {c.t} <span className="font-mono tabular-nums text-white">{c.n}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type RespuestaRadar = { indice?: IndiceRadar; semana?: SemanaRadar | null; ideas?: Record<string, IdeaDeHallazgo> };

/** Lee /api/radar; un fallo vuelve como Error (nunca lanza). */
async function pideRadar(s?: string | null): Promise<RespuestaRadar | Error> {
  try {
    const r = await fetch(`/api/radar${s ? `?semana=${encodeURIComponent(s)}` : ""}`, { cache: "no-store" });
    const d = (await r.json()) as RespuestaRadar & { ok: boolean; error?: string };

    return d.ok ? d : new Error(d.error || "No se ha podido leer el radar.");
  } catch {
    return new Error("No se ha podido leer el radar.");
  }
}

export default function RadarPage() {
  const [indice, setIndice] = useState<IndiceRadar | null>(null);
  const [semana, setSemana] = useState<SemanaRadar | null>(null);
  const [ideas, setIdeas] = useState<Record<string, IdeaDeHallazgo>>({});
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");
  /* null = el que toque: «Por decidir» si queda algo; si no, «Pedidos» (27/12/2026: con todo decidido salía vacío). */
  const [filtroElegido, setFiltro] = useState<Filtro | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  /* La lectura no toca el estado: lo pone `aplica` cuando llega (regla de React de no hacer setState dentro del efecto). */
  const aplica = useCallback((d: RespuestaRadar | Error) => {
    if (d instanceof Error) {
      setEstado("error");
      aviso.error(d.message);
      return;
    }

    setIndice(d.indice ?? null);
    setSemana(d.semana ?? null);
    setIdeas(d.ideas ?? {});
    setEstado("listo");
  }, []);

  const carga = useCallback((s?: string | null) => pideRadar(s).then(aplica), [aplica]);

  useEffect(() => {
    pideRadar(new URLSearchParams(window.location.search).get("semana")).then(aplica);
  }, [aplica]);

  const cambiaSemana = useCallback(
    (s: string) => {
      const url = new URL(window.location.href);
      url.searchParams.set("semana", s);
      window.history.replaceState(null, "", url);
      void carga(s);
    },
    [carga],
  );

  const pulsa = useCallback(
    async (h: Hallazgo, accion: AccionRadar) => {
      if (!semana) return;
      setOcupado(h.id);

      try {
        const r = await fetch("/api/radar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ semana: semana.semana, id: h.id, accion }) });
        const d = (await r.json()) as { ok: boolean; error?: string; semana?: SemanaRadar };

        if (!d.ok || !d.semana) throw new Error(d.error || "No se ha podido guardar.");

        setSemana(d.semana);
        if (accion === "hazlo") {
          aviso.exito("En cola: el ordenador del club lo programa, lo comprueba y lo deja en una rama local radar/… sin subir, para que lo revises.");
          void carga(semana.semana);
        }
      } catch (e) {
        aviso.error(e instanceof Error ? e.message : "No se ha podido guardar.");
      } finally {
        setOcupado(null);
      }
    },
    [semana, carga],
  );

  const hallazgos = useMemo(() => semana?.hallazgos ?? [], [semana]);
  const filtro: Filtro = filtroElegido ?? (hallazgos.some((h) => h.estado === "nuevo") ? "pendientes" : hallazgos.some((h) => h.estado === "hazlo") ? "hazlo" : "todos");
  const hechas = hallazgos.filter((h) => h.ideaId && ideas[h.ideaId]?.estado === "añadida").length;
  const visibles = useMemo(() => hallazgos.filter((h) => deFiltro(h, filtro)), [hallazgos, filtro]);
  const cuenta = (f: Filtro) => hallazgos.filter((h) => deFiltro(h, f)).length;
  const programables = hallazgos.filter((h) => h.programable).length;
  const semanas = (indice?.semanas ?? []).slice(0, 8);

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader area="RMCF Castilla · Laboratorio" title="Radar semanal" />

            <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg">
                {estado === "cargando"
                  ? "Cargando el radar…"
                  : semana
                    ? `${hallazgos.length} novedades de la semana ${semana.semana.slice(5)} · ${programables} se pueden hacer solas${hechas ? ` · ${hechas} hechas` : ""}`
                    : "Todavía no hay ninguna semana: el radar pasa los lunes a las 6:15"}
              </p>
              <InfoTip etiqueta="Cómo funciona el radar">
                Cada lunes a las 6:15 el ordenador del club pide a Claude, con búsqueda web y un tope de gasto, lo publicado en los últimos 7 días que pueda mejorar la app: GitHub
                (socceraction, mplsoccer, kloppy, tracking…), las cuentas de X que ya seguimos, cambios de Opta, Wyscout y Hudl, versiones de Next.js, React y ONNX, y metodología.
                «Hazlo» lo programa el ordenador del club como una idea de X, lo comprueba y lo deja en una rama local («radar/…») SIN subir: viene de páginas de fuera, así que lo
                revisas tú antes de integrarlo. Antes de pulsar, lee en «Texto propuesto por el radar» exactamente lo que se le pasa. Si un pedido se queda sin su idea en la
                cola, vuelve a salir el botón como «Volver a pedir».
                «A mano» = necesita dependencias o scripts y no se puede programar solo.
              </InfoTip>
            </div>

            {semanas.length > 1 && (
              <div className="mt-4 min-w-0">
                <Segmentos
                  etiqueta="Semana"
                  pequeño
                  valor={semana?.semana ?? semanas[0].semana}
                  onCambia={cambiaSemana}
                  opciones={semanas.map((s) => ({ k: s.semana, t: `S${s.semana.slice(5)}`, n: s.total }))}
                />
              </div>
            )}

            {semana && (
              <Bloque
                className="mt-4"
                titulo="Lo nuevo de la semana"
                frase={semana.resumen || `${hallazgos.length} novedades del ${fechaCorta(semana.desde)} al ${fechaCorta(semana.hasta)}`}
                info={
                  <>
                    Del {fechaCorta(semana.desde)} al {fechaCorta(semana.hasta)}; hecho el {fechaCorta(semana.hechoEn)}
                    {semana.modelo ? ` con ${semana.modelo}` : ""}
                    {typeof semana.costeUsd === "number" ? ` · ${semana.costeUsd.toFixed(2)} $` : ""}.
                    {semana.fuentesMiradas.length > 0 && <> Miradas: {semana.fuentesMiradas.join(", ")}.</>}
                  </>
                }
              >
                <BarraFuentes hallazgos={hallazgos} />

                <div className="mt-4 min-w-0">
                  <Segmentos
                    etiqueta="Qué hallazgos ver"
                    pequeño
                    valor={filtro}
                    onCambia={setFiltro}
                    opciones={[
                      { k: "pendientes", t: "Por decidir", n: cuenta("pendientes") },
                      { k: "interesa", t: "Me interesa", n: cuenta("interesa") },
                      { k: "hazlo", t: "Pedidos", n: cuenta("hazlo") },
                      { k: "descartado", t: "Descartados", n: cuenta("descartado") },
                      { k: "todos", t: "Todos", n: hallazgos.length },
                    ]}
                  />
                </div>

                {visibles.length ? (
                  <ul className="mt-3 grid min-w-0 gap-3 lg:grid-cols-2">
                    {visibles.map((h) => (
                      <Tarjeta key={h.id} h={h} idea={h.ideaId ? ideas[h.ideaId] : undefined} sinIdea={ideaPerdida(h, ideas)} ocupado={ocupado === h.id} onAccion={(a) => void pulsa(h, a)} />
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-white/60">
                    <Check size={14} /> Nada en este filtro.
                  </p>
                )}
              </Bloque>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

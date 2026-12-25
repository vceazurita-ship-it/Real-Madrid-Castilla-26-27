"use client";

/*
| EL VÍDEO, EN EL SITIO DEL REPRODUCTOR (25/12/2026, ronda 2 de los jueces:
| «sin vídeo hay tres sitios para lo mismo: la franja negra "Elegir vídeo", el
| paso 1 "Elegir vídeo" y el panel "El vídeo"»). Queda UNO: este panel, que
| ocupa el hueco del reproductor mientras no hay vídeo, con
|   1. a quién se corta (el sujeto elegido, con su foto), si lo hay;
|   2. «Reabrir el último vídeo» si la sesión ya tiene cortes;
|   3. las fuentes (SelectorFuente: su último partido de la carpeta a un toque,
|      sus partidos en tarjetas, las listas de Hudl del rival, el ordenador y
|      el enlace);
|   4. lo ya cortado de ese rival, por jugador (cortes y minutos), o, si no hay
|      nada, «A quién cortar»: primero sus amenazas de Rompe líneas y luego
|      los de más minutos en Wyscout (el portero, al final), cada uno con su
|      motivo (ronda 3, 25/12/2026); al tocarlos quedan elegidos como sujeto
|      (igual que ?jugador=).
| Los cuatro pasos de siempre, al ⓘ. Colores del tema (no es un lienzo): se
| lee igual en modo día.
*/

import type { ReactNode } from "react";
import { Play, UserRound, X } from "lucide-react";

import { InfoTip } from "@/components/ui/kit";

export type JugadorACortar = {
  id: string;
  nombre: string;
  foto?: string;
  /** Sólo si no está repetido en su equipo. */
  dorsal?: number;
  minutos?: number;
  partidos?: number;
  puesto?: string;
  /** Por qué se propone (ronda 3): «21 rupturas en 4 de sus últimos 5 partidos» o «el que más juega». */
  motivo?: string;
  /** Uno de sus 3 de más amenaza en Rompe líneas. */
  amenaza?: boolean;
};

export type CortadoDeJugador = { id: string; nombre: string; cortes: number; ms: number };

const minSeg = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const miles = (n: number) => Math.round(n).toLocaleString("es-ES");

function Cara({ foto, dorsal, tam = 36 }: { foto?: string; dorsal?: number; tam?: number }) {
  return foto ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={foto} alt="" style={{ width: tam, height: tam }} className="shrink-0 rounded-full border border-white/15 object-cover" />
  ) : (
    <span style={{ width: tam, height: tam }} className="grid shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.04] font-mono text-[12px] font-bold tabular-nums text-white/80">
      {dorsal ?? <UserRound size={14} className="text-white/45" aria-hidden />}
    </span>
  );
}

export function PanelSinVideo({
  titulo,
  elegido,
  onQuitarElegido,
  reabrir,
  selector,
  cortado,
  onFiltra,
  aQuien,
  onElige,
  equipo,
}: {
  titulo: string;
  /** El jugador elegido como sujeto antes de abrir el vídeo. */
  elegido: JugadorACortar | null;
  onQuitarElegido?: () => void;
  reabrir: { nombre: string; onClick: () => void } | null;
  selector: ReactNode;
  cortado: CortadoDeJugador[];
  onFiltra: (id: string) => void;
  aQuien: JugadorACortar[];
  onElige: (id: string) => void;
  /** El rival (sólo en «Un rival»): para los rótulos. */
  equipo: string;
}) {
  return (
    <section aria-label="Elegir el vídeo" className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 sm:p-4">
      <header className="flex min-w-0 flex-wrap items-center gap-2">
        <h2 className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-white">{titulo}</h2>
        <InfoTip etiqueta="Cómo se codifica">
          <span className="block">1 · Abre el vídeo: su último partido de la carpeta a un toque, otro partido de la carpeta, las listas de Hudl del rival, un fichero del ordenador o un enlace directo al vídeo.</span>
          <span className="mt-1 block">2 · Marca con I y O (o Intro, un toque). 3 · Quién y qué: la tecla del jugador y la de la categoría (⇧ + letra, un comportamiento del equipo). 4 · «Sacar los vídeos» corta de verdad (ZIP, unificado o YouTube).</span>
          <span className="mt-1 block">El jugador que elijas aquí queda como sujeto: cada corte nace con su nombre.</span>
        </InfoTip>
      </header>

      {elegido && (
        <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[#C8A96B]/45 bg-[#C8A96B]/[0.08] px-3 py-2">
          <Cara foto={elegido.foto} dorsal={elegido.dorsal} />
          <p className="min-w-0 flex-1 text-[13px] leading-snug text-white/80">
            <b className="text-white">
              Cortas a {elegido.dorsal != null ? `${elegido.dorsal} · ` : ""}
              {elegido.nombre}
            </b>
            {elegido.puesto ? ` · ${elegido.puesto}` : ""}: abre el vídeo y cada corte nace con su nombre.
          </p>
          {onQuitarElegido && (
            <button type="button" onClick={onQuitarElegido} aria-label="Quitar el jugador elegido" title="Quitar el jugador elegido" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white/60 hover:bg-white/[0.06] hover:text-white">
              <X size={15} aria-hidden />
            </button>
          )}
        </div>
      )}

      {reabrir && (
        <button
          type="button"
          onClick={reabrir.onClick}
          title={`Reabrir ${reabrir.nombre}`}
          className="flex w-full min-w-0 items-center gap-3 rounded-xl bg-[#C8A96B] px-3.5 py-2.5 text-left text-[#0B0F14] hover:brightness-110"
        >
          <Play size={16} aria-hidden className="shrink-0" />
          <span className="min-w-0">
            <span className="block text-sm font-bold">Reabrir el último vídeo</span>
            <span className="block truncate text-[11.5px] opacity-80">{reabrir.nombre}</span>
          </span>
        </button>
      )}

      {selector}

      {cortado.length > 0 ? (
        <div className="min-w-0">
          <p className="mb-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/55">Lo ya cortado{equipo ? ` de ${equipo}` : ""}, por jugador</p>
          <ul className="flex min-w-0 flex-wrap gap-1.5">
            {cortado.map((c) => (
              <li key={c.id} className="min-w-0 max-w-full">
                <button
                  type="button"
                  onClick={() => onFiltra(c.id)}
                  title={`Ver sólo los cortes de ${c.nombre}`}
                  className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 text-[12px] text-white/85 hover:border-[#C8A96B]/50 hover:text-white"
                >
                  <span className="truncate">{c.nombre}</span>
                  <span className="shrink-0 font-mono tabular-nums text-white/60">
                    {c.cortes} · {minSeg(c.ms)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : aQuien.length > 0 ? (
        <div className="min-w-0">
          <p className="mb-1.5 flex min-w-0 flex-wrap items-center gap-2 font-mono text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/55">
            A quién cortar{equipo ? ` de ${equipo}` : ""}
            <InfoTip etiqueta="De dónde sale">
              {aQuien.some((j) => j.amenaza)
                ? "Primero, sus jugadores de más amenaza en Rompe líneas (sus rupturas en sus últimos partidos con evento a evento de Opta: los mismos jugadores y cifras que allí y que en Clips del rival); después, los de más minutos esta temporada en las descargas de Wyscout de la categoría."
                : "Los de más minutos esta temporada en las descargas de Wyscout de la categoría."}{" "}
              El portero va al final. Al tocar uno queda elegido como sujeto antes de abrir el vídeo.
            </InfoTip>
          </p>
          <ul className="grid min-w-0 grid-cols-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
            {aQuien.map((j) => (
              <li key={j.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => onElige(j.id)}
                  aria-pressed={elegido?.id === j.id}
                  className={`flex w-full min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left ${elegido?.id === j.id ? "border-[#C8A96B]/60 bg-[#C8A96B]/[0.08]" : "border-white/10 bg-white/[0.02] hover:border-white/25"}`}
                >
                  <Cara foto={j.foto} dorsal={j.dorsal} tam={34} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-white">{j.nombre}</span>
                    <span className="block truncate text-[11px] text-white/55">{[j.dorsal != null ? String(j.dorsal) : "", j.puesto ?? ""].filter(Boolean).join(" · ")}</span>
                    {j.motivo && <span className={`mt-0.5 block text-[11.5px] leading-snug ${j.amenaza ? "font-semibold text-white/85" : "text-white/60"}`}>{j.motivo}</span>}
                  </span>
                  {j.minutos != null && (
                    <span className="shrink-0 text-right font-mono text-[12px] tabular-nums leading-tight text-white/80">
                      {miles(j.minutos)}′{j.partidos != null && <span className="block text-[10px] text-white/50">{j.partidos} PJ</span>}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

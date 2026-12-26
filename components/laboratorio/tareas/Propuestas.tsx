"use client";

/**
 * LAS PIEZAS DEL ASISTENTE DE TAREAS (25/12/2026).
 *
 * El listón es el asistente del AC Football Center del Athletic (@ibonlanda):
 * «Quiero atacar un bloque bajo» → tres ejercicios con su campo, su
 * descripción y su «Por qué», se elige uno y se ajusta. Aquí:
 *
 * - `PEDIDOS_RAPIDOS`: frases listas por momento del juego, un toque y se
 *   escriben en el pedido.
 * - `TarjetaPropuesta`: «PROPUESTA n · tipo», el campo (en pizarra; al pasar
 *   el ratón o al tenerla elegida, animado por fases), el título, el resumen
 *   (formato, espacio y regla) y el «Por qué».
 * - `TarjetaCamino`: la misma tarjeta mientras Claude diseña, con lo que ya
 *   se sabe del plan (título, idea y porqué) y una barra.
 * - `AJUSTES_RAPIDOS`: chips de cambio (jugadores, espacio, tiempo,
 *   intensidad, condicionantes) que se mandan como un pedido de cambio.
 * - `BotonDictado`: el micrófono del navegador (gratis), como en el buscador.
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Mic, MicOff } from "lucide-react";
import { toast } from "sonner";

import { dicta, hayDictado } from "@/lib/busqueda/dictado";
import { formatoPro, m2PorJugadorPro, minutosTexto, preparaFases, type IdeaPlan, type TareaPro } from "@/lib/laboratorio/tareas-pro";
import { cn } from "@/lib/utils";

import { CampoTarea, encuadreDe } from "./CampoTarea";

/* ------------------------------------------------------------------ */
/*  PEDIDOS RÁPIDOS POR MOMENTO DEL JUEGO                               */
/* ------------------------------------------------------------------ */

export const PEDIDOS_RAPIDOS: { momento: string; frases: string[] }[] = [
  {
    momento: "Ataque organizado",
    frases: ["Quiero atacar un bloque bajo", "Salir jugando ante presión alta 4-4-2", "Encontrar al tercer hombre entre líneas", "Llegar al área con centros y segunda línea", "Fijar por dentro y atacar por fuera"],
  },
  {
    momento: "Defensa organizada",
    frases: ["Presión alta tras saque de portería", "Defender en bloque medio y saltar al pase atrás", "Defender centros laterales y el área", "Cerrar el pasillo interior y orientar a banda"],
  },
  {
    momento: "Transición ofensiva",
    frases: ["Contraataque tras robo en campo propio", "Primer pase hacia delante tras robo", "Atacar la espalda en cuanto robamos"],
  },
  {
    momento: "Transición defensiva",
    frases: ["Presión tras pérdida en 5 segundos", "Repliegue tras pérdida y frenar el contraataque", "Vigilancias con balón para no sufrir a la contra"],
  },
  {
    momento: "Balón parado",
    frases: ["Activación de ABP para el MD-1", "Segundas jugadas tras córner a favor", "Saque de banda en campo rival"],
  },
  {
    /* 26/12/2026: los contenidos que más escribe la casa en su registro. */
    momento: "Lo de la casa",
    frases: ["Ritmo de juego y TAD", "Último tercio: 1vs1, relaciones cortas y finalización", "Líneas de pase y press pérdida", "Progresión: encontrar al hombre libre", "Bloque medio-alto: saltos y coberturas"],
  },
];

/* ------------------------------------------------------------------ */
/*  AJUSTES RÁPIDOS (como los chips del asistente del Athletic)         */
/* ------------------------------------------------------------------ */

export const AJUSTES_RAPIDOS: { grupo: string; t: string; pedido: string }[] = [
  { grupo: "Jugadores", t: "+1 comodín", pedido: "Mete un comodín más (interior) que juegue con el que tiene el balón" },
  { grupo: "Jugadores", t: "Comodines fuera", pedido: "Pon comodines exteriores en las bandas en vez de interiores" },
  { grupo: "Jugadores", t: "Superioridad +2", pedido: "Que el equipo que ataca juegue con dos jugadores más" },
  { grupo: "Espacio", t: "Menos espacio", pedido: "Reduce el espacio un 20 % para que haya menos tiempo para pensar" },
  { grupo: "Espacio", t: "Más espacio", pedido: "Amplía el espacio un 20 % para que haya más carrera" },
  { grupo: "Tiempo", t: "Más corta", pedido: "Hazla más corta: menos series y minutos, misma idea" },
  { grupo: "Tiempo", t: "Más series", pedido: "Más series cortas con pausa completa" },
  { grupo: "Intensidad", t: "Más intensa", pedido: "Súbele la intensidad: más duelos, menos pausa y más presión" },
  { grupo: "Intensidad", t: "Para MD-1", pedido: "Adáptala a MD-1: activación, sin fatiga, carga baja" },
  { grupo: "Condicionantes", t: "2 toques", pedido: "Limita a dos toques en la zona de inicio y libre en la de finalización" },
  { grupo: "Condicionantes", t: "Gol doble", pedido: "Que el gol valga doble si nace del comportamiento que buscamos" },
  { grupo: "Condicionantes", t: "Tras pérdida", pedido: "Añade la transición: tras pérdida, 5 segundos para recuperar o el rival marca en miniportería" },
  { grupo: "Condicionantes", t: "Sin porteros", pedido: "Quita los porteros y juega a miniporterías" },
];

/* ------------------------------------------------------------------ */
/*  TARJETAS                                                           */
/* ------------------------------------------------------------------ */

const sinCambios = () => () => {};
const sinMovimiento = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/** El campo de la tarjeta: quieto en pizarra; animado por fases mientras `anima`. */
function CampoPrevio({ t, anima, fotos }: { t: TareaPro; anima: boolean; fotos: Record<string, string> }) {
  const calc = useMemo(() => preparaFases(t), [t]);
  const encuadre = useMemo(() => encuadreDe(t), [t]);
  const quieto = useSyncExternalStore(sinCambios, sinMovimiento, () => true);
  const [fase, setFase] = useState(0);
  const [tt, setTt] = useState(0);
  const reloj = useRef({ fase: 0, t: 0, espera: 0 });
  const vivo = anima && !quieto && calc.length > 0;

  useEffect(() => {
    if (!vivo) return;
    reloj.current = { fase: 0, t: 0, espera: 0 };
    let ultimo = performance.now();
    let id = 0;
    const paso = (ahora: number) => {
      const dt = Math.min(0.1, (ahora - ultimo) / 1000);
      ultimo = ahora;
      const r = reloj.current;
      const dur = calc[r.fase]?.fase.duracion ?? 5;
      if (r.t >= 1) {
        r.espera += dt;
        if (r.espera > 0.6) {
          r.espera = 0;
          r.t = 0;
          r.fase = (r.fase + 1) % calc.length;
        }
      } else r.t = Math.min(1, r.t + (dt * 1.4) / dur);
      setFase(r.fase);
      setTt(r.t);
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [vivo, calc]);

  return (
    <div className="relative w-full bg-[#123A25]" style={{ aspectRatio: `${encuadre.w} / ${encuadre.h}`, maxHeight: 230 }}>
      <CampoTarea tarea={t} calc={calc} fase={vivo ? fase : 0} t={vivo ? tt : 0} modo={vivo ? "animado" : "pizarra"} encuadre={encuadre} fotos={fotos} nombres={false} className="h-full w-full" />
      {vivo && calc[fase] && (
        <span className="absolute bottom-1.5 left-1.5 max-w-[85%] truncate rounded-md bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
          {fase + 1}. {calc[fase].fase.nombre}
        </span>
      )}
    </div>
  );
}

/** `pie` (26/12/2026): el encaje en el día y «como la del 23/11», bajo las cifras. */
export function TarjetaPropuesta({ t, i, activa, onElige, fotos, pie }: { t: TareaPro; i: number; activa: boolean; onElige: () => void; fotos: Record<string, string>; pie?: ReactNode }) {
  const [encima, setEncima] = useState(false);
  return (
    <article
      onPointerEnter={() => setEncima(true)}
      onPointerLeave={() => setEncima(false)}
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-2xl border transition",
        activa ? "border-[#C8A96B]/80 bg-[#C8A96B]/10 shadow-[0_0_0_1px_rgba(200,169,107,0.4)]" : "border-white/10 bg-white/[0.02] hover:border-white/25",
      )}
    >
      <div className="flex min-w-0 items-center gap-2 px-3 pb-2 pt-3">
        <span className="shrink-0 rounded-md bg-[#C8A96B] px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-black">Propuesta {i + 1}</span>
        <span className="min-w-0 truncate font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-white/55">{t.tipo}</span>
      </div>
      <button type="button" onClick={onElige} onFocus={() => setEncima(true)} onBlur={() => setEncima(false)} className="block w-full text-left" aria-label={`Elegir: ${t.titulo}`}>
        <CampoPrevio t={t} anima={encima || activa} fotos={fotos} />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
        <h4 className="text-[16px] font-bold leading-snug text-white">{t.titulo}</h4>
        <p className="text-[13px] leading-snug text-white/80">{t.resumen || t.organizacion || t.objetivoPrincipal}</p>
        {(t.porque || t.justificacion) && (
          <p className="line-clamp-4 text-[13px] leading-snug text-white/70">
            <b className="font-semibold text-[#C8A96B]">Por qué: </b>
            {t.porque || t.justificacion}
          </p>
        )}
        <span className="flex flex-wrap gap-x-1.5 font-mono text-[11px] tabular-nums text-white/60">
          <span>{formatoPro(t)}</span>·<span>{t.espacio.largo}×{t.espacio.ancho} m</span>·<span>{m2PorJugadorPro(t)} m²/j</span>·
          <span>
            {t.series}×{minutosTexto(t.minutos)}
          </span>
          ·<span>int. {t.intensidad}</span>
        </span>
        {pie}
        <div className="mt-auto pt-1">
          <button
            type="button"
            onClick={onElige}
            aria-pressed={activa}
            className={cn(
              "inline-flex min-h-[40px] items-center rounded-lg px-3 text-[13px] font-semibold transition",
              activa ? "bg-[#C8A96B] text-black" : "border border-white/15 text-white/85 hover:border-white/30 hover:text-white",
            )}
          >
            {activa ? "Elegida: ajústala abajo" : "Elegir y ajustar"}
          </button>
        </div>
      </div>
    </article>
  );
}

/** La tarjeta mientras se diseña: lo que ya dice el plan, y una barra. */
export function TarjetaCamino({ idea, i, lista }: { idea?: IdeaPlan; i: number; lista?: boolean }) {
  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02]">
      <div className="flex min-w-0 items-center gap-2 px-3 pb-2 pt-3">
        <span className="shrink-0 rounded-md bg-white/10 px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-white/80">Propuesta {i + 1}</span>
        {idea && <span className="min-w-0 truncate font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-white/55">{idea.tipo}</span>}
      </div>
      <div className="relative grid aspect-[105/68] max-h-[230px] w-full place-items-center overflow-hidden bg-[#123A25]">
        <svg viewBox="0 0 105 68" className="absolute inset-0 h-full w-full opacity-40" aria-hidden>
          <rect x="1" y="1" width="103" height="66" fill="none" stroke="#fff" strokeWidth="0.5" />
          <line x1="52.5" y1="1" x2="52.5" y2="67" stroke="#fff" strokeWidth="0.5" />
          <circle cx="52.5" cy="34" r="9.15" fill="none" stroke="#fff" strokeWidth="0.5" />
          <rect x="1" y="13.8" width="16.5" height="40.3" fill="none" stroke="#fff" strokeWidth="0.5" />
          <rect x="87.5" y="13.8" width="16.5" height="40.3" fill="none" stroke="#fff" strokeWidth="0.5" />
        </svg>
        <span className="relative rounded-md bg-black/55 px-2 py-1 font-mono text-[11px] text-white">{lista ? "Lista" : "Claude la está dibujando…"}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
        {idea ? (
          <>
            <h4 className="text-[16px] font-bold leading-snug text-white">{idea.titulo}</h4>
            <p className="text-[13px] leading-snug text-white/80">{idea.idea}</p>
            <p className="text-[13px] leading-snug text-white/70">
              <b className="font-semibold text-[#C8A96B]">Por qué: </b>
              {idea.porque}
            </p>
          </>
        ) : (
          <>
            <span className="h-4 w-3/4 animate-pulse rounded bg-white/10" />
            <span className="h-3 w-full animate-pulse rounded bg-white/[0.06]" />
            <span className="h-3 w-5/6 animate-pulse rounded bg-white/[0.06]" />
          </>
        )}
      </div>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/*  DICTADO                                                            */
/* ------------------------------------------------------------------ */

/** Micrófono del navegador: escribe lo que oye en el campo de al lado. No sale si el navegador no sabe dictar. */
export function BotonDictado({ alTexto, etiqueta = "Dictar" }: { alTexto: (texto: string, final: boolean) => void; etiqueta?: string }) {
  const puede = useSyncExternalStore(sinCambios, hayDictado, () => false);
  const [oyendo, setOyendo] = useState(false);
  const para = useRef<(() => void) | null>(null);
  useEffect(() => () => para.current?.(), []);
  if (!puede) return null;
  return (
    <button
      type="button"
      onClick={() => {
        if (oyendo) {
          para.current?.();
          return;
        }
        setOyendo(true);
        para.current = dicta(alTexto, (error) => {
          setOyendo(false);
          para.current = null;
          if (error) toast.error(error);
        });
      }}
      aria-pressed={oyendo}
      aria-label={oyendo ? "Parar el dictado" : etiqueta}
      title={oyendo ? "Parar el dictado" : etiqueta}
      className={cn(
        "grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition",
        oyendo ? "animate-pulse border-[#F87171]/70 bg-[#F87171]/15 text-[#F87171]" : "border-white/12 text-white/70 hover:border-white/25 hover:text-white",
      )}
    >
      {oyendo ? <MicOff size={16} aria-hidden /> : <Mic size={16} aria-hidden />}
    </button>
  );
}

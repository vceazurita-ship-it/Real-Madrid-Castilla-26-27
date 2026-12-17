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

import { useCallback, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import { BarChart3, CalendarRange, Check, ChevronDown, ChevronLeft, ChevronRight, Loader2, Users } from "lucide-react";

import { enlacesDelRival, useJornadasRivales } from "@/components/rivals/EnlacesDelRival";
import { ModalGolesEnVideo, type GolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { Desplegable, ESTADO, InfoTip, ORO_CP, Pastilla } from "@/components/ui/kit";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import { trackModuleVisit } from "@/lib/module-usage";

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
      {/* 17/12/2026 (estilo visual común): la tira, con la forma de Segmentos del kit (components/ui/kit.tsx). */}
      <div className="flex min-w-0 max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-0.5 scrollbar-none max-sm:[mask-image:linear-gradient(to_right,#000_88%,transparent)] max-sm:pr-6">
        <button type="button" onClick={() => onFecha(mueve(fecha, -7))} aria-label="Semana anterior" title="Semana anterior" className={`shrink-0 rounded-[10px] p-2 text-white/60 hover:text-white ${FOCO}`}>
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
            className={`flex w-10 shrink-0 flex-col items-center rounded-[10px] py-1 text-xs leading-tight ${FOCO} ${d === fecha ? "bg-[#C8A96B]/20 font-semibold text-white shadow-[inset_0_0_0_1px_rgba(200,169,107,0.55)]" : d === hoy ? "text-white/85 underline decoration-[#C8A96B] underline-offset-2" : "text-white/60 hover:text-white"}`}
          >
            <span className="text-[10px] opacity-80">{DIAS[i]}</span>
            <span className="font-mono tabular-nums">{Number(d.slice(8))}</span>
            <span
              aria-hidden
              className={`mt-0.5 h-1.5 w-1.5 rounded-full ${pendientes?.has(d) ? "border border-[#C8A96B]" : conObjetivos?.has(d) ? "bg-[#C8A96B]" : "bg-transparent"}`}
            />
          </button>
        ))}
        <button type="button" onClick={() => onFecha(mueve(fecha, 7))} aria-label="Semana siguiente" title="Semana siguiente" className={`shrink-0 rounded-[10px] p-2 text-white/60 hover:text-white ${FOCO}`}>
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
  /* 17/12/2026 (estilo visual común): el estado, en Pastilla (punto de color + texto en tinta). */
  const colorEstado = { neutro: ESTADO.neutro, oro: ORO_CP, aviso: ESTADO.medio, bien: ESTADO.bien }[estado?.tono ?? "neutro"];
  const Icono = siguiente?.ocupado ? Loader2 : siguiente?.icono;

  return (
    <section aria-labelledby="cabecera-sesion" className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5">
      <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="cabecera-sesion" className="text-xl font-semibold leading-tight text-white sm:text-2xl">
              {fechaTitulo(fecha)}
            </h2>
            {estado ? <Pastilla color={colorEstado}>{estado.texto}</Pastilla> : null}
          </div>
          {sesion ? <p className="text-sm text-white/70">{sesion}</p> : null}
          {fuente ? <p className="font-mono text-[11px] tabular-nums text-white/50">{fuente}</p> : null}
        </div>

        <div className="flex min-w-0 shrink-0 flex-wrap items-center gap-2 lg:justify-end">
          {/* 17/12/2026 (jueces de fútbol): el micro, los equipos y los accesos del rival, en un solo «Ir a ▾». */}
          <IrA enlaces={enlaces ?? []} rival={rival} fecha={fecha} />
          {secundario}
          {siguiente ? (
            siguiente.onClick ? (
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
            )
          ) : null}
          {siguiente?.detalle ? <InfoTip etiqueta="Siguiente paso: cómo se hace">{siguiente.detalle}</InfoTip> : null}
        </div>
      </div>

      {/* Los cuatro pasos, en una tira de segmentos (17/12/2026): lo hecho con ✓, el de ahora en oro, lo que falta apagado. */}
      {/* Sin pasos (día vacío, 30/10/2026) no se pinta la tira. */}
      {pasos.length ? (
        <ol className="grid min-w-0 grid-cols-2 gap-0.5 rounded-xl border border-white/10 bg-white/[0.03] p-0.5 sm:grid-cols-4" aria-label="En qué punto está la sesión">
          {pasos.map((p, i) => {
            const contenido = (
              <>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                    p.estado === "hecho" ? "bg-[#C8A96B] text-black" : p.estado === "ahora" ? "border border-[#C8A96B] text-white" : "bg-white/[0.06] text-white/50"
                  }`}
                  aria-hidden
                >
                  {p.estado === "hecho" ? <Check size={11} /> : i + 1}
                </span>
                <span className="min-w-0">
                  <span className={`flex items-center gap-1 text-xs font-semibold ${p.estado === "pendiente" ? "text-white/55" : "text-white/90"}`}>
                    {p.nombre}
                    {p.estado === "error" ? <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: ESTADO.alto }} aria-label="con aviso" /> : null}
                  </span>
                  {p.detalle ? <span className="block truncate font-mono text-[10px] tabular-nums text-white/50">{p.detalle}</span> : null}
                </span>
              </>
            );
            const clase = `flex min-h-[40px] w-full min-w-0 items-center gap-2 rounded-[10px] px-2.5 py-1 text-left ${p.estado === "ahora" ? "bg-[#C8A96B]/20 shadow-[inset_0_0_0_1px_rgba(200,169,107,0.55)]" : p.estado === "hecho" ? "opacity-70" : ""}`;

            return (
              <li key={p.nombre} className="min-w-0" aria-current={p.estado === "ahora" ? "step" : undefined}>
                {p.onClick ? (
                  <button type="button" onClick={p.onClick} className={`${clase} transition hover:bg-white/[0.05] ${FOCO}`}>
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

const ITEM = "flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-white/85 hover:bg-white/[0.06] hover:text-white";
const IC = "shrink-0 text-white/50";

/**
 * «Ir a ▾» (17/12/2026, estilo visual común): el micro y los equipos del día,
 * y el plan, el balón parado y los goles del rival de la semana, con él ya
 * elegido. Los mismos destinos que antes iban en dos filas de enlaces
 * (`enlacesDelRival`, components/rivals/EnlacesDelRival.tsx); sus goles en
 * vídeo siguen abriendo el pop-up.
 */
function IrA({ enlaces, rival, fecha }: { enlaces: { href: string; texto: string }[]; rival?: string; fecha: string }) {
  const jornadas = useJornadasRivales();
  const delRival = rival ? enlacesDelRival(jornadas, rival, fecha).filter((e) => ["Plan de partido", "Su balón parado", "Sus goles en vídeo"].includes(e.texto)) : [];
  const [goles, setGoles] = useState<GolesEnVideo | null>(null);
  const cierraGoles = useCallback(() => setGoles(null), []);

  if (!enlaces.length && !delRival.length) return null;
  const equipo = delRival[0]?.equipo;

  return (
    <>
      <Desplegable
        etiqueta="Ir a: esta sesión en el resto de la plataforma"
        boton={
          <>
            Ir a <ChevronDown size={14} aria-hidden />
          </>
        }
        ancho={300}
      >
        {(cierra) => (
          <nav aria-label="Esta sesión en el resto de la plataforma" className="grid gap-0.5">
            {enlaces.length ? <span className="px-2.5 pb-1 pt-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">La semana</span> : null}
            {enlaces.map((e) => (
              <Link key={e.href} href={e.href} className={ITEM} onClick={cierra}>
                {e.href.startsWith("/microcycles") ? <CalendarRange size={14} className={IC} aria-hidden /> : <Users size={14} className={IC} aria-hidden />}
                {e.texto}
              </Link>
            ))}
            {delRival.length ? (
              <span className={`px-2.5 pb-1 pt-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45 ${enlaces.length ? "mt-1 border-t border-white/10" : ""}`}>Rival · {equipo}</span>
            ) : null}
            {delRival.map(({ href, texto, title, Icono, golesEnVideo }) =>
              golesEnVideo ? (
                <button
                  key={texto}
                  type="button"
                  title={title}
                  className={ITEM}
                  onClick={() => {
                    trackModuleVisit("/analisis-goles");
                    setGoles(golesEnVideo);
                    cierra();
                  }}
                >
                  <Icono size={14} className={IC} aria-hidden />
                  {texto}
                </button>
              ) : (
                <Link key={texto} href={href} title={title} className={ITEM} onClick={cierra}>
                  <Icono size={14} className={IC} aria-hidden />
                  {texto}
                </Link>
              ),
            )}
            {equipo && delRival.some((e) => e.golesEnVideo) ? (
              <Link href={urlGolesDelEquipo(equipo)} className={ITEM} onClick={cierra} title={`Todos los goles de ${equipo}, en el campo: de dónde, cómo y cuándo`}>
                <BarChart3 size={14} className={IC} aria-hidden />
                Análisis de sus goles
              </Link>
            ) : null}
          </nav>
        )}
      </Desplegable>
      {goles ? <ModalGolesEnVideo {...goles} lado={goles.lado ?? "favor"} alCerrar={cierraGoles} alVacio={cierraGoles} /> : null}
    </>
  );
}

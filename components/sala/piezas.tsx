"use client";

/*
| LAS PIEZAS DE LA SALA DE PARTIDO (24/11/2026). Todo en SVG y HTML, con
| colores fijos: la sala es oscura en los dos temas (va dentro de
| `siempre-oscuro`), como una sala de control. Cuentas en lib/sala/modelo.ts.
|
| REVISIÓN DEL 26/11/2026 (el analista: «algo top top top, que suban 2 puntos
| los expertos»; notas de partida: comunicación 7, fútbol 6, análisis 6):
| - El partido en una frase bajo el marcador, con los goles (minuto, autor,
|   xG), las tarjetas y los cambios; al final, el «resultado justo» por xG.
| - Letra mínima de 12 px y grises más claros (desde el palco no se leía).
| - Campo plano (la perspectiva deformaba los tamaños), con leyenda, filtro por
|   equipo, ficha del remate al tocarlo y una capa nueva: por dónde llega cada uno.
| - Avisos con jerarquía: uno grande y el resto en lista, con minuto y ventana.
| - Cara a cara con la diferencia frente a su media (y de cuántos partidos), sin
|   las cifras que no cuadran con Opta; PPDA y a puerta ajustados a la oficial.
| - Nuevos: tramos de 15′, balón parado y transiciones, jugadores de cada equipo
|   y la lectura del tramo (descanso, final o la parte elegida).
|
| 26/11/2026, tarde (el analista: «el mapa quedaría mejor como mapa de calor,
| como en las huellas»): la capa «Territorio» de rectángulos pasa a «Mapa de
| calor» continuo (la misma densidad suavizada ~6 m que la huella táctica y el
| directo, lib/opta-directo-mapas.ts). Con los dos equipos, quién domina cada
| zona; con uno, dónde toca él. El remate elegido ya no salta a otro al cambiar
| de equipo o de tramo, y «ataca…» se lee en el móvil.
*/

import { createContext, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeftRight, Flame, Zap } from "lucide-react";

import { VideoOpta } from "@/components/opta/VideoOpta";
import { Entrenar } from "@/components/ui/textos-analisis";
import { InfoTip } from "@/components/ui/kit";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { useCortesOpta } from "@/hooks/useCortesOpta";
import { corteOpta } from "@/lib/opta-cortes";
import { EtiquetaEquipo, EtiquetaEquipoSvg, useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";

import { MX, MY, densidad } from "@/lib/opta-directo-mapas";
import { type Cruce, type Rumbo } from "@/lib/sala/rumbo";
import {
  DURACION,
  accionesAbp,
  aPuertaDe,
  carriles,
  cifrasEntre,
  detalleAbp,
  curvaProbabilidad,
  curvaXg,
  enArea,
  enJuego,
  minutosDeVentana,
  esAbp,
  jugadoresDe,
  lecturaTramo,
  nombreEquipoCorto,
  oficialEntre,
  ORDEN_DOMINIO,
  porcentaje,
  porcentajes3,
  ppda,
  pulso,
  red,
  reloj,
  relojEn,
  tramos15,
  transiciones,
  type AccionAbp,
  type Alerta,
  type Consigna,
  type Calibracion,
  type Cifras,
  type FichaGol,
  type Hito,
  type Lado,
  type Partido,
  type Tiro,
  type TramoClave,
  type Ventana,
} from "@/lib/sala/modelo";

/* ------------------------------------------------------------------ */
/*  PALETA FIJA                                                        */
/* ------------------------------------------------------------------ */

export const S = {
  fondo: "#030812",
  panel: "rgba(14, 26, 48, 0.62)",
  borde: "rgba(120, 170, 255, 0.18)",
  texto: "#EEF4FF",
  /* Más claros que antes (26/11/2026): 0,62/0,38 no se leían desde lejos. */
  suave: "rgba(222, 234, 255, 0.78)",
  tenue: "rgba(214, 228, 255, 0.68)",
  linea: "rgba(150, 190, 255, 0.16)",
  favor: "#2BE3A0",
  aviso: "#FF8A3D",
  info: "#6FB2FF",
  oro: "#E9C46A",
  empate: "rgba(200, 214, 240, 0.45)",
};

const fmt = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d }));
const colorDe = (p: Partido, l: Lado) => (l === "L" ? p.local.color : p.visitante.color);
const cortoDe = (p: Partido, l: Lado) => nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre);
/**
 * El nombre del marcador en el móvil (30/11/2026, jueces a 390 px: «RAYO MAJADAHONDA» pisaba
 * el 0 y «CASTILL» salía cortado): el corto y, si aún tiene dos palabras largas, la que
 * distingue (la última: Majadahonda, Torremolinos, Ferrol). Va con clamp a dos líneas.
 */
const cortoMovil = (p: Partido, l: Lado) => {
  const c = cortoDe(p, l);
  const partes = c.split(/\s+/);
  const ultima = partes[partes.length - 1] ?? c;
  const n = partes.length > 1 && c.length > 10 && ultima.length >= 5 ? ultima : c;
  /* 01/12/2026 (S23, 360 px): una palabra de más de 10 letras («MAJADAHONDA») se partía en dos renglones; se abrevia con punto. */
  return n.length > 10 && !/\s/.test(n) ? `${n.slice(0, 8)}.` : n;
};
/** El cuerpo del nombre del móvil según lo largo que sea (nunca se parte por dentro). */
const tamCortoMovil = (n: string) => (n.length > 9 ? "text-[13px]" : n.length > 7 ? "text-[15px]" : "text-[17px]");
const otro = (l: Lado): Lado => (l === "L" ? "V" : "L");

/*
| ESCUDO, NOMBRE O LOS DOS (30/11/2026, el analista: «poniendo los escudos o
| con nombres a elegir según quiera uno»). La preferencia es la de toda la web
| (components/data/visual/EtiquetaEquipo); el mando va una vez, en la cabecera
| de la sala. El escudo de cada equipo lo da la sala por este contexto: sólo en
| Primera RFEF (los escudos son los de BeSoccer de la categoría); en el primer
| equipo y en Como/PSG/Arsenal no hay escudo fiable (el cruce de nombres daba
| el del Castilla al Real Madrid) y sale el nombre.
*/
type BuscaEscudo = (nombre: string) => string | null;
const EscudoSala = createContext<BuscaEscudo>(() => null);
/** Lo pone la sala alrededor de todo: el buscador de escudos de la fuente que se ve. */
export const EscudosSala = EscudoSala.Provider;
/** El escudo de un equipo por su nombre (el de la sala, «Real Madrid Castilla»), o null. */
export const useEscudoSala = () => useContext(EscudoSala);

/** Un equipo del partido (escudo y/o nombre corto, según la preferencia). */
export function NombreEquipo({ p, l, lado = 16, color, completo = false, className = "", textoClassName = "" }: { p: Partido; l: Lado; lado?: number; color?: string; completo?: boolean; className?: string; textoClassName?: string }) {
  const escudoDe = useEscudoSala();
  const n = l === "L" ? p.local.nombre : p.visitante.nombre;
  return <EtiquetaEquipo nombre={completo ? n : nombreEquipoCorto(n)} escudo={escudoDe(n)} lado={lado} color={color} className={className} textoClassName={textoClassName} />;
}

/** Lo mismo dentro de un <svg>. */
export function NombreEquipoSvg({ p, l, x, y, anchor = "start", lado = 16, fontSize = 14, color, fontWeight = 700 }: { p: Partido; l: Lado; x: number; y: number; anchor?: "start" | "middle" | "end"; lado?: number; fontSize?: number; color?: string; fontWeight?: number | string }) {
  const escudoDe = useEscudoSala();
  const n = l === "L" ? p.local.nombre : p.visitante.nombre;
  return <EtiquetaEquipoSvg x={x} y={y} nombre={nombreEquipoCorto(n)} escudo={escudoDe(n)} anchor={anchor} lado={lado} fontSize={fontSize} color={color ?? colorDe(p, l)} fontWeight={fontWeight} />;
}

/**
 * A dónde lleva el nombre de un jugador (28/11/2026, los tres jueces): los del
 * Castilla, a su ficha y a su seguimiento; los de un equipo del grupo, a su
 * ficha en /rivals; si no hay ficha que abrir, null (el nombre va sin enlace).
 */
export type EnlaceJugador = (lado: Lado, nombre: string) => { ficha: string; seguimiento?: string } | null;

/** El nombre, con enlace si lo tiene (y el seguimiento al lado, en los nuestros). */
function NombreJugador({ lado, nombre, texto, enlace, color, seguimiento = false }: { lado: Lado; nombre: string; texto: ReactNode; enlace?: EnlaceJugador; color?: string; seguimiento?: boolean }) {
  const e = enlace?.(lado, nombre) ?? null;
  if (!e) return <>{texto}</>;
  return (
    <>
      <Link href={e.ficha} className="underline decoration-dotted underline-offset-2 hover:decoration-solid" style={color ? { color } : undefined} title={`Abrir la ficha de ${nombre}`}>
        {texto}
      </Link>
      {seguimiento && e.seguimiento && (
        <Link href={e.seguimiento} className="ml-1.5 whitespace-nowrap text-[11px] font-semibold underline decoration-dotted underline-offset-2" style={{ color: S.tenue }} title={`Seguimiento de ${nombre}`}>
          seguimiento
        </Link>
      )}
    </>
  );
}

/** `info` (27/12/2026, jueces de la sala): la leyenda y el método, al ⓘ del kit en vez de en párrafo bajo el título. */
export function Panel({ titulo, detalle, info, children, className = "", derecha, id }: { titulo: string; detalle?: ReactNode; info?: ReactNode; children: ReactNode; className?: string; derecha?: ReactNode; id?: string }) {
  return (
    <section
      id={id}
      className={`relative min-w-0 scroll-mt-28 overflow-hidden rounded-2xl p-4 sm:p-5 sala-entra ${className}`}
      style={{ background: S.panel, border: `1px solid ${S.borde}`, boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04), 0 20px 60px -30px rgba(0,0,0,0.8)", backdropFilter: "blur(10px)" }}
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: "linear-gradient(90deg, transparent, rgba(120,190,255,0.55), transparent)" }} />
      <header className="mb-3 flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <h2 className="fuente-club flex items-center gap-2 text-[19px] uppercase tracking-[0.16em]" style={{ color: S.texto }}>
            <span aria-hidden className="inline-block h-4 w-[3px] shrink-0 rounded-full" style={{ background: S.oro }} />
            {titulo}
            {info && <InfoTip etiqueta={`Cómo se lee: ${titulo}`}>{info}</InfoTip>}
          </h2>
          {detalle && (
            <p className="mt-0.5 max-w-[70ch] text-[14px] leading-snug" style={{ color: S.tenue }}>
              {detalle}
            </p>
          )}
        </div>
        {derecha}
      </header>
      {children}
    </section>
  );
}

/** Un botón de pastilla (capas, tramos, filtros). */
export function Pastilla({ activa, onClick, children, desactivada, titulo }: { activa: boolean; onClick: () => void; children: ReactNode; desactivada?: boolean; titulo?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desactivada}
      aria-pressed={activa}
      title={titulo}
      className="min-h-[32px] shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-35"
      style={{ background: activa ? "rgba(120,190,255,0.22)" : "rgba(255,255,255,0.04)", color: activa ? S.texto : S.suave, border: `1px solid ${activa ? "rgba(120,190,255,0.65)" : S.borde}` }}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  MARCADOR                                                           */
/* ------------------------------------------------------------------ */

export type Titular = { texto: string; clave: string; detalle: string };

export function Marcador({
  p,
  t,
  c,
  modo,
  parte: _parte,
  prob,
  justo,
  titular,
  hitos,
  fichas,
  k,
  aviso,
  enlace,
  conVideo = false,
  tv = false,
}: {
  p: Partido;
  t: number;
  c: { L: Cifras; V: Cifras };
  modo: "vivo" | "repeticion" | "final";
  parte: number;
  prob: { L: number; X: number; V: number };
  justo: { L: number; X: number; V: number };
  titular: Titular;
  hitos: Hito[];
  fichas: FichaGol[];
  k: Calibracion;
  /** Aviso en la cabecera del marcador (27/11/2026: «dominamos en xG y el marcador no lo refleja»). */
  aviso?: ReactNode;
  enlace?: EnlaceJugador;
  /** «▶ Ver gol» con el corte de Opta ya en B2 (sólo Primera RFEF). */
  conVideo?: boolean;
  /** 28/12/2026 (análisis, sala para el directo): en modo tele, el marcador compacto como en directo. */
  tv?: boolean;
}) {
  const [modoEquipo] = useModoEquipo();
  const escudoDe = useEscudoSala();
  /* 14/12/2026 (2.ª vuelta, análisis y marketing): si el gol aún no tiene su corte en B2, los goles del partido en el pop-up de siempre. */
  const cortes = useCortesOpta();
  const [escudoRoto, setEscudoRoto] = useState<Partial<Record<Lado, boolean>>>({});
  const avance = Math.min(1, t / DURACION);
  const R = 34;
  const circ = 2 * Math.PI * R;
  const final = modo === "final";
  /*
   * 28/12/2026 (análisis, sala para el directo): en directo y en la tele, la escalera del xG y la ficha de
   * cada gol van plegadas tras un botón (con los goles en una línea), para que «En una mirada» y «Lo que
   * pasa» se vean sin bajar a 1440×900. Acabado o en la repetición, abiertas como siempre.
   */
  const compacto = modo === "vivo" || tv;
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const desplegado = abierto ?? !compacto;
  /* Sin goles ni escalera (los primeros minutos) no hay nada que desplegar: sin botón. */
  const conEscalera = useMemo(() => curvaXg(p, t).length >= 3, [p, t]);
  const conPlegable = fichas.length > 0 || conEscalera;

  const equipo = (l: Lado) => {
    const e = l === "L" ? p.local : p.visitante;
    const yo = l === "L" ? c.L : c.V;
    const color = e.color;
    /* Los goles siempre (el 26/11 los cinco cambios del Murcia los echaban de la lista).
       28/11/2026 (jueces de estilo): ya no hay tope de 7, que dejaba fuera el cambio del 84′ que
       «Cómo se movió el partido» sí nombraba (las dos piezas leen las mismas marcas de Opta). Para que
       quepa, con 3 amarillas o más van todas en una sola línea. */
    const derecha = l === "L";
    /* 30/11/2026: el escudo junto al nombre (o en su lugar), según la preferencia de toda la web. */
    const url = escudoDe(e.nombre);
    const conEscudo = modoEquipo !== "nombre" && !!url && !escudoRoto[l];
    const conNombre = modoEquipo !== "escudo" || !conEscudo;
    return (
      <div className={`flex min-w-0 flex-col ${derecha ? "items-end text-right" : "items-start text-left"}`}>
        {/* En el móvil, escudo encima del nombre (todo el ancho para el nombre); en pantalla grande, al lado. */}
        <span className={`flex max-w-full min-w-0 flex-col gap-1 sm:items-center sm:gap-3 ${derecha ? "items-end sm:flex-row-reverse" : "items-start sm:flex-row"}`} title={e.nombre}>
          {conEscudo && url && (
            /* eslint-disable-next-line @next/next/no-img-element -- escudo pequeño por el proxy del mismo origen */
            <img src={url} alt={conNombre ? "" : e.nombre} width={44} height={44} loading="lazy" onError={() => setEscudoRoto((r) => ({ ...r, [l]: true }))} className={`shrink-0 object-contain ${conNombre ? "h-8 w-8 sm:h-11 sm:w-11" : "h-12 w-12 sm:h-16 sm:w-16"}`} style={{ filter: `drop-shadow(0 0 10px ${color}55)` }} />
          )}
          {/* En el móvil, el nombre corto (CASTILLA / MURCIA); en pantalla grande, el entero. */}
          {conNombre ? (
            <span className="fuente-club min-w-0 max-w-full uppercase leading-[1.02] tracking-[0.03em] sm:text-[clamp(20px,2.8vw,38px)] sm:tracking-[0.04em]" style={{ color: S.texto, textShadow: `0 0 24px ${color}66` }}>
              <span className={`block truncate sm:hidden ${tamCortoMovil(cortoMovil(p, l))}`}>{cortoMovil(p, l)}</span>
              <span className="hidden sm:block">
                <span className="line-clamp-2 break-words">{e.nombre}</span>
              </span>
            </span>
          ) : (
            <span className="sr-only">{e.nombre}</span>
          )}
        </span>
        <span className="mt-2 h-1 w-20 rounded-full sm:w-28" style={{ background: `linear-gradient(90deg, ${derecha ? "transparent" : color}, ${derecha ? color : "transparent"})`, boxShadow: `0 0 18px ${color}` }} />
        <span className="mt-2 flex flex-wrap items-center gap-1.5 font-mono text-[12px] tabular-nums sm:text-[13px]" style={{ color: S.suave, justifyContent: derecha ? "flex-end" : "flex-start" }}>
          {/* 27/12/2026 (análisis): fuera la chapa de xG de cada equipo; el xG va una vez, en el titular. */}
          {/* Dos trozos que no se parten por dentro (en el móvil salía «3 a / puerta»). 30/11/2026 (jueces a 390 px):
              el «·» va suelto y sólo en pantalla grande; en el móvil, al partir, colgaba al principio de la segunda línea. */}
          <span className="whitespace-nowrap">{yo.tiros} rem.</span>
          <span aria-hidden className="hidden sm:inline">·</span>
          <span className="whitespace-nowrap">{aPuertaDe(yo, l === "L" ? k.aPuerta?.L : k.aPuerta?.V)} a puerta</span>
        </span>
        {/* 14/12/2026 (3.ª vuelta, análisis y marketing): fuera de la cabecera la lista de cambios y tarjetas (en el móvil ocupaba media
            pantalla antes del gráfico). Están en la línea del tiempo (se tocan) y los goles, en la ficha de cada gol bajo el gráfico. */}
      </div>
    );
  };

  /* La barra: en juego, la probabilidad en vivo; al final, el resultado justo por las ocasiones. */
  const barra = final ? justo : prob;
  /* 27/12/2026 (análisis y marketing): los tres porcentajes por mayor resto, para que sumen 100. */
  const pcts = porcentajes3(barra);
  const partes = titular.texto.split(titular.clave);

  return (
    <section className={`relative overflow-hidden rounded-3xl px-3 sm:px-8 sala-entra ${compacto ? "py-3 sm:py-4" : "py-4 sm:py-5"}`} style={{ background: "radial-gradient(120% 140% at 50% 0%, rgba(40,80,160,0.38), rgba(5,12,26,0.65) 60%)", border: `1px solid ${S.borde}` }}>
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-40" style={{ background: `linear-gradient(90deg, ${p.local.color}22, transparent 35%, transparent 65%, ${p.visitante.color}22)` }} />
      {modo === "vivo" && <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 sala-barrido" style={{ background: "linear-gradient(90deg, transparent, rgba(120,190,255,0.06), transparent)" }} />}
      {aviso}
      <div className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 sm:gap-8">
        {equipo("L")}
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-1.5 sm:gap-5">
            <span key={`L${c.L.goles}`} className={`fuente-club leading-none tabular-nums sala-destello ${compacto ? "text-[clamp(38px,6vw,84px)]" : "text-[clamp(38px,7vw,104px)]"}`} style={{ color: S.texto, textShadow: `0 0 30px ${p.local.color}` }}>
              {c.L.goles}
            </span>
            <div className="relative grid place-items-center">
              <svg width="78" height="78" viewBox="0 0 84 84" aria-hidden className="h-[58px] w-[58px] sm:h-[78px] sm:w-[78px]">
                <circle cx="42" cy="42" r={R} fill="none" stroke={S.linea} strokeWidth="4" />
                <circle cx="42" cy="42" r={R} fill="none" stroke={final ? S.oro : "url(#sala-anillo)"} strokeWidth="4" strokeLinecap="round" strokeDasharray={`${circ * avance} ${circ}`} transform="rotate(-90 42 42)" style={{ transition: "stroke-dasharray .6s ease" }} />
                <defs>
                  <linearGradient id="sala-anillo" x1="0" x2="1">
                    <stop offset="0" stopColor={p.local.color} />
                    <stop offset="1" stopColor={p.visitante.color} />
                  </linearGradient>
                </defs>
              </svg>
              <span className="absolute font-mono text-[15px] font-bold tabular-nums sm:text-[17px]" style={{ color: final ? S.oro : S.texto }}>
                {/* 28/11/2026 (análisis): un solo indicador de estado; el anillo da el minuto y la pastilla dice «Final». */}
                {relojEn(p, final ? Math.max(0, t - 0.01) : t)}
              </span>
            </div>
            <span key={`V${c.V.goles}`} className={`fuente-club leading-none tabular-nums sala-destello ${compacto ? "text-[clamp(38px,6vw,84px)]" : "text-[clamp(38px,7vw,104px)]"}`} style={{ color: S.texto, textShadow: `0 0 30px ${p.visitante.color}` }}>
              {c.V.goles}
            </span>
          </div>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em]" style={{ background: modo === "vivo" ? "rgba(255,60,90,0.16)" : final ? "rgba(233,196,106,0.14)" : "rgba(120,170,255,0.12)", color: modo === "vivo" ? "#FF6B86" : final ? S.oro : S.info, border: `1px solid ${modo === "vivo" ? "rgba(255,80,110,0.45)" : final ? "rgba(233,196,106,0.45)" : S.borde}` }}>
            {modo === "vivo" && <span className="h-1.5 w-1.5 rounded-full sala-latido" style={{ background: "#FF4D6D" }} />}
            {modo === "vivo" ? "En directo" : final ? "Final" : "Repetición"}
          </span>
        </div>
        {equipo("V")}
      </div>

      {/* EL PARTIDO EN UNA FRASE. */}
      <div className={`relative mx-auto max-w-[46rem] text-center ${compacto ? "mt-2" : "mt-3"}`}>
        <p className="fuente-club text-[clamp(20px,2.6vw,32px)] leading-tight tracking-[0.02em]" style={{ color: S.texto }}>
          {partes.length > 1 ? (
            <>
              {partes[0]}
              <span style={{ color: S.oro }}>{titular.clave}</span>
              {partes.slice(1).join(titular.clave)}
            </>
          ) : (
            titular.texto
          )}
          {/* 27/12/2026 (análisis): la cifra en la misma línea del titular («… y lo merece · xG 1,82 a 0,63»), sin chapas aparte. */}
          {titular.detalle && !/xG/.test(titular.texto) ? (
            <abbr title="xG, goles esperados: la probabilidad de gol de cada remate, sumada (0,30 = una ocasión de gol de cada tres)" className="ml-2 whitespace-nowrap font-mono text-[0.7em] no-underline" style={{ color: S.suave }}>
              · {titular.detalle.replace(" – ", " a ")}
            </abbr>
          ) : null}
        </p>
        {/* 14/12/2026 (3.ª vuelta, análisis y marketing): el xG, una sola vez (junto a cada equipo); fuera la línea «xG 1,11 – 1,07» bajo el titular. */}
        <span aria-hidden className="mx-auto mt-2 block h-[2px] w-24 rounded-full" style={{ background: `linear-gradient(90deg, transparent, ${S.oro}, transparent)` }} />
      </div>

      {/* 28/12/2026 (análisis): plegado, los goles en una línea y un botón que abre la escalera y la ficha de cada gol. */}
      {(compacto || abierto != null) && conPlegable && (
        <div className="relative mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[13px] sm:text-[14px]">
          {!desplegado &&
            fichas.map((g, i) => (
              <span key={i} className="whitespace-nowrap font-mono tabular-nums" style={{ color: S.suave }}>
                ⚽ {reloj(g.reloj, g.parte)} <b style={{ color: colorDe(p, g.lado) }}>{g.goleador}</b>
              </span>
            ))}
          <button type="button" onClick={() => setAbierto(!desplegado)} aria-expanded={desplegado} className="inline-flex min-h-[36px] items-center rounded-full px-3.5 py-1 text-[13px] font-semibold" style={{ background: "rgba(255,255,255,0.04)", color: S.suave, border: `1px solid ${S.borde}` }}>
            {desplegado ? "Plegar el xG acumulado y los goles ▴" : fichas.length ? "Cómo llegó cada gol y el xG acumulado ▾" : "El xG acumulado ▾"}
          </button>
        </div>
      )}

      {/* 28/11/2026 (jueces de estilo): el primer gráfico, la escalera del xG acumulado con los goles. */}
      {desplegado && <EscaleraXg p={p} t={t} hitos={hitos} />}

      {/* LA FICHA DE CADA GOL (experto de fútbol): de dónde nace, cuánto tarda y desde dónde se remata. */}
      {desplegado && fichas.length > 0 && (
        <ul className="relative mx-auto mt-3 grid max-w-[58rem] gap-1.5" aria-label="Cómo llegó cada gol">
          {fichas.map((g, i) => (
            <li key={i} className="rounded-lg px-3 py-1.5 text-[13px] leading-snug sm:text-[14px]" style={{ background: "rgba(255,255,255,0.035)", borderLeft: `3px solid ${colorDe(p, g.lado)}`, color: S.suave }}>
              <span className="font-mono font-bold tabular-nums" style={{ color: S.texto }}>
                ⚽ {reloj(g.reloj, g.parte)} · {g.marcador}
              </span>{" "}
              <b style={{ color: colorDe(p, g.lado) }}>
                <NombreJugador lado={g.lado} nombre={(g.goleadorId && p.jugadores.get(g.goleadorId)?.nombre) || ""} texto={g.goleador} enlace={g.goleadorId ? enlace : undefined} color={colorDe(p, g.lado)} />
              </b>
              {g.asistente ? <span> (pase de {g.asistente})</span> : null} · {g.origen}
              {/* 27/12/2026 (marketing): ni «0 pases» ni «0 s» (y nunca en el penalti). */}
              {g.zona ? <>{g.pases > 0 && g.jugada !== "penalti" ? ` · ${g.pases} ${g.pases === 1 ? "pase" : "pases"}` : ""}{g.segundos > 0 && g.jugada !== "penalti" ? ` · ${g.segundos} s` : ""} · {g.zona}</> : null}
              {g.xG != null ? <span style={{ color: S.tenue }}> · xG {fmt(g.xG, 2)}</span> : null}
              {/* 14/12/2026 (marketing): el gol a balón parado del rival lleva a su ABP, con el equipo ya elegido. */}
              {p.nuestro && g.lado !== p.nuestro && /córner|falta|saque de banda|penalti/.test(g.origen) ? (
                <Link
                  href={`/scout-rival-abp?equipo=${encodeURIComponent((g.lado === "L" ? p.local : p.visitante).nombre)}`}
                  className="ml-2 inline-flex items-center whitespace-nowrap rounded-lg border border-[#C8A96B]/40 px-2 py-0.5 text-[12px] font-semibold hover:bg-[#C8A96B]/10"
                  style={{ color: S.oro }}
                >
                  Su ABP ›
                </Link>
              ) : null}
              {/* 28/11/2026 (fútbol): el gol en vídeo, el corte de Opta ya en B2; si no está, no sale. */}
              {conVideo && p.fecha && (
                corteOpta({ partido: p.id, parte: g.parte, segundo: Math.round(g.reloj * 60) }, cortes) ? (
                  <span className="ml-2 inline-block align-middle">
                    <VideoOpta evento={{ partido: p.id, fecha: p.fecha.slice(0, 10), parte: g.parte, segundo: Math.round(g.reloj * 60) }} tipo="shots" etiqueta="▶ Ver el gol" soloCorte descripcion={`Gol de ${g.goleador}, ${reloj(g.reloj, g.parte)}`} />
                  </span>
                ) : (
                  <BotonGolesEnVideo
                    equipo={(g.lado === "L" ? p.local : p.visitante).nombre}
                    lado="favor"
                    partido={p.id}
                    fecha={p.fecha.slice(0, 10)}
                    className="ml-2 inline-flex items-center whitespace-nowrap rounded-lg border border-[#C8A96B]/40 px-2 py-0.5 text-[12px] font-semibold hover:bg-[#C8A96B]/10"
                    title={`Los goles del partido en vídeo, con el de ${g.goleador} (${reloj(g.reloj, g.parte)})`}
                  >
                    <span style={{ color: S.oro }}>▶ Ver el gol</span>
                  </BotonGolesEnVideo>
                )
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Probabilidad en vivo o resultado justo: cifras grandes a los lados, barra en medio. */}
      <div className={`relative ${compacto ? "mt-2" : "mt-3"}`}>
        <p className="mb-1 text-center text-[12px] font-semibold uppercase tracking-[0.16em]" style={{ color: S.suave }}>
          {final ? "Resultado justo según las ocasiones (cada remate, gol con la probabilidad de su xG)" : "Probabilidad de cada resultado ahora"}
        </p>
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 sm:gap-3">
          <span className="text-right">
            <span className="block font-mono text-[clamp(18px,2.2vw,28px)] font-bold tabular-nums leading-none" style={{ color: colorDe(p, "L") }}>
              {pcts.L}
            </span>
            <span className="flex justify-end text-[11px] uppercase tracking-[0.12em]" style={{ color: S.suave }}>
              <NombreEquipo p={p} l="L" lado={14} />
            </span>
          </span>
          <div className="flex h-4 overflow-hidden rounded-full sm:h-5" style={{ border: `1px solid ${S.borde}`, background: "rgba(255,255,255,0.03)" }}>
            {(["L", "X", "V"] as const).map((q) => (
              <div
                key={q}
                title={`${q === "X" ? "Empate" : cortoDe(p, q)}: ${pcts[q]}`}
                style={{
                  width: `${Math.max(barra[q] * 100, 0)}%`,
                  background: q === "X" ? "rgba(180,196,225,0.32)" : `linear-gradient(90deg, ${colorDe(p, q)}dd, ${colorDe(p, q)}99)`,
                  transition: "width .7s cubic-bezier(.2,.8,.2,1)",
                  boxShadow: q === "X" ? undefined : `inset 0 0 16px ${colorDe(p, q)}66`,
                }}
              />
            ))}
          </div>
          <span className="text-left">
            <span className="block font-mono text-[clamp(18px,2.2vw,28px)] font-bold tabular-nums leading-none" style={{ color: colorDe(p, "V") }}>
              {pcts.V}
            </span>
            <span className="flex text-[11px] uppercase tracking-[0.12em]" style={{ color: S.suave }}>
              <NombreEquipo p={p} l="V" lado={14} />
            </span>
          </span>
        </div>
        <p className="mt-1 text-center font-mono text-[12px] tabular-nums" style={{ color: S.suave }}>
          Empate {pcts.X}
        </p>
        {/* 10/12/2026 (jueces de fútbol): la base del resultado justo, debajo: con cuántos remates de cada uno sale. */}
        {final ? (
          <p className="mt-0.5 text-center text-[12px]" style={{ color: S.tenue }}>
            Con los {c.L.tiros} {c.L.tiros === 1 ? "remate" : "remates"} de {cortoDe(p, "L")} y {c.V.tiros === 1 ? "el" : "los"} {c.V.tiros} de {cortoDe(p, "V")}
          </p>
        ) : null}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  PARTIDO SIN ACCIONES (30/11/2026)                                  */
/* ------------------------------------------------------------------ */

/*
| Los jueces abrieron un partido acabado cuyo documento no traía el evento a
| evento: la sala pintaba «FINAL» con el reloj en 1′, «Arranca el partido»,
| xG 0,00, «0 rem.» y «Empate 100 %». Ahora, sin acciones, sólo se enseña lo
| que sí hay: el marcador y las cifras oficiales de Opta (`equipos`, que
| llegan aunque falte el evento a evento) y, si está acabado, una tarjeta que
| dice qué pasa y a dónde ir. Lo que no tiene dato no se nombra.
*/
export function SinAcciones({ p, enJuego, onUltimo, analisisHref }: { p: Partido; enJuego: boolean; onUltimo?: () => void; analisisHref?: string }) {
  const gL = p.local.opta.Goal;
  const gV = p.visitante.opta.Goal;
  const conGoles = gL != null && gV != null;
  const final = p.acabado;
  const titular = final ? `Final: ${p.local.nombre}${conGoles ? ` ${gL}-${gV} ` : " – "}${p.visitante.nombre}` : "Arranca el partido";
  const cifras = (l: Lado) => {
    const o = (l === "L" ? p.local : p.visitante).opta;
    const trozos: string[] = [];
    if (o.ExpG != null) trozos.push(`xG ${fmt(o.ExpG, 2)}`);
    if (o.ShtIncBl != null) trozos.push(`${o.ShtIncBl} rem.`);
    if (o.SOG != null) trozos.push(`${o.SOG} a puerta`);
    if (o["Poss%"] != null) trozos.push(`${fmt(o["Poss%"], 0)} % posesión`);
    return trozos;
  };
  /* Antes de empezar Opta da las cifras a 0: sólo se enseñan con el partido acabado o en juego. */
  const conCifras = (final || enJuego) && (cifras("L").length > 0 || cifras("V").length > 0);
  const lado = (l: Lado) => (
    <div className={`flex min-w-0 flex-col gap-2 ${l === "L" ? "items-end text-right" : "items-start text-left"}`}>
      <NombreEquipo p={p} l={l} lado={40} className={`fuente-club text-[17px] uppercase sm:text-[clamp(20px,2.6vw,34px)] ${l === "L" ? "flex-row-reverse" : ""}`} textoClassName="line-clamp-2 break-words" />
      {conCifras && (
        <span className={`flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[12px] tabular-nums sm:text-[13px] ${l === "L" ? "justify-end" : ""}`} style={{ color: S.suave }}>
          {cifras(l).map((x) => (
            <span key={x} className="whitespace-nowrap">
              {x}
            </span>
          ))}
        </span>
      )}
    </div>
  );
  const estado = final ? "Final" : enJuego ? "En directo" : "Por empezar";
  const colorEstado = final ? S.oro : enJuego ? "#FF6B86" : S.info;
  return (
    <section className="relative overflow-hidden rounded-3xl px-3 py-5 sm:px-8 sm:py-6 sala-entra" style={{ background: "radial-gradient(120% 140% at 50% 0%, rgba(40,80,160,0.38), rgba(5,12,26,0.65) 60%)", border: `1px solid ${S.borde}` }}>
      <div className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 sm:gap-8">
        {lado("L")}
        <div className="flex flex-col items-center">
          {/* Acabado: el resultado oficial y «Final», sin reloj. Sin empezar o recién empezado: 0′ y el estado. */}
          {final ? (
            conGoles && (
              <span className="fuente-club text-[clamp(44px,9vw,110px)] leading-none tabular-nums" style={{ color: S.texto }}>
                {gL}-{gV}
              </span>
            )
          ) : (
            <span className="font-mono text-[22px] font-bold tabular-nums sm:text-[28px]" style={{ color: S.texto }}>
              0′
            </span>
          )}
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: colorEstado, border: `1px solid ${colorEstado}66`, background: `${colorEstado}1f` }}>
            {enJuego && !final && <span className="h-1.5 w-1.5 rounded-full sala-latido" style={{ background: "#FF4D6D" }} />}
            {estado}
          </span>
        </div>
        {lado("V")}
      </div>
      <p className="relative mx-auto mt-5 max-w-[46rem] text-center fuente-club text-[clamp(20px,2.6vw,32px)] leading-tight tracking-[0.02em]" style={{ color: S.texto }}>
        {titular}
      </p>
      {conCifras && (
        <p className="relative mt-1 text-center text-[12px]" style={{ color: S.tenue }}>
          Cifras oficiales de Opta del partido
        </p>
      )}
      <div className="relative mx-auto mt-5 max-w-[40rem] rounded-2xl px-4 py-4 text-center" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid ${S.borde}` }}>
        <p className="text-[15px] leading-snug" style={{ color: S.suave }}>
          {final
            ? "Opta todavía no ha publicado las acciones de este partido; en cuanto lleguen se verán aquí."
            : /* 28/12/2026 (fútbol): en la 1.ª RFEF Opta no da acciones en juego; decir que llegan al acabar, no «en cuanto llegue la primera». */
              /rfef/i.test(p.liga) || [p.local.nombre, p.visitante.nombre].includes("Real Madrid II")
              ? "Opta publica las acciones de esta categoría al acabar el partido; entonces se verán aquí solas (se mira cada 30 s)."
              : "Opta aún no ha dado ninguna acción de este partido; la sala se llena sola en cuanto llegue la primera (se mira cada 30 s)."}
        </p>
        {final && (onUltimo || analisisHref) && (
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {onUltimo && (
              <button type="button" onClick={onUltimo} className="inline-flex min-h-[36px] items-center rounded-full px-4 py-1.5 text-[13px] font-semibold" style={{ background: "rgba(120,190,255,0.18)", color: S.texto, border: "1px solid rgba(120,190,255,0.55)" }}>
                Ver el último partido con acciones
              </button>
            )}
            {analisisHref && (
              <Link href={analisisHref} className="inline-flex min-h-[36px] items-center rounded-full px-4 py-1.5 text-[13px] font-semibold" style={{ border: `1px solid ${S.borde}`, color: S.suave }}>
                Análisis del partido
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  LA ESCALERA DEL xG (28/11/2026)                                    */
/* ------------------------------------------------------------------ */

/*
| Bajo el marcador, el desarrollo del partido de un vistazo: cada remate sube
| la escalera de su equipo lo que vale su xG, y cada gol es un balón sobre ella.
| 28/12/2026 (análisis): cada línea lleva al final su total («Castilla 1,82»),
| la misma suma que el marcador (xgSuma, que junta los remates de una jugada).
*/
export function EscaleraXg({ p, t, hitos }: { p: Partido; t: number; hitos: Hito[] }) {
  const xg = useMemo(() => curvaXg(p, t), [p, t]);
  if (xg.length < 3) return null;
  const fin = Math.max(DURACION, t);
  const maxXg = Math.max(0.5, ...xg.map((q) => Math.max(q.L, q.V)));
  const valorEn = (k: Lado, m: number) => {
    let v = 0;
    for (const q of xg) {
      if (q.min > m + 1e-6) break;
      v = q[k];
    }
    return v;
  };
  const goles = hitos.filter((h) => h.tipo === "gol");
  /*
   * 28/11/2026 (los tres jueces): a 390 px era una tira ilegible. Dos dibujos del mismo dato:
   * en el móvil más estrecho y alto (unos 170 px, letras de 0′/45′/90′ legibles); en pantalla
   * grande, el de siempre.
   */
  /*
   * 4.ª ronda (los tres jueces: el balón del 90+4′ tapaba «Huesca 0,63» y la línea tachaba «Castilla 1,82»):
   * a la derecha se reserva el ancho del rótulo más largo y cada total se escribe después del final de su
   * línea, pasado el radio del balón, y encima de todo (se pinta después de los balones).
   */
  const ultimo = xg[xg.length - 1];
  const rotuloDe = (k: Lado) => `${cortoDe(p, k)} ${fmt(ultimo[k], 2)}`;
  const dibujo = (W: number, H: number, letra: number, clase: string) => {
    const hueco = (letra + 5) * 0.6;
    const margen = hueco + Math.max(rotuloDe("L").length, rotuloDe("V").length) * letra * 0.58 + 6;
    const X = (m: number) => 34 + (m / fin) * (W - 50 - margen);
    const Y = (v: number) => H - letra - 9 - (v / maxXg) * (H - letra - 23);
    const linea = (k: Lado) => xg.map((q, i) => `${i ? "L" : "M"}${X(q.min)},${Y(q[k])}`).join(" ");
    return (
      <svg viewBox={`0 0 ${W} ${H}`} className={clase} role="img" aria-label="Escalera del xG acumulado de cada equipo, con los goles">
        {[0, 45, 90].map((m) => (
          <g key={m}>
            <line x1={X(enJuego(p, m))} x2={X(enJuego(p, m))} y1={6} y2={H - letra - 7} stroke={S.linea} strokeDasharray={m === 45 ? "4 4" : undefined} />
            <text x={X(enJuego(p, m))} y={H - 4} textAnchor="middle" fontSize={letra} style={{ fill: S.tenue }}>
              {m}′
            </text>
          </g>
        ))}
        <line x1={X(0)} x2={X(fin)} y1={Y(0)} y2={Y(0)} stroke={S.linea} />
        {(["L", "V"] as Lado[]).map((k) => (
          <path key={k} d={linea(k)} fill="none" stroke={colorDe(p, k)} strokeWidth={W < 600 ? 3 : 3.5} strokeLinejoin="round" />
        ))}
        {goles.map((g, i) => (
          <text key={i} x={X(g.min)} y={Y(valorEn(g.lado, g.min)) - 6} textAnchor="middle" fontSize={letra + 5}>
            ⚽
            <title>{`${reloj(g.reloj, g.parte)} · ${g.jugador}`}</title>
          </text>
        ))}
        {/* 28/12/2026 (análisis: «la curva no tiene escala»): cada línea rotulada al final con su total, «Castilla 1,82». */}
        {(() => {
          const u = ultimo;
          const alto: Lado = u.L >= u.V ? "L" : "V";
          const junto = Math.abs(Y(u.L) - Y(u.V)) < letra + 4;
          return (["L", "V"] as Lado[]).map((k) => {
            /* Juntas, la de arriba sube y la de abajo baja; si no, cada una a la altura del final de su línea. */
            const y = !junto ? Y(u[k]) + letra * 0.35 : k === alto ? Y(u[k]) - 2 : Y(u[k]) + letra + 2;
            return (
              <text key={`fin-${k}`} x={X(u.min) + hueco} y={Math.max(letra, Math.min(H - letra - 10, y))} textAnchor="start" fontSize={letra} fontWeight={700} style={{ fill: colorDe(p, k), paintOrder: "stroke", stroke: S.fondo, strokeWidth: 3 }}>
                {rotuloDe(k)}
              </text>
            );
          });
        })()}
      </svg>
    );
  };
  return (
    <figure className="relative mx-auto mt-4 max-w-[58rem]">
      {/* La leyenda baja de línea si no cabe (antes se cortaba «· gol» en el móvil). */}
      <figcaption className="mb-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: S.suave }}>
        <span>xG acumulado (goles esperados: la probabilidad de gol de cada remate, sumada)</span>
        {(["L", "V"] as Lado[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1 normal-case tracking-normal">
            <span className="inline-block h-[3px] w-4 rounded-full" style={{ background: colorDe(p, k) }} />
            <NombreEquipo p={p} l={k} lado={15} />
          </span>
        ))}
        <span className="whitespace-nowrap normal-case tracking-normal">⚽ gol</span>
      </figcaption>
      {dibujo(420, 190, 15, "block h-auto w-full sm:hidden")}
      {dibujo(1000, 132, 13, "hidden h-auto w-full sm:block")}
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/*  QUÉ TRAMO SE MIRA                                                  */
/* ------------------------------------------------------------------ */

export function SelectorTramo({ valor, onCambia, disponibles }: { valor: TramoClave; onCambia: (v: TramoClave) => void; disponibles: Record<TramoClave, boolean> }) {
  const opciones: { k: TramoClave; t: string; titulo?: string }[] = [
    { k: "todo", t: "Todo" },
    { k: "p1", t: "1.ª parte" },
    { k: "p2", t: "2.ª parte" },
    { k: "u15", t: "Últimos 15′" },
    { k: "cambio", t: "Desde el último cambio", titulo: "Con los cambios en el documento (desde el 26/11/2026)" },
  ];
  return (
    /* 28/11/2026 (jueces de estilo): en el móvil se cortaba a la derecha sin aviso; ahora baja de línea. */
    <div className="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label="Qué tramo del partido se mira">
      <span className="shrink-0 text-[12px] font-semibold uppercase tracking-[0.16em]" style={{ color: S.suave }}>
        Mirar
      </span>
      {opciones.map((o) => (
        <Pastilla key={o.k} activa={valor === o.k} onClick={() => onCambia(o.k)} desactivada={!disponibles[o.k]} titulo={o.titulo}>
          {o.t}
        </Pastilla>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LO NUEVO (28/12/2026)                                              */
/* ------------------------------------------------------------------ */

/**
 * Lo que acaba de entrar en el directo (28/12/2026, juez de fútbol, pedido en la
 * primera ronda): un gol, una roja o un aviso que no estaba en la lectura
 * anterior. Lo calcula la sala (SalaPartido) y lo enseña 10 s en su barra fija;
 * `AvisoNovedad` se puede montar también en la cabecera del Banquillo.
 */
export type Novedad = { clave: string; reloj: string; texto: string; bloque: string; tono: "favor" | "aviso" | "info"; tipo: "gol" | "roja" | "aviso" };

export function AvisoNovedad({ n, onIr, className = "" }: { n: Novedad; onIr?: (n: Novedad) => void; className?: string }) {
  const color = n.tono === "favor" ? S.favor : n.tono === "aviso" ? S.aviso : S.info;
  return (
    <button
      type="button"
      role="status"
      aria-live="polite"
      onClick={() => onIr?.(n)}
      className={`sala-entra inline-flex min-h-[32px] min-w-0 max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-left text-[13px] font-semibold pointer-coarse:min-h-[44px] ${className}`}
      style={{ background: `color-mix(in srgb, ${color} 18%, #030812)`, border: `1px solid ${color}`, color: S.texto }}
      title="Ir a su bloque"
    >
      <span className="shrink-0 rounded-full px-1.5 py-px text-[10px] font-bold uppercase tracking-[0.12em]" style={{ background: color, color: "#031020" }}>
        Nuevo
      </span>
      <span className="shrink-0 font-mono tabular-nums" style={{ color }}>{n.reloj}</span>
      <span className="min-w-0 truncate">{n.texto}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  QUÉ TOCAMOS (28/11/2026)                                           */
/* ------------------------------------------------------------------ */

/** El bloque de la sala que sostiene cada orden (para saltar a su cifra). */
const BLOQUE_DE: { re: RegExp; id: string; texto: string }[] = [
  { re: /^carril/, id: "sala-campo", texto: "por dónde llega" },
  { re: /^tocar-salida/, id: "sala-abp", texto: "las pérdidas" },
  { re: /^tocar-corner/, id: "sala-abp-lista", texto: "el balón parado, acción a acción" },
  { re: /^ppda/, id: "sala-duelo", texto: "el cara a cara" },
  { re: /^tocar-ataque/, id: "sala-campo", texto: "los remates" },
  { re: /^mirada-/, id: "sala-mirada", texto: "en una mirada" },
  /* 28/12/2026: el relleno de «Qué tocamos» que En una mirada no enseña lleva a su bloque. */
  { re: /^resto-sala-tendencia/, id: "sala-tendencia", texto: "la tendencia" },
  { re: /^resto-sala-duelos/, id: "sala-duelos", texto: "los duelos" },
  { re: /^resto-sala-plan/, id: "sala-plan", texto: "el plan" },
];

/**
 * El salto a un bloque con la flecha hacia donde está (28/12/2026, marketing:
 * «ver en una mirada ↓» apuntaba abajo con el bloque arriba). Se mide tras montar.
 */
function SaltoBloque({ id, texto }: { id: string; texto: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [arriba, setArriba] = useState(false);
  useEffect(() => {
    const yo = ref.current;
    const el = document.getElementById(id);
    if (!yo || !el) return;
    const encima = el.getBoundingClientRect().top < yo.getBoundingClientRect().top;
    void Promise.resolve().then(() => setArriba(encima));
  }, [id]);
  return (
    <a ref={ref} href={`#${id}`} className="ml-1.5 whitespace-nowrap text-[12px] font-semibold underline decoration-dotted underline-offset-2" style={{ color: S.suave }}>
      ver {texto} {arriba ? "↑" : "↓"}
    </a>
  );
}

/**
 * Lo que se entrena el martes (experto de fútbol): antes iba en la tercera
 * tarjeta de la columna derecha («Para el próximo partido»); ahora a todo el
 * ancho bajo el marcador, cada orden con su cifra y un salto al bloque de la
 * sala que la sostiene. Sólo en los partidos del Castilla (desde nuestro lado).
 */
/**
 * LA TAREA DE CADA ORDEN (14/12/2026, 3.ª vuelta, análisis y marketing): qué
 * tarea mide esa acción y qué se cuenta en ella. Sólo con el interruptor «Qué
 * entrenar y microciclo» encendido (apagado por defecto). El objetivo con cifra
 * sale sólo si la orden trae su métrica con base (`apoyo`); sin fuente, no hay cifra.
 */
const TAREA_DE: { re: RegExp; tarea: string; contar: string }[] = [
  { re: /^tocar-ataque/, tarea: "finalización 6 contra 6 + 2 comodines en el último cuarto: el gol tras pase atrás o al segundo palo vale doble", contar: "remates tras pase atrás o al segundo palo sobre el total de remates" },
  { re: /^tocar-corner/, tarea: "córner defensivo 8 contra 8 con oposición real, atacando el primer palo", contar: "primeros contactos ganados sobre los córners lanzados" },
  { re: /^tocar-salida/, tarea: "salida de balón 6 contra 4 con presión alta: el pivote de tercer hombre o el envío largo", contar: "pérdidas en nuestro primer tercio" },
  { re: /^carril/, tarea: "juego de posición 7 contra 7 con carril de banda: ayuda del interior al lateral", contar: "balones que entran por ese carril" },
  { re: /^ppda/, tarea: "presión tras pérdida 5 contra 5 en espacio reducido: 6 segundos para robar", contar: "pases que da el rival antes de nuestra primera acción defensiva" },
];

/** La métrica que sostiene una orden: su cifra de hoy, lo que suele (con su base) y el objetivo, en la misma unidad. */
export type ApoyoTocar = { metrica: string; objetivo?: string };

/**
 * 27/12/2026 (jueces de la sala): `planTexto` da nombre al botón del plan (acabado el partido, «Plan del
 * próximo partido: <rival> →», no el del rival ya jugado); las consignas con poca muestra llevan
 * «tendencia», y las de un gol encajado, su «▶ Ver el gol».
 */
export function QueTocamos({ lista, final, planHref, planTexto, apoyo, p }: { lista: Consigna[]; final: boolean; planHref?: string; planTexto?: string; apoyo?: Record<string, ApoyoTocar>; p?: Partido }) {
  if (!lista.length) return null;
  return (
    <section className="sala-entra relative min-w-0 overflow-hidden rounded-2xl p-4 sm:p-5" style={{ background: "linear-gradient(90deg, rgba(233,196,106,0.12), rgba(14,26,48,0.62))", border: "1px solid rgba(233,196,106,0.45)" }}>
      <header className="mb-2 flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="fuente-club flex items-center gap-2 text-[17px] uppercase tracking-[0.16em]" style={{ color: S.oro }}>
          <span aria-hidden className="inline-block h-4 w-[3px] shrink-0 rounded-full" style={{ background: S.oro }} />
          {final ? "Qué tocamos esta semana" : "Qué tocar ahora"}
        </h2>
        {planHref && (
          <Link href={planHref} className={planTexto ? "inline-flex min-h-[32px] items-center rounded-full px-3 py-1 text-[13px] font-semibold" : "text-[12px] font-semibold underline decoration-dotted underline-offset-2"} style={planTexto ? { color: S.oro, border: "1px solid rgba(233,196,106,0.5)" } : { color: S.suave }}>
            {planTexto ?? "Abrir el plan de partido"}
          </Link>
        )}
      </header>
      <ol className="grid gap-2 md:grid-cols-2">
        {lista.map((x, i) => {
          const b = BLOQUE_DE.find((q) => q.re.test(x.clave));
          return (
            <li key={x.clave} className="flex min-w-0 gap-2.5 rounded-xl px-3 py-2 text-[14px] leading-snug" style={{ background: "rgba(255,255,255,0.035)", color: S.texto }}>
              <span className="fuente-club grid h-6 w-6 shrink-0 place-items-center rounded-full text-[13px]" style={{ background: "rgba(233,196,106,0.16)", color: S.oro, border: "1px solid rgba(233,196,106,0.5)" }}>
                {i + 1}
              </span>
              <span className="min-w-0">
                {x.poca && (
                  <span className="mr-1.5 rounded-full px-1.5 py-px text-[11px] font-semibold" style={{ border: `1px solid ${S.borde}`, color: S.tenue }}>
                    tendencia
                  </span>
                )}
                {x.texto}
                {x.gol && p?.fecha && (
                  <BotonGolesEnVideo
                    equipo={(x.gol.lado === "L" ? p.local : p.visitante).nombre}
                    lado="favor"
                    partido={p.id}
                    fecha={p.fecha.slice(0, 10)}
                    className="ml-1.5 inline-flex items-center whitespace-nowrap rounded-lg border border-[#C8A96B]/40 px-2 py-0.5 text-[12px] font-semibold hover:bg-[#C8A96B]/10"
                    title={`Los goles del partido en vídeo, con el de ${x.gol.goleador} (${reloj(x.gol.reloj, x.gol.parte)})`}
                  >
                    <span style={{ color: S.oro }}>▶ Ver el gol</span>
                  </BotonGolesEnVideo>
                )}
                {b && <SaltoBloque id={b.id} texto={b.texto} />}
                {/* 14/12/2026 (3.ª vuelta, marketing): la métrica que la sostiene, con su «suele» y su base. */}
                {apoyo?.[x.clave] && (
                  <span className="mt-0.5 block text-[13px]" style={{ color: S.tenue }}>
                    {apoyo[x.clave].metrica}
                  </span>
                )}
                {(() => {
                  const tarea = TAREA_DE.find((q) => q.re.test(x.clave));
                  return tarea ? (
                    <Entrenar>
                      <span className="mt-1 block text-[13px] leading-snug" style={{ color: S.suave }}>
                        <b style={{ color: S.oro }}>Tarea:</b> {tarea.tarea}. <b style={{ color: S.oro }}>Qué contar:</b> {tarea.contar}.
                        {apoyo?.[x.clave]?.objetivo ? (
                          <>
                            {" "}
                            <b style={{ color: S.oro }}>Objetivo:</b> {apoyo[x.clave].objetivo}.
                          </>
                        ) : null}
                      </span>
                    </Entrenar>
                  ) : null;
                })()}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  AVISOS                                                             */
/* ------------------------------------------------------------------ */

/*
| LA ORDEN DE CADA AVISO (14/12/2026, 3.ª vuelta, juez de fútbol: «cada línea de
| "Lo que pasó" con la forma conclusión → orden, como Tendencia»). Por familia de
| aviso y de quién es (nuestro o suyo). Sólo en los partidos del Castilla; si la
| familia no tiene orden, la línea no sale (en los demás partidos, todas, sin orden).
*/
/*
| 27/12/2026 (los tres jueces): con el partido acabado ya no hay banquillo, así
| que cada familia trae también su orden para la semana (`fin`): lo que se
| entrena, no «cortarle el ritmo» ni «falta táctica».
*/
const ORDEN_AVISO: { re: RegExp; nos: string; riv: string; fin: { nos: string; riv: string } }[] = [
  /* 28/12/2026 (análisis): el apretón final (antes «manda» y «racha») lleva una sola orden en toda la sala. */
  { re: /^manda-/, nos: ORDEN_DOMINIO.nos, riv: ORDEN_DOMINIO.riv, fin: { nos: ORDEN_DOMINIO.finNos, riv: ORDEN_DOMINIO.finRiv } },
  { re: /^xg-/, nos: "mantener el volumen y afinar la última decisión", riv: "cerrar el carril por el que llega y salir antes a la presión", fin: { nos: "mantener el volumen de ocasiones", riv: "cerrar el carril por el que llegó y saltar antes a la presión" } },
  { re: /^eficaz-/, nos: "no fiarse: volver a generar ocasiones claras", riv: "quitarle los remates de calidad: cerrar el pase atrás", fin: { nos: "no fiarse del acierto: generar más ocasiones claras", riv: "defensa del pase atrás y del remate de calidad" } },
  { re: /^previa-/, nos: "seguir por esa vía: es lo que le hace daño", riv: "cortar esa vía: vigilancias y bloque más junto", fin: { nos: "repetir esa vía: es lo que hizo daño", riv: "vigilancias y bloque más junto ante esa vía" } },
  { re: /^ppda-baja-/, nos: "adelantar la primera línea y juntar el bloque", riv: "aprovechar que no aprieta: atraer en corto y salir jugando", fin: { nos: "presión tras pérdida: adelantar la primera línea con el bloque junto", riv: "salida en corto para atraer cuando no aprieten" } },
  { re: /^ppda-/, nos: "mantener la presión arriba con el bloque junto", riv: "saltar su presión: envío largo o por fuera", fin: { nos: "mantener esa presión alta con el bloque junto", riv: "salida ante presión alta: envío largo o por fuera" } },
  { re: /^portero-/, nos: "cortar antes los remates: nos llegan demasiado", riv: "seguir llegando con remates de más calidad (pase atrás, segundo palo)", fin: { nos: "defender antes del remate: nos llegaron demasiado", riv: "finalización: pase atrás y segundo palo" } },
  { re: /^carril-/, nos: "cargar el lado débil con el extremo contrario por dentro", riv: "ayuda del interior a nuestro lateral de ese lado", fin: { nos: "cargar el lado débil con el extremo contrario por dentro", riv: "ayudas del interior al lateral de ese lado" } },
];
/** La familia del aviso tiene orden (en los partidos del Castilla sólo salen esas líneas). */
const tieneOrden = (a: Alerta, p: Partido) => !!p.nuestro && !!a.lado && ORDEN_AVISO.some((x) => x.re.test(a.clave));
const ordenAviso = (a: Alerta, p: Partido, final = false) => {
  if (!p.nuestro || !a.lado) return null;
  const o = ORDEN_AVISO.find((x) => x.re.test(a.clave));
  if (!o) return null;
  const nuestro = a.lado === p.nuestro;
  return final ? (nuestro ? o.fin.nos : o.fin.riv) : nuestro ? o.nos : o.riv;
};
/**
 * UN SOLO AVISO DEL MARCADOR FRENTE A LAS OCASIONES (28/12/2026, juez de fútbol: con 3 goles y 1,82 de xG
 * salían seguidas «no fiarse del acierto: generar más ocasiones claras» y «afinar la última decisión»).
 * Si el mismo equipo tiene `eficaz-` y `xg-`, se funden en uno (la clave y la orden, las de `eficaz-`;
 * las dos cifras en el texto). La sala lo aplica a sus avisos, así que el Banquillo y el Descanso lo ven igual.
 */
export function fundeEficaz(lista: Alerta[]): Alerta[] {
  const fuera = new Set<string>();
  const out = lista.map((a) => {
    if (!/^eficaz-/.test(a.clave) || !a.lado) return a;
    const xg = lista.find((x) => x.clave === `xg-${a.lado}`);
    if (!xg) return a;
    fuera.add(xg.clave);
    return { ...a, titulo: `${xg.titulo}, y además marca más de lo que genera`, texto: `${xg.texto} · ${a.texto}`, fuerza: Math.max(a.fuerza, xg.fuerza) };
  });
  return out.filter((a) => !fuera.has(a.clave));
}

/** Muestra corta dicha en la propia línea, no sólo entre paréntesis. */
const marcaMuestra = (a: Alerta) => (/acierto puntual/.test(a.texto) ? "acierto puntual" : a.tendencia || /, tendencia\b/.test(a.texto) ? "tendencia" : "");

/**
 * De qué habla un aviso (28/12/2026, marketing): la misma regla que `temaDe` de
 * Banquillo.tsx, para que «Lo que pasó» no cuente dos veces el mismo tramo.
 */
function temaAviso(a: Alerta): string {
  const t = `${a.titulo}`.toLowerCase();
  if (/entran por|llega por|último tercio/.test(t)) return "carril";
  if (/presion|ppda/.test(t)) return "presion";
  if (/córner|corner/.test(t)) return "corner";
  if (/pérdidas? en salida|salida/.test(t)) return "salida";
  if (/remates? seguidos|manda|aprieta/.test(t)) return "dominio";
  return a.clave;
}

export function Alertas({ lista: entrada, p, final = false }: { lista: Alerta[]; p: Partido; final?: boolean }) {
  /* 14/12/2026 (3.ª vuelta, fútbol): en los partidos del Castilla, sólo las líneas que llevan su orden. */
  /* 4.ª ronda (análisis): acabado, fuera «X gana y lo merece»: repite el titular, el xG y los remates de arriba. */
  const lista = (p.nuestro ? entrada.filter((a) => tieneOrden(a, p)) : entrada).filter((a) => !(final && a.clave.startsWith("xg-") && /gana y lo merece/.test(a.titulo)));
  /* Los de vigilar primero, luego por fuerza (el experto de comunicación: «lo importante se perdía»). */
  /* 28/12/2026: uno por tema (el más fuerte), y la tarjeta grande nunca para una tendencia (menos de 5 remates). */
  const vistos = new Set<string>();
  const orden = [...lista]
    .sort((a, b) => Number(b.tono === "aviso") - Number(a.tono === "aviso") || b.fuerza - a.fuerza)
    .filter((a) => {
      const tema = temaAviso(a);
      if (vistos.has(tema)) return false;
      vistos.add(tema);
      return true;
    });
  const firmes = orden.filter((a) => !marcaMuestra(a));
  const principal = firmes[0];
  const resto = orden.filter((a) => a !== principal);
  const colorTono = (a: Alerta) => (a.tono === "favor" ? S.favor : a.tono === "aviso" ? S.aviso : S.info);
  /* La ventana sólo cuando es un tramo («61′-71′», «desde el 82′»): «todo el partido» repetido en cada tarjeta era ruido. */
  const chip = (a: Alerta) => {
    const m = marcaMuestra(a);
    const ventana = a.ventana && a.ventana !== "todo el partido" ? a.ventana : "";
    return ventana || m ? (
      <span className="flex shrink-0 flex-wrap gap-1">
        {m && (
          <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: S.tenue, border: `1px solid ${S.borde}` }}>
            {m}
          </span>
        )}
        {ventana && (
          <span className="rounded-full px-2 py-0.5 font-mono text-[11px] tabular-nums" style={{ background: "rgba(255,255,255,0.05)", color: S.suave, border: `1px solid ${S.borde}` }}>
            {ventana}
          </span>
        )}
      </span>
    ) : null;
  };
  /* La orden, detrás de la conclusión y en su color (como Tendencia). */
  /* 27/12/2026 (fútbol y marketing): con muestra corta («tendencia», «acierto puntual») la línea sale sin orden, como En una mirada. */
  /* 28/12/2026 (análisis y marketing): acabado, «Lo que pasó» sólo cuenta hechos; las órdenes salen de «Qué tocamos esta semana». */
  const conOrden = (a: Alerta) => {
    if (final || marcaMuestra(a)) return null;
    const o = ordenAviso(a, p, final);
    return o ? <span style={{ color: colorTono(a) }}>{` → ${o}`}</span> : null;
  };
  return (
    /* 11/12/2026 (fútbol): «amenaza» se define la primera vez que sale, con el texto del bloque Jugadores. */
    <Panel id="sala-avisos" titulo={final ? "Lo que pasó" : "Lo que está pasando"} info={`${final ? (p.nuestro ? "Lo que se salió de lo normal en el partido, sólo los hechos: las órdenes, en «Qué tocamos esta semana». Verde, bueno para nosotros; naranja, malo." : "Lo que se salió de lo normal en el partido, frente a lo que suele hacer cada uno.") : p.nuestro ? "Verde, bueno para nosotros; naranja, a vigilar. Se recalcula a cada minuto." : "Lo que se sale de lo normal en el partido. Se recalcula a cada minuto."}${lista.some((a) => /amenaza/i.test(`${a.titulo} ${a.texto}`)) ? " Amenaza = goles esperados de sus remates + valor de sus demás acciones (xPV, de Opta)." : ""}`}>
      {!orden.length && (
        <p className="py-6 text-center text-[14px]" style={{ color: S.tenue }}>
          Nada fuera de lo normal todavía.
        </p>
      )}
      {principal && (
        <div className="sala-entra rounded-xl p-4" style={{ background: `linear-gradient(90deg, ${colorTono(principal)}26, rgba(255,255,255,0.02))`, borderLeft: `4px solid ${colorTono(principal)}`, border: `1px solid ${colorTono(principal)}55` }}>
          <div className="flex items-start gap-3">
            {principal.tono === "aviso" ? <AlertTriangle size={28} style={{ color: colorTono(principal) }} className="shrink-0" aria-hidden /> : principal.fuerza > 2.5 ? <Flame size={28} style={{ color: colorTono(principal) }} className="shrink-0" aria-hidden /> : <Zap size={28} style={{ color: colorTono(principal) }} className="shrink-0" aria-hidden />}
            <div className="min-w-0">
              <p className="fuente-club text-[clamp(18px,1.8vw,22px)] leading-tight" style={{ color: S.texto }}>
                {principal.titulo}
                {conOrden(principal)}
              </p>
              <p className="mt-1 text-[14px] leading-snug" style={{ color: S.suave }}>
                {principal.texto}
              </p>
              {chip(principal) && <div className="mt-2">{chip(principal)}</div>}
            </div>
          </div>
        </div>
      )}
      {resto.length > 0 && (
        <ul className={`${principal ? "mt-2 " : ""}grid gap-1.5`}>
          {resto.slice(0, principal ? 4 : 5).map((a) => (
            <li key={a.clave} className="flex min-w-0 items-start gap-2.5 rounded-lg px-3 py-2 sala-entra" style={{ background: "rgba(255,255,255,0.025)", borderLeft: `3px solid ${colorTono(a)}` }}>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold leading-snug" style={{ color: S.texto }}>
                  {a.titulo}
                  {conOrden(a)}
                </p>
                <p className="text-[13px] leading-snug" style={{ color: S.tenue }}>
                  {a.texto}
                </p>
              </div>
              {chip(a)}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  LA LECTURA DEL TRAMO (DESCANSO, FINAL O LA PARTE ELEGIDA)          */
/* ------------------------------------------------------------------ */

/* 28/11/2026 (fútbol y marketing): «Qué tocar» sale de aquí y sube bajo el marcador (QueTocamos); aquí queda lo que dejó el tramo, con su título. */
export function Lectura({ p, v, titulo, omitir }: { p: Partido; v: Ventana; titulo: string; omitir: Set<string> }) {
  const frases = useMemo(() => lecturaTramo(p, v.desde, v.hasta, v.parte, omitir), [p, v.desde, v.hasta, v.parte, omitir]);
  if (!frases.length) return null;
  return (
    <Panel titulo={titulo} detalle={`Lo que dejó ${v.nombre}: quién mandó, la cifra que más se salió de su media y por dónde llegó ${p.nuestro ? "el rival" : "el visitante"}.`}>
      <ol className="grid gap-2">
        {frases.map((f, i) => (
          <li key={i} className="flex gap-3 text-[14px] leading-snug" style={{ color: S.texto }}>
            <span className="fuente-club mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[13px]" style={{ background: "rgba(233,196,106,0.16)", color: S.oro, border: "1px solid rgba(233,196,106,0.5)" }}>
              {i + 1}
            </span>
            <span>{f}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  PULSO Y CARRERA DE xG                                              */
/* ------------------------------------------------------------------ */

export function Pulso({ p, t, hitos }: { p: Partido; t: number; hitos: Hito[] }) {
  const W = 1000, H = 230, mitad = H / 2;
  const tramos = useMemo(() => pulso(p, t, 3), [p, t]);
  const xg = useMemo(() => curvaXg(p, t), [p, t]);
  const fin = Math.max(DURACION, t);
  const X = (m: number) => 40 + (m / fin) * (W - 70);
  const max = Math.max(0.15, ...tramos.map((x) => Math.max(x.L, x.V)));
  const alto = (v: number) => (v / max) * (mitad - 16);
  const area = (k: Lado) => {
    const sgn = k === "L" ? -1 : 1;
    const pts = tramos.map((x) => `${X(x.desde + 1.5)},${mitad + sgn * alto(x[k])}`);
    return `M${X(0)},${mitad} L${pts.join(" L")} L${X(Math.min(t, tramos.at(-1)!.desde + 3))},${mitad} Z`;
  };
  const XH = 160;
  const maxXg = Math.max(1, ...xg.map((q) => Math.max(q.L, q.V)));
  const YX = (v: number) => XH - 14 - (v / maxXg) * (XH - 30);
  const linea = (k: Lado) => xg.map((q, i) => `${i ? "L" : "M"}${X(q.min)},${YX(q[k])}`).join(" ");
  const goles = hitos.filter((h) => h.tipo === "gol");

  return (
    <Panel titulo="Pulso del partido" detalle="Arriba, la amenaza de cada equipo por tramos de 3′ (xG de los remates y valor de las demás acciones, xPV, de Opta). Abajo, la carrera de goles esperados.">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Pulso del partido">
        <defs>
          {(["L", "V"] as Lado[]).map((k) => (
            <linearGradient key={k} id={`sala-pulso-${k}`} x1="0" x2="0" y1={k === "L" ? "0" : "1"} y2={k === "L" ? "1" : "0"}>
              <stop offset="0" stopColor={colorDe(p, k)} stopOpacity="0.95" />
              <stop offset="1" stopColor={colorDe(p, k)} stopOpacity="0.05" />
            </linearGradient>
          ))}
          <filter id="sala-brillo" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {[15, 30, 45, 60, 75, 90].map((m) => (
          <g key={m}>
            <line x1={X(enJuego(p, m))} x2={X(enJuego(p, m))} y1={8} y2={H - 16} stroke={m === 45 ? "rgba(170,200,255,0.4)" : S.linea} strokeDasharray={m === 45 ? "4 4" : undefined} />
            <text x={X(enJuego(p, m))} y={H - 2} textAnchor="middle" fontSize="13" fill={S.tenue}>
              {m}′
            </text>
          </g>
        ))}
        <text x={12} y={mitad} fontSize="12" fill={S.tenue} transform={`rotate(-90 12 ${mitad})`} textAnchor="middle">
          AMENAZA
        </text>
        <path d={area("L")} fill={`url(#sala-pulso-L)`} filter="url(#sala-brillo)" style={{ transition: "d .5s ease" }} />
        <path d={area("V")} fill={`url(#sala-pulso-V)`} filter="url(#sala-brillo)" style={{ transition: "d .5s ease" }} />
        <line x1={X(0)} x2={X(fin)} y1={mitad} y2={mitad} stroke="rgba(200,220,255,0.35)" />
        {goles.map((g, i) => {
          /* Escalón: si el gol anterior del mismo equipo está a menos de 16′, este baja (o sube) una línea. */
          const previos = goles.slice(0, i).filter((o) => o.lado === g.lado && g.min - o.min < 16).length;
          const dy = (previos % 2) * 24;
          return (
          <g key={i}>
            <circle cx={X(g.min)} cy={mitad} r="8" fill={colorDe(p, g.lado)} stroke="#fff" strokeWidth="2" className="sala-pop" />
            <text x={X(g.min)} y={g.lado === "L" ? 20 + dy : H - 22 - dy} textAnchor="middle" fontSize="14" fontWeight="700" fill={S.texto} paintOrder="stroke" stroke="#030812" strokeWidth="4">
              ⚽ {reloj(g.reloj, g.parte)} {g.jugador}
            </text>
          </g>
          );
        })}
        <line x1={X(t)} x2={X(t)} y1={4} y2={H - 16} stroke="#fff" strokeOpacity="0.8" strokeWidth="1.5" filter="url(#sala-brillo)" />
        <text x={44} y={24} fontSize="14" fontWeight="700" fill={p.local.color} dominantBaseline="middle">
          ▲
        </text>
        <NombreEquipoSvg p={p} l="L" x={62} y={24} lado={18} />
        <text x={44} y={H - 26} fontSize="14" fontWeight="700" fill={p.visitante.color} dominantBaseline="middle">
          ▼
        </text>
        <NombreEquipoSvg p={p} l="V" x={62} y={H - 26} lado={18} />
      </svg>
      <svg viewBox={`0 0 ${W} ${XH}`} className="mt-2 block h-auto w-full" role="img" aria-label="Carrera de goles esperados">
        {[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4].filter((v) => v <= maxXg).map((v) => (
          <g key={v}>
            <line x1={40} x2={W - 30} y1={YX(v)} y2={YX(v)} stroke={S.linea} />
            <text x={34} y={YX(v) + 4} fontSize="12" textAnchor="end" fill={S.tenue}>
              {fmt(v, 1)}
            </text>
          </g>
        ))}
        {(["L", "V"] as Lado[]).map((k) => (
          <path key={k} d={linea(k)} fill="none" stroke={colorDe(p, k)} strokeWidth="3" strokeLinejoin="round" filter="url(#sala-brillo)" />
        ))}
        {(["L", "V"] as Lado[]).map((k) => {
          const u = xg.at(-1)!;
          return (
            <text key={k} x={Math.min(X(u.min) + 6, W - 60)} y={YX(u[k]) + (k === "L" ? -6 : 16)} fontSize="15" fontWeight="800" fill={colorDe(p, k)} paintOrder="stroke" stroke="#030812" strokeWidth="4">
              {fmt(u[k], 2)}
            </text>
          );
        })}
        <text x={44} y={16} fontSize="13" fill={S.tenue}>
          xG acumulado
        </text>
      </svg>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  POR TRAMOS DE 15′                                                  */
/* ------------------------------------------------------------------ */

export function Tramos({ p, t }: { p: Partido; t: number }) {
  const lista = useMemo(() => tramos15(p, t), [p, t]);
  const maxXg = Math.max(0.3, ...lista.map((x) => Math.max(x.L.xg, x.V.xg)));
  return (
    <Panel titulo="El partido por tramos" detalle="Cada 15′ (el descuento va con su tramo): xG y remates de cada uno, y el dominio territorial: de los pases en el último tercio, qué parte es de cada uno (con cuántos pases hubo).">
      <div className="grid gap-1.5">
        <div className="grid grid-cols-[3.6rem_minmax(0,1fr)_minmax(0,1fr)_minmax(5.5rem,0.7fr)] items-center gap-2 text-[11px] uppercase tracking-[0.12em]" style={{ color: S.tenue }}>
          <span>Tramo</span>
          <span className="flex min-w-0 justify-end normal-case tracking-normal">
            <NombreEquipo p={p} l="L" lado={16} color={p.local.color} textoClassName="font-semibold" />
          </span>
          <span className="flex min-w-0 normal-case tracking-normal">
            <NombreEquipo p={p} l="V" lado={16} color={p.visitante.color} textoClassName="font-semibold" />
          </span>
          <span className="text-center">Dominio</span>
        </div>
        {lista.map((x) => (
          <div key={x.etiqueta} className="grid grid-cols-[3.6rem_minmax(0,1fr)_minmax(0,1fr)_minmax(5.5rem,0.7fr)] items-center gap-2">
            <span className="font-mono text-[13px] tabular-nums" style={{ color: S.suave }}>
              {x.etiqueta}
            </span>
            {(["L", "V"] as Lado[]).map((l) => {
              const v = x[l];
              return (
                <div key={l} className={`flex min-w-0 items-center gap-2 ${l === "L" ? "flex-row-reverse" : ""}`}>
                  <div className="relative h-3 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.05)" }}>
                    <div className={`absolute inset-y-0 rounded-full ${l === "L" ? "right-0" : "left-0"}`} style={{ width: `${(v.xg / maxXg) * 100}%`, background: colorDe(p, l), boxShadow: `0 0 10px ${colorDe(p, l)}88` }} />
                  </div>
                  <span className="shrink-0 font-mono text-[12px] tabular-nums" style={{ color: S.texto }}>
                    {fmt(v.xg, 2)} <span style={{ color: S.tenue }}>· {v.tiros}</span>
                    {v.goles > 0 && <span> ⚽{v.goles > 1 ? v.goles : ""}</span>}
                  </span>
                </div>
              );
            })}
            {/* 28/11/2026 (análisis): el dominio con su cifra y su base de pases, no sólo la barra. */}
            <div className="min-w-0" title={x.dominio ? `${cortoDe(p, "L")} ${Math.round(x.dominio.L * 100)} % · ${cortoDe(p, "V")} ${Math.round(x.dominio.V * 100)} %${x.dominio.pases ? ` de ${x.dominio.pases} pases en el último tercio` : ""}` : undefined}>
              {x.dominio && (
                <div className="mb-0.5 flex justify-between gap-1 font-mono text-[11px] leading-none tabular-nums">
                  <span style={{ color: p.local.color }}>{Math.round(x.dominio.L * 100)}</span>
                  {x.dominio.pases ? <span style={{ color: S.tenue }}>{x.dominio.pases} p.</span> : null}
                  <span style={{ color: p.visitante.color }}>{Math.round(x.dominio.V * 100)}</span>
                </div>
              )}
              <div className="flex h-2.5 overflow-hidden rounded-full">
                {x.dominio ? (
                  <>
                    <div style={{ width: `${x.dominio.L * 100}%`, background: `${p.local.color}cc` }} />
                    <div style={{ width: `${x.dominio.V * 100}%`, background: `${p.visitante.color}cc` }} />
                  </>
                ) : (
                  <div className="w-full" style={{ background: "rgba(255,255,255,0.05)" }} />
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px]" style={{ color: S.tenue }}>
        Cifra = xG · remates. Dominio: % de los pases en el último tercio de {cortoDe(p, "L")} (izquierda) y {cortoDe(p, "V")} (derecha); en medio, cuántos pases hubo («p.»).
      </p>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  PROBABILIDAD EN VIVO (CURVA)                                       */
/* ------------------------------------------------------------------ */

export function Probabilidad({ p, t, hitos }: { p: Partido; t: number; hitos: Hito[] }) {
  const serie = useMemo(() => curvaProbabilidad(p, t, 1), [p, t]);
  const W = 600, H = 240;
  const fin = Math.max(DURACION, t);
  const X = (m: number) => 38 + (m / fin) * (W - 48);
  const Y = (v: number) => 12 + (1 - v) * (H - 40);
  const banda = (de: (q: (typeof serie)[number]) => number, a: (q: (typeof serie)[number]) => number) =>
    `M${serie.map((q) => `${X(q.min)},${Y(a(q))}`).join(" L")} L${[...serie].reverse().map((q) => `${X(q.min)},${Y(de(q))}`).join(" L")} Z`;
  const u = serie.at(-1)!;
  const goles = hitos.filter((h) => h.tipo === "gol");
  return (
    <Panel titulo="Probabilidad minuto a minuto" detalle="Cada franja es la probabilidad de un resultado en cada minuto, con el marcador y el ritmo de xG de cada uno (su media mezclada con lo de hoy). Al final, el resultado ya es seguro.">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Probabilidad de victoria minuto a minuto">
        <path d={banda(() => 0, (q) => q.L)} fill={p.local.color} fillOpacity="0.55" />
        <path d={banda((q) => q.L, (q) => q.L + q.X)} fill="rgba(170,190,225,0.22)" />
        <path d={banda((q) => q.L + q.X, () => 1)} fill={p.visitante.color} fillOpacity="0.55" />
        {[0, 0.5, 1].map((v) => (
          <text key={v} x={32} y={Y(v) + 4} fontSize="12" textAnchor="end" fill={S.tenue}>
            {Math.round(v * 100)} %
          </text>
        ))}
        {[45, 90].map((m) => (
          <line key={m} x1={X(enJuego(p, m))} x2={X(enJuego(p, m))} y1={8} y2={H - 26} stroke="rgba(255,255,255,0.25)" strokeDasharray="3 4" />
        ))}
        {goles.map((g, i) => (
          <g key={i}>
            <line x1={X(g.min)} x2={X(g.min)} y1={10} y2={H - 26} stroke="#fff" strokeOpacity="0.55" />
            <text x={X(g.min)} y={H - 14} fontSize="12" textAnchor="middle" fill={S.texto}>
              ⚽ {reloj(g.reloj, g.parte)}
            </text>
          </g>
        ))}
        <line x1={X(t)} x2={X(t)} y1={6} y2={H - 26} stroke="#fff" strokeWidth="2" />
        {/* 28/11/2026 (marketing): cada franja rotulada con su equipo, en el tramo donde más ancha es. */}
        {(
          [
            ["L", (q: (typeof serie)[number]) => [0, q.L] as const],
            ["X", (q: (typeof serie)[number]) => [q.L, q.L + q.X] as const],
            ["V", (q: (typeof serie)[number]) => [q.L + q.X, 1] as const],
          ] as const
        ).map(([k, tramo]) => {
          const mejor = serie.reduce((a, q) => (tramo(q)[1] - tramo(q)[0] > tramo(a)[1] - tramo(a)[0] ? q : a), serie[0]);
          const [de, a] = tramo(mejor);
          if (a - de < 0.12) return null;
          const xm = Math.min(Math.max(X(mejor.min), 80), W - 70);
          /* 30/11/2026: cada franja con su escudo y/o nombre; el contorno oscuro (heredado del grupo) la deja leer sobre el color. */
          return k === "X" ? (
            <text key={k} x={xm} y={Y((de + a) / 2) + 5} textAnchor="middle" fontSize="14" fontWeight="800" fill="#fff" paintOrder="stroke" stroke="#030812" strokeWidth="4">
              Empate
            </text>
          ) : (
            <g key={k} stroke="#030812" strokeWidth={4} paintOrder="stroke">
              <NombreEquipoSvg p={p} l={k} x={xm} y={Y((de + a) / 2)} anchor="middle" lado={18} color="#fff" fontWeight={800} />
            </g>
          );
        })}
        <text x={X(0)} y={H - 2} fontSize="12" fill={S.tenue}>
          0′
        </text>
        <text x={X(enJuego(p, 45))} y={H - 2} fontSize="12" textAnchor="middle" fill={S.tenue}>
          45′
        </text>
        <text x={X(enJuego(p, 90))} y={H - 2} fontSize="12" textAnchor="middle" fill={S.tenue}>
          90′
        </text>
      </svg>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        {(["L", "X", "V"] as const).map((q) => (
          <div key={q} className="rounded-xl py-2" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}` }}>
            <div className="font-mono text-[22px] font-bold tabular-nums" style={{ color: q === "X" ? S.texto : colorDe(p, q) }}>
              {porcentaje(u[q])}
            </div>
            <div className="flex min-w-0 justify-center truncate px-1 text-[12px] uppercase tracking-[0.12em]" style={{ color: S.suave }}>
              {q === "X" ? "Empate" : <NombreEquipo p={p} l={q} lado={14} />}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  EL CAMPO                                                           */
/* ------------------------------------------------------------------ */

export type Capa = "remates" | "pordonde" | "calor" | "redL" | "redV";

/** Coordenadas del campo (105 × 68 → 1050 × 680), el local ataca a la derecha. */
const cx = (l: Lado, x: number) => (l === "L" ? x : 100 - x) * 10.5;
const cy = (l: Lado, y: number) => (l === "L" ? 100 - y : y) * 6.8;

/** «#1E6BFF» o «rgb(30,107,255)» → [r, g, b]. */
function rgbDe(c: string): [number, number, number] {
  const h = c.trim().match(/^#([0-9a-f]{6})$/i);
  if (h) return [0, 2, 4].map((i) => parseInt(h[1].slice(i, i + 2), 16)) as [number, number, number];
  const r = c.match(/(\d+)\D+(\d+)\D+(\d+)/);
  return r ? [Number(r[1]), Number(r[2]), Number(r[3])] : [255, 255, 255];
}

/** Los toques de un equipo en la ventana, en la malla del calor, ya colocados en el dibujo (el local ataca a la derecha). */
function calorDe(p: Partido, l: Lado, v: Ventana) {
  const ev = p.eventos.filter((e) => e.lado === l && e.min >= v.desde && e.min <= v.hasta && (!v.parte || e.parte === v.parte));
  const d = densidad(ev);
  /* La malla va en el sentido de quien ataca; el dibujo, fila 0 arriba y el local hacia la derecha. */
  const malla = new Array(MX * MY).fill(0);
  for (let fila = 0; fila < MY; fila++)
    for (let col = 0; col < MX; col++) {
      const j = l === "L" ? MY - 1 - fila : fila;
      const i = l === "L" ? col : MX - 1 - col;
      malla[fila * MX + col] = d.malla[j * MX + i] * d.toques;
    }
  return { malla, toques: d.toques };
}

/**
 * La imagen del calor (un punto de la malla = un píxel; el navegador la estira
 * suave, como en la huella táctica). Con un equipo, su color sube hacia el
 * blanco donde más toca; con los dos, el color del que más toca en cada zona.
 */
function imagenCalor(p: Partido, capas: { L: number[]; V: number[] } | null, solo: number[] | null, colorSolo: string): string {
  if (typeof document === "undefined") return "";
  const lienzo = document.createElement("canvas");
  lienzo.width = MX;
  lienzo.height = MY;
  const c = lienzo.getContext("2d");
  if (!c) return "";
  const img = c.createImageData(MX, MY);
  if (solo) {
    const tope = Math.max(1e-9, ...solo);
    const [r, g, b] = rgbDe(colorSolo);
    solo.forEach((v, k) => {
      /* Por debajo del 12 % del máximo, nada; luego sube (más contraste que la raíz: con ella todo el campo salía igual de lleno). */
      const f = Math.max(0, (v / tope - 0.12) / 0.88) ** 0.75;
      const blanco = Math.max(0, (f - 0.6) / 0.4) * 0.65;
      img.data[k * 4] = Math.round(r + (255 - r) * blanco);
      img.data[k * 4 + 1] = Math.round(g + (255 - g) * blanco);
      img.data[k * 4 + 2] = Math.round(b + (255 - b) * blanco);
      img.data[k * 4 + 3] = Math.round(Math.min(1, f * 1.15) * 0.88 * 255);
    });
  } else if (capas) {
    const dif = capas.L.map((v, k) => v - capas.V[k]);
    const tope = Math.max(1e-9, ...dif.map(Math.abs));
    const L = rgbDe(p.local.color);
    const V = rgbDe(p.visitante.color);
    dif.forEach((v, k) => {
      const [r, g, b] = v >= 0 ? L : V;
      img.data[k * 4] = r;
      img.data[k * 4 + 1] = g;
      img.data[k * 4 + 2] = b;
      /* Lo parejo (menos del 10 % de la mayor diferencia) sin color; luego sube: se ve dónde manda cada uno, no un campo entero pintado. */
      const fz = Math.max(0, (Math.abs(v) / tope - 0.1) / 0.9) ** 0.7;
      img.data[k * 4 + 3] = Math.round(Math.min(1, fz * 1.2) * 0.85 * 255);
    });
  }
  c.putImageData(img, 0, 0);
  return lienzo.toDataURL("image/png");
}

export function Lineas() {
  const c = "rgba(160, 220, 255, 0.62)";
  return (
    <g fill="none" stroke={c} strokeWidth="2.2">
      <rect x="2" y="2" width="1046" height="676" rx="2" />
      <line x1="525" y1="2" x2="525" y2="678" />
      <circle cx="525" cy="340" r="91.5" />
      <circle cx="525" cy="340" r="3" fill={c} />
      {[0, 1].map((k) => {
        const s = k ? -1 : 1;
        const x0 = k ? 1048 : 2;
        return (
          <g key={k}>
            <rect x={k ? 1048 - 165 : 2} y={340 - 201.5} width="165" height="403" />
            <rect x={k ? 1048 - 55 : 2} y={340 - 91.5} width="55" height="183" />
            <circle cx={x0 + s * 110} cy="340" r="3" fill={c} />
            <path d={`M ${x0 + s * 165} ${340 - 73} A 91.5 91.5 0 0 ${k ? 0 : 1} ${x0 + s * 165} ${340 + 73}`} />
            <rect x={k ? 1048 : -18} y={340 - 36.6} width="20" height="73.2" stroke="rgba(255,255,255,0.6)" />
          </g>
        );
      })}
    </g>
  );
}

export function Campo({ p, t, v, capa, setCapa }: { p: Partido; t: number; v: Ventana; capa: Capa; setCapa: (c: Capa) => void }) {
  const [quien, setQuien] = useState<"ambos" | Lado>("ambos");
  /* Por su clave (equipo, minuto y quién): antes era la posición en la lista y, al cambiar de equipo o de tramo, la ficha saltaba a otro remate. */
  const [elegido, setElegido] = useState<string | null>(null);
  const { tiros } = useMemo(() => cifrasEntre(p, v.desde, v.hasta, v.parte), [p, v.desde, v.hasta, v.parte]);
  const lados: Lado[] = quien === "ambos" ? ["L", "V"] : [quien];
  const vistos = tiros.filter((s) => lados.includes(s.lado));
  const ultimo = vistos.at(-1);
  const claveTiro = (s: Tiro) => `${s.lado}${s.parte}${s.min.toFixed(3)}${s.jugador}`;
  const tiroElegido = elegido != null ? (vistos.find((s) => claveTiro(s) === elegido) ?? null) : null;
  const calor = useMemo(() => {
    if (capa !== "calor") return null;
    const L = calorDe(p, "L", v);
    const V = calorDe(p, "V", v);
    const href = quien === "ambos" ? imagenCalor(p, { L: L.malla, V: V.malla }, null, "") : imagenCalor(p, null, (quien === "L" ? L : V).malla, colorDe(p, quien));
    /* La zona (de 6 × 3) donde más domina cada uno, para la frase de debajo. */
    const zonas = (["L", "V"] as Lado[]).map((l) => {
      const yo = l === "L" ? L.malla : V.malla, el = l === "L" ? V.malla : L.malla;
      let mejor = { col: 0, fila: 0, v: -Infinity };
      for (let fila = 0; fila < 3; fila++)
        for (let col = 0; col < 6; col++) {
          let d = 0;
          for (let j = Math.floor((fila * MY) / 3); j < Math.floor(((fila + 1) * MY) / 3); j++)
            for (let i = Math.floor((col * MX) / 6); i < Math.floor(((col + 1) * MX) / 6); i++) d += yo[j * MX + i] - el[j * MX + i];
          if (d > mejor.v) mejor = { col, fila, v: d };
        }
      return { l, ...mejor };
    });
    return { href, toques: { L: L.toques, V: V.toques }, zonas };
  }, [p, v, capa, quien]);
  const redes = useMemo(() => (capa === "redL" || capa === "redV" ? red(p, capa === "redL" ? "L" : "V", t) : null), [p, t, capa]);
  const vias = useMemo(() => (capa === "pordonde" ? { L: carriles(p, "L", v.desde, v.hasta, v.parte), V: carriles(p, "V", v.desde, v.hasta, v.parte) } : null), [p, v.desde, v.hasta, v.parte, capa]);

  const opciones: { k: Capa; t: ReactNode }[] = [
    { k: "remates", t: "Remates" },
    { k: "pordonde", t: "Por dónde llega" },
    { k: "calor", t: "Mapa de calor" },
    { k: "redL", t: <span className="inline-flex items-center gap-1">Red · <NombreEquipo p={p} l="L" lado={14} /></span> },
    { k: "redV", t: <span className="inline-flex items-center gap-1">Red · <NombreEquipo p={p} l="V" lado={14} /></span> },
  ];

  const detalle =
    capa === "remates"
      ? "Toca un remate para ver quién, cuándo y de dónde."
      : capa === "pordonde"
        ? "Entradas al último tercio con pase bueno, por carril (derecha, centro, izquierda de quien ataca). La flecha más gruesa es por donde más llega."
        : capa === "calor"
          ? quien === "ambos"
            ? "Mapa de calor de los toques: en cada zona, el color del que más toca ahí, más intenso cuanto más diferencia. Elige un equipo para ver sólo el suyo."
            : "Mapa de calor de los toques de un equipo (suavizado unos 6 m): más intenso y más claro donde más toca."
          : "Posición media de los titulares (todo el partido) y los pases entre ellos (3 o más).";

  return (
    /* Sin id: el ancla «sala-campo» la lleva su envoltorio en la sala (antes, dos elementos con el mismo id). */
    <Panel
      titulo={`El campo · ${v.nombre}`}
      detalle={detalle}
      derecha={
        <div className="flex max-w-full flex-wrap gap-1">
          {opciones.map((o) => (
            <Pastilla key={o.k} activa={capa === o.k} onClick={() => setCapa(o.k)}>
              {o.t}
            </Pastilla>
          ))}
        </div>
      }
    >
      {(capa === "remates" || capa === "pordonde" || capa === "calor") && (
        <div className="mb-2 flex gap-1 overflow-x-auto" role="group" aria-label="De quién">
          <Pastilla activa={quien === "ambos"} onClick={() => { setQuien("ambos"); }}>
            Los dos
          </Pastilla>
          {(["L", "V"] as Lado[]).map((l) => (
            <Pastilla key={l} activa={quien === l} onClick={() => { setQuien(l); if (tiroElegido && tiroElegido.lado !== l) setElegido(null); }}>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden style={{ color: colorDe(p, l) }}>●</span><NombreEquipo p={p} l={l} lado={14} /></span>
            </Pastilla>
          ))}
        </div>
      )}
      {capa === "remates" && (
        <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] [&>span]:whitespace-nowrap" style={{ color: S.suave }} aria-label="Leyenda">
          <span>⬤ tamaño = xG</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ background: S.info }} /> a puerta</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ border: `2px solid ${S.info}` }} /> fuera</span>
          <span>✕ bloqueado</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full" style={{ border: `2px solid ${S.oro}` }} /> gol</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-[3px]" style={{ border: `2px solid ${S.suave}` }} /> balón parado</span>
        </p>
      )}
      <div className="mb-1 flex items-center justify-between gap-2 px-[2%] text-[12px] font-bold sm:text-[14px]">
        <span className="inline-flex min-w-0 items-center gap-1.5" style={{ color: p.visitante.color }}>← ataca <NombreEquipo p={p} l="V" lado={16} /></span>
        <span className="inline-flex min-w-0 items-center gap-1.5" style={{ color: p.local.color }}>ataca <NombreEquipo p={p} l="L" lado={16} /> →</span>
      </div>
      <div className="relative w-full">
        <svg viewBox="-24 -16 1098 712" className="block h-auto w-full" role="img" aria-label="Campo con los remates, por dónde llega, el territorio o la red de pases">
          <defs>
            <linearGradient id="sala-cesped" x1="0" x2="1">
              <stop offset="0" stopColor="#06231A" />
              <stop offset="0.5" stopColor="#0A2E22" />
              <stop offset="1" stopColor="#06231A" />
            </linearGradient>
            <filter id="sala-luz" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            {(["L", "V"] as Lado[]).map((l) => (
              <radialGradient key={l} id={`sala-halo-${l}`}>
                <stop offset="0" stopColor={colorDe(p, l)} stopOpacity="0.55" />
                <stop offset="1" stopColor={colorDe(p, l)} stopOpacity="0" />
              </radialGradient>
            ))}
            <marker id="sala-flecha" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" fill="context-stroke" />
            </marker>
          </defs>
          <rect x="0" y="0" width="1050" height="680" fill="url(#sala-cesped)" />
          {Array.from({ length: 10 }, (_, i) => (
            <rect key={i} x={i * 105} y="0" width="105" height="680" fill={i % 2 ? "rgba(255,255,255,0.02)" : "transparent"} />
          ))}

          {calor?.href && <image href={calor.href} x="0" y="0" width="1050" height="680" preserveAspectRatio="none" style={{ imageRendering: "auto", pointerEvents: "none" }} />}

          <Lineas />

          {vias &&
            lados.map((l) => {
              const ca = vias[l];
              const max = Math.max(1, ...ca.lista.map((x) => x.n));
              /* Tres flechas en el último tercio de quien ataca; y del carril: 0-33 derecha, 33-67 centro, 67-100 izquierda. */
              return ca.lista.map((x, i) => {
                const yC = [16.7, 50, 83.3][i];
                const grosor = 6 + 30 * (x.n / max);
                const pct = ca.total ? Math.round((x.n / ca.total) * 100) : 0;
                return (
                  <g key={`${l}${x.clave}`} opacity={x.n ? 1 : 0.35}>
                    <line x1={cx(l, 52)} y1={cy(l, yC)} x2={cx(l, 86)} y2={cy(l, yC)} stroke={colorDe(p, l)} strokeOpacity={0.35 + 0.6 * (x.n / max)} strokeWidth={grosor} strokeLinecap="round" markerEnd="url(#sala-flecha)" />
                    <text x={cx(l, 69)} y={cy(l, yC) + 8} textAnchor="middle" fontSize="26" fontWeight="800" fill="#fff" paintOrder="stroke" stroke="#04131c" strokeWidth="6">
                      {pct} %
                    </text>
                  </g>
                );
              });
            })}

          {capa === "remates" &&
            vistos.map((s, i) => {
              const r = 9 + Math.sqrt(Math.max(0.01, s.xG)) * 44;
              const esUltimo = s === ultimo;
              const X = cx(s.lado, s.x), Y = cy(s.lado, s.y);
              const color = colorDe(p, s.lado);
              const abp = esAbp(s.jugada);
              return (
                <g key={i} filter={s.gol ? "url(#sala-luz)" : undefined} onClick={() => setElegido(claveTiro(s) === elegido ? null : claveTiro(s))} style={{ cursor: "pointer" }}>
                  <circle cx={X} cy={Y} r={r * 1.9} fill={`url(#sala-halo-${s.lado})`} />
                  {esUltimo && <circle cx={X} cy={Y} r={r} fill="none" stroke={color} strokeWidth="3" className="sala-onda" />}
                  {s.gol && <circle cx={X} cy={Y} r={r + 9} fill="none" stroke={S.oro} strokeWidth="3" strokeOpacity="0.9" />}
                  {abp ? (
                    <rect x={X - r} y={Y - r} width={r * 2} height={r * 2} rx={r * 0.3} fill={color} fillOpacity={s.gol ? 0.95 : s.aPuerta ? 0.7 : 0.12} stroke={s.gol ? "#fff" : color} strokeWidth={s.gol ? 4 : 2.5} className="sala-pop" />
                  ) : (
                    <circle cx={X} cy={Y} r={r} fill={color} fillOpacity={s.gol ? 0.95 : s.aPuerta ? 0.7 : 0.12} stroke={s.gol ? "#fff" : color} strokeWidth={s.gol ? 4 : 2.5} className="sala-pop" />
                  )}
                  {s.bloqueado && (
                    <path d={`M${X - r * 0.55},${Y - r * 0.55} L${X + r * 0.55},${Y + r * 0.55} M${X + r * 0.55},${Y - r * 0.55} L${X - r * 0.55},${Y + r * 0.55}`} stroke="#fff" strokeOpacity="0.8" strokeWidth="3" />
                  )}
                  {s === tiroElegido && <circle cx={X} cy={Y} r={r + 5} fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="6 5" />}
                  <circle cx={X} cy={Y} r={Math.max(r, 22)} fill="transparent">
                    <title>{`${reloj(s.reloj, s.parte)} · ${p.jugadores.get(s.jugador)?.corto ?? ""} · xG ${fmt(s.xG, 2)}${s.gol ? " · GOL" : s.aPuerta ? " · a puerta" : ""}`}</title>
                  </circle>
                </g>
              );
            })}

          {redes &&
            (() => {
              const l: Lado = capa === "redL" ? "L" : "V";
              const pos = new Map(redes.nodos.map((n) => [n.id, n]));
              const maxN = Math.max(1, ...redes.enlaces.map((e) => e.n));
              const maxT = Math.max(1, ...redes.nodos.map((n) => n.toques));
              return (
                <g>
                  {redes.enlaces.map((e, i) => {
                    const a = pos.get(e.a)!, b = pos.get(e.b)!;
                    return <line key={i} x1={cx(l, a.x)} y1={cy(l, a.y)} x2={cx(l, b.x)} y2={cy(l, b.y)} stroke={colorDe(p, l)} strokeOpacity={0.25 + 0.6 * (e.n / maxN)} strokeWidth={1 + 9 * (e.n / maxN)} strokeLinecap="round" />;
                  })}
                  {redes.nodos.map((n) => (
                    <g key={n.id} filter="url(#sala-luz)">
                      <circle cx={cx(l, n.x)} cy={cy(l, n.y)} r={16 + 14 * (n.toques / maxT)} fill="#061424" stroke={colorDe(p, l)} strokeWidth="3.5" />
                      <text x={cx(l, n.x)} y={cy(l, n.y) + 7} textAnchor="middle" fontSize="19" fontWeight="800" fill="#fff">
                        {n.dorsal || "·"}
                      </text>
                      <text x={cx(l, n.x)} y={cy(l, n.y) + 50} textAnchor="middle" fontSize="18" fontWeight="600" fill="rgba(235,245,255,0.92)" paintOrder="stroke" stroke="#04131c" strokeWidth="5">
                        {n.corto}
                      </text>
                    </g>
                  ))}
                </g>
              );
            })()}

        </svg>
      </div>

      {capa === "remates" && (tiroElegido ?? ultimo) && (() => {
        const s = (tiroElegido ?? ultimo) as Tiro;
        return (
          <p className="mt-2 rounded-lg px-3 py-2 text-center text-[14px]" style={{ background: "rgba(255,255,255,0.04)", color: S.suave, border: `1px solid ${S.borde}` }}>
            {tiroElegido ? "Remate elegido" : "Último remate"}: <b style={{ color: colorDe(p, s.lado) }}>{p.jugadores.get(s.jugador)?.corto ?? "—"}</b> · <span className="font-mono tabular-nums">{reloj(s.reloj, s.parte)}</span> · xG {fmt(s.xG, 2)}
            {s.gol ? " · GOL" : s.bloqueado ? " · bloqueado" : s.aPuerta ? " · a puerta" : " · fuera"} · {enArea(s.x, s.y) ? "desde el área" : "desde fuera"}
            {esAbp(s.jugada) ? (s.jugada === "penalti" ? " · de penalti" : ` · tras ${s.jugada === "corner" ? "córner" : s.jugada === "falta" ? "falta" : "balón parado"}`) : ""}
          </p>
        );
      })()}
      {capa === "calor" && calor && (
        <div className="mt-2 grid gap-1.5 text-center text-[13px]" style={{ color: S.suave }}>
          {quien === "ambos" ? (
            <>
              <p>
                {calor.zonas
                  .filter((z) => z.v > 0)
                  .map((z) => {
                    /* La zona contada desde quien ataca: tercio propio/medio/rival y su banda derecha/centro/izquierda. */
                    const col = z.l === "L" ? z.col : 5 - z.col;
                    const fila = z.l === "L" ? z.fila : 2 - z.fila;
                    const altura = col <= 1 ? "su campo" : col <= 3 ? "el medio" : "el último tercio";
                    const banda = fila === 0 ? "por su izquierda" : fila === 1 ? "por el centro" : "por su derecha";
                    return `${cortoDe(p, z.l)} manda en ${altura} ${banda}`;
                  })
                  .join(" · ")}
              </p>
              <p className="inline-flex items-center justify-center gap-2 text-[12px]" aria-label="Escala de color">
                <span className="inline-flex items-center gap-1">más <NombreEquipo p={p} l="V" lado={14} /></span>
                <span className="h-2.5 w-28 rounded-full" style={{ background: `linear-gradient(90deg, ${p.visitante.color}, transparent 50%, ${p.local.color})` }} />
                <span className="inline-flex items-center gap-1">más <NombreEquipo p={p} l="L" lado={14} /></span>
              </p>
            </>
          ) : (
            <p className="inline-flex items-center justify-center gap-2 text-[12px]" aria-label="Escala de color">
              <span>{calor.toques[quien]} toques · poco</span>
              <span className="h-2.5 w-28 rounded-full" style={{ background: `linear-gradient(90deg, transparent, ${colorDe(p, quien)} 60%, #fff)` }} />
              <span>mucho</span>
            </p>
          )}
        </div>
      )}
      {capa === "pordonde" && vias && (
        <p className="mt-2 text-center text-[13px]" style={{ color: S.suave }}>
          {lados
            .map((l) => {
              const ca = vias[l];
              if (!ca.total) return `${cortoDe(p, l)}: sin entradas al último tercio`;
              const m = ca.lista.reduce((a, b) => (b.n > a.n ? b : a));
              return `${cortoDe(p, l)}: ${ca.total} pases que entran al último tercio, sobre todo por ${m.suyo} (${Math.round((m.n / ca.total) * 100)} %)`;
            })
            .join(" · ")}
        </p>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  CARA A CARA CONTRA LA PREVIA                                       */
/* ------------------------------------------------------------------ */

type FilaDuelo = { nombre: string; L: number | null; V: number | null; d: number; previa?: string; porMinuto?: boolean; menosEsMejor?: boolean; pct?: boolean; nota?: string };

export function Duelo({ p, v, k }: { p: Partido; v: Ventana; k: Calibracion }) {
  const c = useMemo(() => cifrasEntre(p, v.desde, v.hasta, v.parte), [p, v.desde, v.hasta, v.parte]);
  const minutos = minutosDeVentana(p, v.desde, v.hasta, v.parte);
  /*
   * TODO DE OPTA (27/11/2026, el analista: «debe salir todo de Opta porque será
   * en directo, y tengo que ver la media»). Con el partido hasta lo último leído,
   * la cifra oficial del partido; en un tramo, la suma de los tramos oficiales
   * de 5′ ya cerrados. Lo que Opta no da por tramos (a puerta, acierto, PPDA,
   * córners) sale del evento a evento con su misma regla (cotejado: cuadra);
   * lo que no se puede contar así (ocasiones, centros, duelos), sólo con el
   * partido entero. Todas las filas con su media de la competición.
   */
  const o = useMemo(() => oficialEntre(p, v.desde, v.hasta, v.parte), [p, v.desde, v.hasta, v.parte]);
  const of = (l: Lado, m: string) => (l === "L" ? o.L : o.V)[m] ?? null;
  const entero = (m: string) => (o.entero ? { L: of("L", m), V: of("V", m) } : { L: null, V: null });
  /* 28/11/2026 (jueces de estilo): por importancia, lo que acerca al gol primero
     (xG, remates, área, llegadas) y luego cómo se juega. */
  const filas: FilaDuelo[] = [
    { nombre: "Goles esperados (xG)", L: of("L", "ExpG"), V: of("V", "ExpG"), d: 2, previa: "ExpG", porMinuto: true },
    { nombre: "Remates", L: of("L", "ShtIncBl"), V: of("V", "ShtIncBl"), d: 0, previa: "ShtIncBl", porMinuto: true },
    { nombre: "Toques en el área rival", L: of("L", "TouchOpBox"), V: of("V", "TouchOpBox"), d: 0, previa: "TouchOpBox", porMinuto: true },
    { nombre: "Llegadas al último tercio", ...entero("SeqEndInA3"), d: 0, previa: "SeqEndInA3", porMinuto: true, nota: "posesiones que acaban en el último tercio" },
    { nombre: "A puerta", L: o.entero ? of("L", "SOG") : aPuertaDe(c.L, k.aPuerta?.L), V: o.entero ? of("V", "SOG") : aPuertaDe(c.V, k.aPuerta?.V), d: 0, previa: "SOG", porMinuto: true },
    { nombre: "Ocasiones creadas", ...entero("Chance"), d: 0, previa: "Chance", porMinuto: true },
    { nombre: "Posesión", L: of("L", "Poss%"), V: of("V", "Poss%"), d: 0, pct: true, previa: "Poss%" },
    { nombre: "Acierto en el pase", L: o.entero ? of("L", "Pass%") : c.L.pases ? c.L.pasesOk / c.L.pases : null, V: o.entero ? of("V", "Pass%") : c.V.pases ? c.V.pasesOk / c.V.pases : null, d: 0, previa: "Pass%", pct: true },
    { nombre: "PPDA (presión)", L: o.entero ? of("L", "PPDA") : ppda(c.L, k.ppda.L), V: o.entero ? of("V", "PPDA") : ppda(c.V, k.ppda.V), d: 1, previa: "PPDA", menosEsMejor: true, nota: "pases del rival por cada acción defensiva propia: menos es presionar más" },
    { nombre: "Recuperaciones arriba", L: of("L", "PosWonA3rd"), V: of("V", "PosWonA3rd"), d: 0, previa: "PosWonA3rd", porMinuto: true, nota: "balones ganados en el último tercio" },
    { nombre: "Pérdidas", L: of("L", "PossLost"), V: of("V", "PossLost"), d: 0, previa: "PossLost", porMinuto: true, menosEsMejor: true },
    { nombre: "Centros", ...entero("Crosses"), d: 0, previa: "Crosses", porMinuto: true },
    { nombre: "Córners", L: o.entero ? of("L", "Corners") : c.L.corners, V: o.entero ? of("V", "Corners") : c.V.corners, d: 0, previa: "Corners", porMinuto: true },
    { nombre: "Duelos ganados", ...entero("Duel%"), d: 0, previa: "Duel%", pct: true },
  ].filter((x) => x.L != null || x.V != null);
  const media = (l: Lado, f: FilaDuelo) => {
    const e = l === "L" ? p.local : p.visitante;
    const m = f.previa ? e.previa?.medias[f.previa] : undefined;
    if (m == null) return null;
    return f.porMinuto ? (m * Math.min(minutos, 90)) / 90 : m;
  };
  const muestra = (x: number | null, f: FilaDuelo) => (x == null ? "—" : f.pct ? `${Math.round(x * 100)} %` : fmt(x, f.d));
  /*
   * La diferencia con su media, en verde si es mejor y en naranja si es peor.
   * 28/11/2026 (análisis): con cifras pequeñas (menos de 15 acciones o media
   * menor de 5: córners 1 frente a 4,8) un «−79 %» es ruido: se da la media
   * en absoluto y «tendencia», sin color. Y en el resto, la media al lado del
   * %, para que se vea de dónde sale (Castilla y Murcia dieron −49 % en centros
   * con medias distintas, 15,6 y 19,6: cotejado con opta:partidos, no es fallo).
   */
  const delta = (l: Lado, f: FilaDuelo) => {
    const x = f[l];
    const m = media(l, f);
    if (x == null || m == null || !m) return null;
    const mm = f.pct ? `${Math.round(m * 100)} %` : fmt(m, f.d === 0 && m >= 10 ? 0 : 1);
    const cuenta = f.d === 0 && !f.pct;
    if (cuenta && (Math.max(x, m) < 15 || m < 5)) return { corto: `media ${mm}`, texto: `su media ${mm} · tendencia`, color: S.tenue };
    const r = x / m - 1;
    if (Math.abs(r) < 0.15) return { corto: "≈ media", texto: `≈ su media (${mm})`, color: S.tenue };
    const mejor = f.menosEsMejor ? r < 0 : r > 0;
    /* Verde = bueno para nosotros; naranja = malo para nosotros (en el rival, al revés). Sin nosotros, neutro. */
    const color = !p.nuestro ? S.suave : (l === p.nuestro) === mejor ? S.favor : S.aviso;
    const n = Math.round(Math.abs(r) * 100);
    return { corto: `${r > 0 ? "+" : "−"}${n} %`, texto: `${r > 0 ? "+" : "−"}${n} % · su media ${mm}`, color };
  };
  const base = [p.local.previa?.pj, p.visitante.previa?.pj].filter(Boolean);
  return (
    <Panel
      id="sala-duelo"
      titulo={`Cara a cara · ${v.nombre}`}
      detalle={`${o.entero ? "Cifras oficiales de Opta del partido" : `Cifras oficiales de Opta por tramos de 5′${o.tramos ? "" : " (aún sin tramos)"}; ocasiones, centros y duelos, sólo con el partido hasta ahora`}. ${base.length ? `La raya blanca es lo que suele llevar cada uno en ese tiempo: su media de la competición sin este partido (${base.join(" y ")} partidos${base.some((n) => (n ?? 0) < 8) ? "; con menos de 8, tendencia" : ""}).` : ""}`}
    >
      {/* 28/11/2026 (jueces de estilo): la clave, una vez y fija arriba; el color se lee siempre desde nuestro lado,
          también en el rival (que pierda menos balones que su media es naranja: malo para nosotros). */}
      {/* Sin el Castilla (28/11/2026): la clave queda en la raya de la media; los colores, neutros. */}
      <p className="mb-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-lg px-3 py-1.5 text-[12px]" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid ${S.borde}`, color: S.suave }}>
        {p.nuestro && (
          <>
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: S.favor }} /> bueno para {cortoDe(p, p.nuestro)}</span>
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: S.aviso }} /> malo para {cortoDe(p, p.nuestro)}</span>
          </>
        )}
        <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-[3px] rounded" style={{ background: "#fff" }} /> su media</span>
        <span>«tendencia»: cifra pequeña, sin %</span>
      </p>
      {/* 30/11/2026 (comunicación): de quién es cada columna, con su escudo; antes sólo lo decía el color. */}
      <div className="mb-2 grid grid-cols-2 items-center gap-3 text-[13px] font-bold uppercase tracking-[0.12em]">
        <span className="flex min-w-0 justify-end"><NombreEquipo p={p} l="L" lado={18} color={p.local.color} /></span>
        <span className="flex min-w-0"><NombreEquipo p={p} l="V" lado={18} color={p.visitante.color} /></span>
      </div>
      <ul className="grid gap-3">
        {filas.map((f) => {
          const a = f.L ?? 0, b = f.V ?? 0;
          const maxEscala = f.pct ? 1 : Math.max(a, b, media("L", f) ?? 0, media("V", f) ?? 0, 0.0001) * 1.1;
          const ancho = (x: number | null) => (x == null ? 0 : Math.min(100, (x / maxEscala) * 100));
          const gana = f.L == null || f.V == null ? null : f.menosEsMejor ? (a < b ? "L" : b < a ? "V" : null) : a > b ? "L" : b > a ? "V" : null;
          const dL = delta("L", f), dV = delta("V", f);
          return (
            <li key={f.nombre} className="grid grid-cols-[3.6rem_minmax(0,1fr)_minmax(0,1fr)_3.6rem] items-center gap-x-2 gap-y-0.5">
              <span className="col-span-4 text-center text-[12px] font-semibold uppercase tracking-[0.12em]" style={{ color: S.suave }}>
                {f.nombre}
                {f.menosEsMejor && (
                  <span className="ml-1.5 rounded-full px-1.5 py-px align-middle text-[11px] font-semibold normal-case tracking-normal" style={{ border: `1px solid ${S.borde}`, color: S.tenue }}>
                    menos es mejor
                  </span>
                )}
              </span>
              <span className="text-right font-mono text-[16px] font-bold tabular-nums" style={{ color: gana === "L" ? p.local.color : S.texto }}>
                {muestra(f.L, f)}
              </span>
              <div className="relative h-3 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.05)" }}>
                <div className="absolute inset-y-0 right-0 rounded-full" style={{ width: `${ancho(f.L)}%`, background: `linear-gradient(270deg, ${p.local.color}, ${p.local.color}55)`, boxShadow: `0 0 12px ${p.local.color}88`, transition: "width .6s ease" }} />
                {media("L", f) != null && <div className="absolute inset-y-[-3px] w-[3px] rounded" style={{ right: `${ancho(media("L", f))}%`, background: "#fff", boxShadow: "0 0 6px #fff" }} title={`Su media: ${muestra(media("L", f), f)}`} />}
              </div>
              <div className="relative h-3 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.05)" }}>
                <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${ancho(f.V)}%`, background: `linear-gradient(90deg, ${p.visitante.color}, ${p.visitante.color}55)`, boxShadow: `0 0 12px ${p.visitante.color}88`, transition: "width .6s ease" }} />
                {media("V", f) != null && <div className="absolute inset-y-[-3px] w-[3px] rounded" style={{ left: `${ancho(media("V", f))}%`, background: "#fff", boxShadow: "0 0 6px #fff" }} title={`Su media: ${muestra(media("V", f), f)}`} />}
              </div>
              <span className="font-mono text-[16px] font-bold tabular-nums" style={{ color: gana === "V" ? p.visitante.color : S.texto }}>
                {muestra(f.V, f)}
              </span>
              {(dL || dV || f.nota) && (
                <>
                  <span />
                  <span className="text-right text-[12px] font-semibold leading-tight" style={{ color: dL?.color ?? S.tenue }}>
                    <span className="sm:hidden">{dL?.corto ?? ""}</span>
                    <span className="hidden sm:inline">{dL?.texto ?? ""}</span>
                  </span>
                  <span className="text-[12px] font-semibold leading-tight" style={{ color: dV?.color ?? S.tenue }}>
                    <span className="sm:hidden">{dV?.corto ?? ""}</span>
                    <span className="hidden sm:inline">{dV?.texto ?? ""}</span>
                  </span>
                  <span />
                  {f.nota && (
                    <span className="col-span-4 text-center text-[11.5px]" style={{ color: S.tenue }}>
                      {f.nota}
                    </span>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  BALÓN PARADO Y TRANSICIONES                                        */
/* ------------------------------------------------------------------ */

export function AbpTransiciones({ p, v, enlace, abpHref, abpTexto }: { p: Partido; v: Ventana; enlace?: EnlaceJugador; /** 14/12/2026 (3.ª vuelta): el ABP del rival con el equipo ya elegido, al pie de la lista. */ abpHref?: string; abpTexto?: string }) {
  const c = useMemo(() => cifrasEntre(p, v.desde, v.hasta, v.parte), [p, v.desde, v.hasta, v.parte]);
  const tr = useMemo(() => transiciones(p, v.desde, v.hasta, v.parte), [p, v.desde, v.hasta, v.parte]);
  const conJugada = p.eventos.some((e) => e.jugada);
  const abp = useMemo(() => ({ L: detalleAbp(p, "L", v.desde, v.hasta, v.parte), V: detalleAbp(p, "V", v.desde, v.hasta, v.parte) }), [p, v.desde, v.hasta, v.parte]);
  const fila = (l: Lado) => {
    const yo = l === "L" ? c.L : c.V;
    const perd = tr.perdidas.filter((x) => x.lado === l);
    const robos = tr.robos.filter((x) => x.lado === l);
    return { yo, perd, robos };
  };
  const celda = (valor: ReactNode, pie: string) => (
    <div className="rounded-xl px-2 py-2 text-center" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}` }}>
      <div className="font-mono text-[20px] font-bold tabular-nums leading-tight" style={{ color: S.texto }}>
        {valor}
      </div>
      <div className="text-[11.5px] leading-tight" style={{ color: S.suave }}>
        {pie}
      </div>
    </div>
  );
  return (
    <Panel
      id="sala-abp"
      titulo={`Balón parado y transiciones · ${v.nombre}`}
      detalle={`${conJugada ? "Remates de córner, falta o penalti según Opta." : "Remates de balón parado: del mismo equipo hasta 10 s después de su córner o de una falta en campo rival."} Transición: una pérdida que acaba en remate del rival (o un robo en remate propio) en 15 s o menos.`}
    >
      <div className="grid gap-4">
        {(["L", "V"] as Lado[]).map((l) => {
          const { yo, perd, robos } = fila(l);
          const pctAbp = yo.xg ? Math.round((yo.xgAbp / yo.xg) * 100) : 0;
          return (
            <div key={l}>
              <p className="mb-1.5 flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.14em]" style={{ color: colorDe(p, l) }}>
                <span className="h-2 w-2 rounded-full" style={{ background: colorDe(p, l) }} /> <NombreEquipo p={p} l={l} lado={18} />
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {celda(yo.corners, "córners a favor")}
                {celda(yo.tirosAbp, "remates de ABP")}
                {celda(<>{fmt(yo.xgAbp, 2)}</>, `xG de ABP (${pctAbp} % del suyo)`)}
                {celda(<span style={{ color: robos.length ? S.favor : S.texto }}>{robos.length}</span>, `robos que acaban en remate${robos.length ? ` · ${fmt(robos.reduce((s, x) => s + x.xG, 0), 2)} xG` : ""}`)}
                {celda(<span style={{ color: perd.length ? S.aviso : S.texto }}>{perd.length}</span>, `pérdidas que acaban en remate rival${perd.length ? ` · ${perd.filter((x) => x.x < 40).length} en salida` : ""}`)}
              </div>
              {(() => {
                /* Sólo lo que tiene dato (regla de los informes: lo que no hay no se nombra). */
                const a = abp[l];
                const tipos = c.tiros.filter((x) => x.lado === l && esAbp(x.jugada));
                const porTipo = (j: string) => tipos.filter((x) => x.jugada === j).length;
                const trozos = [
                  a.corners ? `${a.corners} ${a.corners === 1 ? "córner" : "córners"}: primer contacto propio en ${a.cornerContacto}${a.despejados ? `, ${a.despejados} ${a.despejados === 1 ? "despejado" : "despejados"} al primer toque` : ""}${a.cornerRemate1 ? `, ${a.cornerRemate1} remate en 1.ª jugada` : ""}${a.cornerRemate2 ? `, ${a.cornerRemate2} en 2.ª` : ""}` : "",
                  a.faltasLaterales ? `${a.faltasLaterales} ${a.faltasLaterales === 1 ? "falta lateral" : "faltas laterales"} al área` : "",
                  a.faltasDirectas ? `${a.faltasDirectas} ${a.faltasDirectas === 1 ? "falta directa" : "faltas directas"} a puerta` : "",
                  a.bandasLargas ? `${a.bandasLargas} ${a.bandasLargas === 1 ? "saque de banda largo" : "saques de banda largos"} al área` : "",
                  tipos.length ? `remates de ABP: ${[["corner", "tras córner"], ["falta", "tras falta"], ["penalti", "de penalti"], ["abp", "otras jugadas a balón parado"]].map(([j, t]) => (porTipo(j) ? `${porTipo(j)} ${t}` : "")).filter(Boolean).join(", ")}` : "",
                ].filter(Boolean);
                return trozos.length ? (
                  <p className="mt-1.5 text-[13px] leading-snug" style={{ color: S.suave }}>
                    {trozos.join(" · ")}
                  </p>
                ) : null;
              })()}
              {perd.length > 0 && (
                <p className="mt-1 text-[13px] leading-snug" style={{ color: S.suave }}>
                  <b style={{ color: S.texto }}>Pérdidas que costaron remate:</b>{" "}
                  {perd.map((x, i) => {
                    const j = p.jugadores.get(x.jugador);
                    return (
                      <span key={i}>
                        {i > 0 && " · "}
                        {reloj(x.reloj, x.parte)} <NombreJugador lado={l} nombre={j?.nombre ?? ""} texto={j?.corto ?? ""} enlace={j ? enlace : undefined} />
                        {x.x < 40 ? " (en salida)" : ""}
                        {x.gol ? " → gol" : ""}
                      </span>
                    );
                  })}
                </p>
              )}
            </div>
          );
        })}
        <AbpLista p={p} v={v} enlace={enlace} abpHref={abpHref} abpTexto={abpTexto} />
      </div>
    </Panel>
  );
}

/*
| BALÓN PARADO · TODAS LAS ACCIONES (14/12/2026, 3.ª vuelta, juez de fútbol): una
| fila por córner, falta lateral, falta directa, penalti y saque de banda largo,
| a favor y en contra, del evento a evento de Opta (`accionesAbp`, las mismas
| reglas que el resumen de arriba). La columna sin dato no sale; cada fila
| acaba en «▶ Opta» (el corte de B2 o ProVision, como las secuencias de Pases).
*/
function AbpLista({ p, v, enlace, abpHref, abpTexto }: { p: Partido; v: Ventana; enlace?: EnlaceJugador; abpHref?: string; abpTexto?: string }) {
  const filas = useMemo(() => accionesAbp(p, v.desde, v.hasta, v.parte), [p, v.desde, v.hasta, v.parte]);
  const [todas, setTodas] = useState(false);
  if (!filas.length) return null;
  const nos: Lado = p.nuestro ?? "L";
  const grupos: { titulo: string; lista: AccionAbp[]; l: Lado }[] = (p.nuestro
    ? [
        { titulo: "A favor", lista: filas.filter((x) => x.lado === nos), l: nos },
        { titulo: "En contra", lista: filas.filter((x) => x.lado !== nos), l: otro(nos) },
      ]
    : (["L", "V"] as Lado[]).map((l) => ({ titulo: cortoDe(p, l), lista: filas.filter((x) => x.lado === l), l }))
  ).filter((g) => g.lista.length);
  const conCaida = filas.some((x) => x.caida);
  const conContacto = filas.some((x) => x.contacto);
  const conVideo = !!p.fecha;
  const TOPE = 6;
  const colorDesenlace = (d: AccionAbp["desenlace"]) => (d === "gol" ? S.oro : d === "remate" ? S.texto : S.tenue);
  return (
    <div id="sala-abp-lista" className="scroll-mt-28">
      <p className="mb-1 text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: S.oro }}>
        Balón parado · todas las acciones <span className="font-semibold normal-case tracking-normal" style={{ color: S.tenue }}>· {filas.length} · {v.nombre}</span>
      </p>
      <div className="grid gap-3">
        {grupos.map((g) => {
          const vista = todas ? g.lista : g.lista.slice(0, TOPE);
          return (
            <div key={g.titulo} className="min-w-0">
              <p className="mb-0.5 flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: colorDe(p, g.l) }}>
                {g.titulo}
                {p.nuestro ? <span style={{ color: S.tenue }}>· <NombreEquipo p={p} l={g.l} lado={14} /></span> : null}
                <span style={{ color: S.tenue }}>· {g.lista.length}</span>
              </p>
              <div className="sala-desliza overflow-x-auto">
                <table className="w-full min-w-[30rem] text-[13px]" style={{ color: S.suave }}>
                  <thead>
                    <tr className="text-left text-[11.5px]" style={{ color: S.tenue }}>
                      <th className="py-1 pr-2 font-semibold">Min.</th>
                      <th className="pr-2 font-semibold">Tipo</th>
                      <th className="pr-2 font-semibold">Saca</th>
                      {conCaida && <th className="pr-2 font-semibold">Caída</th>}
                      {conContacto && <th className="pr-2 font-semibold">1.er contacto</th>}
                      <th className="pr-2 font-semibold">Desenlace</th>
                      {conVideo && <th className="font-semibold"><span className="sr-only">Vídeo</span></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {vista.map((x, i) => {
                      const j = p.jugadores.get(x.sacador);
                      return (
                        <tr key={i} className="border-t" style={{ borderColor: S.linea }}>
                          <td className="whitespace-nowrap py-1 pr-2 font-mono tabular-nums" style={{ color: S.texto }}>{reloj(x.reloj, x.parte)}</td>
                          <td className="whitespace-nowrap pr-2">{x.tipo}</td>
                          <td className="whitespace-nowrap pr-2">{j ? <NombreJugador lado={x.lado} nombre={j.nombre} texto={j.corto} enlace={enlace} /> : "—"}</td>
                          {conCaida && <td className="whitespace-nowrap pr-2">{x.caida ?? "—"}</td>}
                          {conContacto && <td className="whitespace-nowrap pr-2" style={{ color: x.contacto ? (x.contacto === x.lado ? S.texto : S.tenue) : S.tenue }}>{x.contacto ? cortoDe(p, x.contacto) : "—"}</td>}
                          <td className="whitespace-nowrap pr-2 font-semibold" style={{ color: colorDesenlace(x.desenlace) }}>{x.desenlace}</td>
                          {conVideo && (
                            <td className="whitespace-nowrap text-right">
                              <VideoOpta evento={{ partido: p.id, fecha: p.fecha!.slice(0, 10), parte: x.parte, segundo: Math.round(x.reloj * 60) }} tipo={x.tipo === "penalti" || x.tipo === "falta directa" ? "shots" : "passes"} etiqueta="▶ Opta" descripcion={`${x.tipo[0].toUpperCase()}${x.tipo.slice(1)} de ${j?.corto ?? cortoDe(p, x.lado)}, ${reloj(x.reloj, x.parte)}`} />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]" style={{ color: S.tenue }}>
        {grupos.some((g) => g.lista.length > TOPE) && (
          <button type="button" onClick={() => setTodas((x) => !x)} aria-expanded={todas} className="inline-flex min-h-[32px] items-center rounded-full px-3 py-1 text-[13px] font-semibold" style={{ border: `1px solid ${S.borde}`, color: S.texto }}>
            {todas ? `Ver sólo las ${TOPE} primeras de cada lado` : `Ver las ${filas.length} acciones`}
          </button>
        )}
        <span>Caída: dónde acaba el envío. 1.er contacto: quién toca primero tras él. Desenlace: gol o remate del que saca en 10 s; si no, despejado o nada.</span>
        {abpHref ? (
          <Link href={abpHref} className="text-[13px] font-semibold underline-offset-2 hover:underline" style={{ color: S.oro }}>
            {abpTexto || "ABP del rival"} →
          </Link>
        ) : null}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LOS JUGADORES DE CADA EQUIPO                                       */
/* ------------------------------------------------------------------ */

export function Jugadores({ p, v, enlace }: { p: Partido; v: Ventana; enlace?: EnlaceJugador }) {
  const nuestro: Lado = p.nuestro ?? "L";
  const rival = otro(nuestro);
  const listas = useMemo(() => ({ n: jugadoresDe(p, nuestro, v.desde, v.hasta, 5, v.parte), r: jugadoresDe(p, rival, v.desde, v.hasta, 5, v.parte) }), [p, nuestro, rival, v.desde, v.hasta, v.parte]);
  const bloque = (l: Lado, titulo: string, lista: typeof listas.n, rivalDe: boolean) => {
    const color = colorDe(p, l);
    const max = Math.max(0.01, ...lista.map((d) => d.amenaza));
    return (
      <div className="min-w-0">
        <p className="mb-2 flex min-w-0 items-center gap-1.5 text-[13px] font-bold uppercase tracking-[0.14em]" style={{ color }}>
          {titulo && <span className="shrink-0">{titulo} ·</span>}
          <NombreEquipo p={p} l={l} lado={18} />
        </p>
        {/* Lo que no tiene dato no se nombra; pero un bloque vacío sin explicación parece roto. */}
        {!lista.length && (
          <p className="text-[13px]" style={{ color: S.tenue }}>
            Aún sin acciones en este tramo.
          </p>
        )}
        <ol className="grid gap-1.5">
          {lista.map((d, i) => (
            <li key={d.jugador.id} className="grid grid-cols-[2.2rem_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1 rounded-xl px-2.5 py-2 sala-entra sm:grid-cols-[2.2rem_minmax(0,1fr)_auto]" style={{ background: i === 0 ? `linear-gradient(90deg, ${color}26, transparent)` : "rgba(255,255,255,0.02)", border: `1px solid ${i === 0 ? `${color}66` : S.borde}` }}>
              <span className="grid h-9 w-9 place-items-center rounded-full font-mono text-[14px] font-bold" style={{ background: "#061424", border: `2px solid ${color}`, color: S.texto, boxShadow: `0 0 14px ${color}66` }}>
                {d.jugador.dorsal || i + 1}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold" style={{ color: S.texto }}>
                  {/* 28/11/2026 (los tres jueces): el nombre abre su ficha (y, en los nuestros, su seguimiento). */}
                  <NombreJugador lado={l} nombre={d.jugador.nombre} texto={d.jugador.corto} enlace={enlace} seguimiento />
                  {d.goles > 0 && <span className="ml-1.5">{"⚽".repeat(Math.min(3, d.goles))}</span>}
                </span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <span className="block h-full rounded-full" style={{ width: `${(d.amenaza / max) * 100}%`, background: `linear-gradient(90deg, ${color}66, ${color})`, transition: "width .6s ease" }} />
                </span>
              </span>
              <span className="col-start-2 font-mono text-[12px] leading-tight tabular-nums sm:col-start-auto sm:text-right" style={{ color: S.suave }}>
                <b style={{ color: S.texto }}>{fmt(d.amenaza, 2)}</b> amenaza
                <br className="hidden sm:block" />
                <span className="sm:hidden"> · </span>
                {rivalDe ? `xG ${fmt(d.xg, 2)} · recibe en área ${d.recibeArea}` : `xG ${fmt(d.xg, 2)} · ${d.defensivas} acc. def.${d.perdidasPropio ? ` · ${d.perdidasPropio} ${d.perdidasPropio === 1 ? "pérdida" : "pérdidas"} en campo propio` : ""}`}
              </span>
            </li>
          ))}
        </ol>
      </div>
    );
  };
  return (
    <Panel
      titulo={`Quién marca el partido · ${v.nombre}`}
      detalle={
        p.nuestro
          ? "Amenaza = xG de sus remates + valor de sus demás acciones (xPV). En el rival, cuántas veces recibe en el área (a quién vigilar); en los nuestros, acciones defensivas y pérdidas en campo propio. Toca un nombre para abrir su ficha."
          : "Amenaza = xG de sus remates + valor de sus demás acciones (xPV), y cuántas veces recibe cada uno en el área."
      }
    >
      <div className="grid gap-5 md:grid-cols-2">
        {bloque(nuestro, p.nuestro ? "Los nuestros" : "", listas.n, !p.nuestro)}
        {bloque(rival, p.nuestro ? "Su peligro" : "", listas.r, true)}
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  BARRA DE REPETICIÓN                                                */
/* ------------------------------------------------------------------ */

export function Linea({ p, t, max, hitos, final, onCambia, enlace }: { p: Partido; t: number; max: number; hitos: Hito[]; final: boolean; onCambia: (m: number) => void; enlace?: EnlaceJugador }) {
  /* Sin destripar la repetición (experto de análisis): lo que aún no ha pasado sale neutro, sin balón ni equipo. */
  const visto = (h: Hito) => final || h.min <= t;
  const goles = hitos.filter((h) => h.tipo === "gol");
  const tiros = hitos.filter((h) => h.tipo === "tiro" || h.tipo === "parada");
  const marcas = hitos.filter((h) => h.tipo === "amarilla" || h.tipo === "roja" || h.tipo === "cambio");
  /*
   * 14/12/2026 (3.ª vuelta, análisis y marketing): los cambios y las tarjetas salieron de la cabecera del
   * marcador y viven aquí. Cada marca (y cada gol) se toca y dice qué fue, quién y, si la tiene, su ficha.
   */
  const [elegida, setElegida] = useState<Hito | null>(null);
  const que = (h: Hito) => (h.tipo === "gol" ? "Gol" : h.tipo === "amarilla" ? "Amarilla" : h.tipo === "roja" ? "Roja" : "Cambio");
  const marca = (h: Hito, i: number, contenido: ReactNode, clase: string, estilo: CSSProperties) => (
    <button
      key={`${h.tipo}${i}`}
      type="button"
      onClick={() => setElegida((x) => (x === h ? null : h))}
      aria-label={`${que(h)} ${reloj(h.reloj, h.parte)}: ${h.tipo === "cambio" ? `entra ${h.entra ?? "?"} por ${h.jugador}` : h.jugador} (${cortoDe(p, h.lado)})`}
      title={`${reloj(h.reloj, h.parte)} · ${que(h)} · ${h.tipo === "cambio" ? `${h.entra ?? "?"} por ${h.jugador}` : h.jugador}`}
      className={`absolute z-10 -translate-x-1/2 ${clase}`}
      style={{ left: `${(h.min / max) * 100}%`, ...estilo }}
    >
      {contenido}
    </button>
  );
  const nombreCon = (l: Lado, n: string) => {
    const e = enlace?.(l, n) ?? null;
    return e ? (
      <Link href={e.ficha} className="underline decoration-dotted underline-offset-2" style={{ color: S.oro }}>
        {n}
      </Link>
    ) : (
      <b style={{ color: S.texto }}>{n}</b>
    );
  };
  return (
    <div className="relative h-11 w-full">
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full" style={{ background: "rgba(255,255,255,0.1)" }} />
      <div className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full" style={{ width: `${(t / max) * 100}%`, background: `linear-gradient(90deg, ${p.local.color}, ${p.visitante.color})` }} />
      {tiros.filter(visto).map((h, i) => (
        <span key={i} aria-hidden className="absolute hidden h-2 w-[2px] rounded sm:block" style={{ left: `${(h.min / max) * 100}%`, top: h.lado === "L" ? 7 : 28, background: colorDe(p, h.lado), opacity: h.tipo === "parada" ? 0.9 : 0.45 }} />
      ))}
      <input type="range" min={0} max={max} step={0.25} value={t} onChange={(e) => onCambia(Number(e.target.value))} aria-label="Minuto del partido" aria-valuetext={relojEn(p, t)} className="absolute inset-0 w-full cursor-pointer opacity-0" />
      {/* Por encima del deslizador, para que se puedan tocar (el hueco de toque es mayor que la marca). */}
      {marcas.filter(visto).map((h, i) =>
        marca(
          h,
          i,
          <span aria-hidden className="block h-2.5 w-1.5 rounded-[1px]" style={{ background: h.tipo === "amarilla" ? "#F5D547" : h.tipo === "roja" ? "#FF3B4E" : "rgba(255,255,255,0.7)", outline: elegida === h ? `2px solid ${S.oro}` : undefined }} />,
          /* 28/12/2026 (análisis): en tableta, 32 px de zona de toque con la marca en el mismo sitio. */
          "grid h-4 w-4 place-items-center pointer-coarse:-mt-2 pointer-coarse:h-8 pointer-coarse:w-8",
          { top: h.lado === "L" ? -3 : 30 },
        ),
      )}
      {goles.map((h, i) =>
        visto(h) ? marca(h, i, <span aria-hidden>⚽</span>, "text-[14px] leading-none pointer-coarse:-mt-[9px] pointer-coarse:grid pointer-coarse:h-8 pointer-coarse:w-8 pointer-coarse:place-items-center", { top: h.lado === "L" ? -4 : 28 }) : null,
      )}
      <span aria-hidden className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${(t / max) * 100}%`, background: "#fff", boxShadow: "0 0 14px rgba(160,210,255,0.9)" }} />
      {elegida && (
        <span role="status" className="absolute top-full z-40 mt-1 flex max-w-[min(92vw,26rem)] items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] leading-snug shadow-lg" style={{ left: `clamp(0px, calc(${(elegida.min / max) * 100}% - 6rem), calc(100% - min(92vw, 26rem)))`, background: "#0A1730", border: `1px solid ${S.borde}`, color: S.suave }}>
          <span className="min-w-0">
            <span className="font-mono font-bold tabular-nums" style={{ color: S.texto }}>{reloj(elegida.reloj, elegida.parte)}</span> · {que(elegida)} ·{" "}
            {elegida.tipo === "cambio" ? (
              <>
                entra {nombreCon(elegida.lado, elegida.entra ?? "?")} por {nombreCon(elegida.lado, elegida.jugador)}
              </>
            ) : (
              nombreCon(elegida.lado, elegida.jugador)
            )}{" "}
            <span style={{ color: colorDe(p, elegida.lado) }}>({cortoDe(p, elegida.lado)})</span>
          </span>
          <button type="button" onClick={() => setElegida(null)} aria-label="Cerrar" className="shrink-0 px-1 text-[14px]" style={{ color: S.tenue }}>
            ×
          </button>
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  HACIA DÓNDE VA (27/11/2026)                                        */
/* ------------------------------------------------------------------ */

export function HaciaDonde({ p, r, final }: { p: Partido; r: Rumbo; final: boolean }) {
  if (!r.ahora.length && !r.cambio && !r.proyeccion) return null;
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  return (
    <Panel titulo={final ? "Cómo se movió el partido" : "Hacia dónde va"} detalle="Los últimos 15′ contra lo de antes y lo que cambió con los cambios. Cifras oficiales de Opta por tramos de 5′, por 90 minutos para poder comparar.">
      <div className="grid gap-2 text-[14px] leading-snug" style={{ color: S.suave }}>
        {r.ahora.map((x, i) => (
          <p key={i} className="flex gap-2">
            <span aria-hidden style={{ color: S.info }}>→</span>
            <span>{x}</span>
          </p>
        ))}
        {r.cambio && (
          <div className="rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,0.04)", border: `1px solid ${S.borde}` }}>
            <p className="flex items-center gap-1.5 font-semibold" style={{ color: S.texto }}>
              <ArrowLeftRight size={14} aria-hidden /> {r.cambio.titulo}
            </p>
            {r.cambio.frases.map((x, i) => (
              <p key={i} className="mt-1 text-[13px]">{x}</p>
            ))}
          </div>
        )}
        {r.proyeccion && (
          <div className="rounded-xl px-3 py-2" style={{ background: "rgba(233,196,106,0.07)", border: "1px solid rgba(233,196,106,0.35)" }}>
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em]" style={{ color: S.oro }}>
              Si sigue así, en los {Math.round(r.proyeccion.restante)}′ que quedan
            </p>
            {(["L", "V"] as Lado[]).map((l) => (
              <p key={l} className="mt-1 text-[14px]">
                <b className="inline-flex align-middle" style={{ color: colorDe(p, l) }}><NombreEquipo p={p} l={l} lado={16} /></b>: unos {fmt(r.proyeccion![l].xg, 2)} de xG más · {pct(r.proyeccion![l].marca)} de marcar al menos uno
              </p>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  EL PLAN EN EL CAMPO (27/11/2026)                                   */
/* ------------------------------------------------------------------ */

export function PlanEnCampo({ cruces, jornada }: { cruces: Cruce[]; jornada: string }) {
  const [todas, setTodas] = useState(false);
  if (!cruces.length) return null;
  /* Primero lo que tiene cifra y dice algo (bien o mal); las líneas sin cifra, plegadas. */
  const conCifra = cruces.filter((c) => c.cifra);
  const sin = cruces.filter((c) => !c.cifra);
  const orden = [...conCifra.filter((c) => c.tono !== "neutro"), ...conCifra.filter((c) => c.tono === "neutro")];
  const color = (c: Cruce) => (c.tono === "bien" ? S.favor : c.tono === "mal" ? S.aviso : S.tenue);
  return (
    <Panel titulo="El plan, en el campo" detalle={`Cada línea del plan de partido${jornada ? ` (${jornada})` : ""} con la cifra de Opta que la mide y su media. Verde, bueno para nosotros; naranja, malo; en gris, sólo el dato.`}>
      <ul className="grid gap-2">
        {orden.map((c, i) => (
          <li key={i} className="rounded-xl px-3 py-2 text-[13px] leading-snug" style={{ background: "rgba(255,255,255,0.035)", borderLeft: `3px solid ${color(c)}` }}>
            <p style={{ color: S.texto }}>
              <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ color: S.oro }}>{c.apartado}</span>
              {c.linea}
            </p>
            <p className="mt-0.5" style={{ color: S.suave }}>
              {c.cifra} · <b style={{ color: color(c) }}>{c.lectura}</b>
            </p>
          </li>
        ))}
      </ul>
      {sin.length > 0 && (
        <div className="mt-2">
          <button type="button" onClick={() => setTodas((x) => !x)} className="min-h-[32px] text-[12px] font-semibold underline" style={{ color: S.suave }}>
            {todas ? "Ocultar" : "Ver"} las {sin.length} líneas del plan sin cifra de Opta
          </button>
          {todas && (
            <ul className="mt-1 grid gap-1 text-[12.5px]" style={{ color: S.tenue }}>
              {sin.map((c, i) => (
                <li key={i}>
                  <span className="mr-1 font-semibold" style={{ color: S.suave }}>{c.apartado}:</span>
                  {c.linea}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Panel>
  );
}

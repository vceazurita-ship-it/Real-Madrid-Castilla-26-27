"use client";

/**
 * LA MESA POR JUGADOR DE CLIPS DEL RIVAL (25/12/2026) · sólo administrador.
 *
 * Los tres jueces (Navidad, 4 / 3,5 / 4): «Clips del rival sale vacía a ocho
 * días del Europa y no habla con Coding, donde sí hay cortes de jugadores
 * rivales». Aquí se junta, por cada jugador del rival elegido:
 *   - lo de Hudl: sus listas «RIVAL - JUGADOR» (clips sueltos) y sus vídeos
 *     sueltos (versión 2), del documento `hudl:clips-rival`;
 *   - lo cortado en Coding: los cortes de jugador de la sesión de ese rival y
 *     los «vídeo entero» cuyo fichero lo nombra (lib/coding/jugador-de-video),
 *     leídos con /api/coding/sesiones?ambito=rival&porJugador=1;
 * y se ofrece «Ver seguido» (todo lo que se puede reproducir, uno detrás de
 * otro), «Cortar en Coding» (con el rival y el jugador ya elegidos), su ficha
 * y su duelo. Los que aún no tienen nada salen al final como acción («córtalos
 * en Coding»), y sin nada de nada, el estado vacío lleva a los dos caminos.
 *
 * RONDA 2 (25/12/2026, los tres jueces: «sin vídeo, el próximo rival son 31
 * nombres en píldoras»): los que no tienen vídeo salen por LÍNEAS (portería,
 * defensa, medio, ataque), primero los 11 con más minutos en Wyscout en
 * tarjetas con foto, puesto, minutos, su punto fuerte y su punto débil
 * (lib/rivals/perfil-wyscout.ts, el mismo cálculo de Scout individual) y
 * «Cortar en Coding», «Ficha», «Duelo» y «Ver jugadas» (sus rupturas en Rompe
 * líneas, sólo del próximo rival); el resto, plegado. ?jugador= resalta a
 * cualquiera, tenga vídeo o no. Un dorsal que la hoja da a dos jugadores del
 * mismo equipo no se pinta ni decide nada: se resuelve por nombre.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronLeft, ChevronRight, Play, Scissors, Swords, UserRound, X, Zap } from "lucide-react";

import { Bloque, InfoTip, ORO_CP, Pastilla, ESTADO } from "@/components/ui/kit";
import { AnalisisVisual } from "@/components/coding/AnalisisVisual";
import { jugadorDePlantilla } from "@/lib/coding/jugador-de-video";
import { dorsalFiable, dorsalesRepetidos } from "@/lib/coding/plantillas-rivales";
import { useRivalPerfiles } from "@/hooks/useRivalPerfiles";
import { asignaPerfiles, rasgoFiable, type PerfilWyscout, type RasgoWyscout } from "@/lib/rivals/perfil-wyscout";
import { LINE_DEFINITIONS, rotuloDePuesto, type LineKey } from "@/lib/rivals/lineas-puesto";
import { esDelEquipo, listasDelJugador, type DocHudlClips, type ListaConId, type VideoConId } from "@/lib/hudl-clips";
import { rasgoEnPalabras } from "@/lib/rivals/rasgo-en-palabras";
import { casaNombre } from "@/lib/data-analisis/once";
import { useAmenazasRival } from "@/hooks/useAmenazasRival";
import { basePartidos, fraseAmenaza, nombreCorto, rupturasTexto, type AmenazaRival } from "@/lib/laboratorio/jugada-que-rompe";
import type { JugadorCoding } from "@/lib/coding/modelo";

/** Un corte del coding tal y como lo devuelve /api/coding/sesiones con `porJugador`. */
export type CorteCoding = {
  id: string;
  sesion: string;
  sesionTitulo: string;
  inicioMs: number;
  finMs: number;
  codingInicioMs: number;
  tags: string[];
  nota?: string;
  video?: string;
  categoria?: string;
  enlace: string;
  fuente: { tipo: "url"; url: string; nombre: string } | { tipo: "archivo"; ruta: string; nombre: string } | { tipo: "local"; nombre: string } | null;
  quien?: { nombre: string; dorsal?: number; deFichero: boolean; accion?: string };
};

type Ficha = {
  clave: string;
  nombre: string;
  dorsal?: number;
  posicion?: string;
  foto?: string;
  enPlantilla: boolean;
  listas: ListaConId[];
  videos: VideoConId[];
  cortes: CorteCoding[];
};

type Pieza = { src: string; desde?: number; hasta?: number; titulo: string; origen: "Hudl" | "Coding" };

const enLaWeb = (url: string) => url.replace(/^https?:\/\/[^/]+(?=\/api\/)/, "");
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const enNombrePropio = (texto: string) => texto.toLocaleLowerCase("es").replace(/(^|[\s.'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase("es"));

/** Lo que enseña un clip de Hudl: «S. Enrich - Duelos aéreos, Remates» → sus acciones. */
const accionesHudl = (titulo: string) =>
  (titulo.split(/\s+[-–]\s+/).slice(1).join(" - ") || "")
    .split(/\s*,\s*/)
    .map((uno) => uno.trim())
    .filter((uno) => uno.length > 1);

/** Lo que enseña un corte del coding: su categoría, sus etiquetas o lo que dice su fichero. */
const accionesCorte = (corte: CorteCoding) => {
  const lista = [corte.categoria, ...(corte.tags ?? [])].filter((uno): uno is string => Boolean(uno && uno.trim()));
  if (lista.length) return lista;
  return String(corte.quien?.accion ?? "")
    .split(/\s*,\s*/)
    .map((uno) => uno.trim())
    .filter((uno) => uno.length > 1);
};

const srcDeCorte = (corte: CorteCoding) =>
  corte.fuente?.tipo === "archivo"
    ? `/api/coding/video?ruta=${encodeURIComponent(corte.fuente.ruta)}`
    : corte.fuente?.tipo === "url"
      ? enLaWeb(corte.fuente.url)
      : "";

const segundosCorte = (corte: CorteCoding) => Math.max(0, (corte.finMs - corte.inicioMs) / 1000);

/* ---------- Las líneas (portería, defensa, medio, ataque) ---------- */

const LINEAS: { k: LineKey; t: string }[] = [
  { k: "portero", t: "Portería" },
  { k: "defensa", t: "Defensa" },
  { k: "medio", t: "Medio" },
  { k: "ataque", t: "Ataque" },
];
const sinTildes = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const PATRONES = LINE_DEFINITIONS.flatMap((l) => l.slots.flatMap((s) => s.match.map((m) => ({ linea: l.key, patron: sinTildes(m) }))));
/** La línea del puesto de la hoja (gana el patrón más largo, como en Plantillas rivales). */
function lineaDeHoja(posicion?: string): LineKey | null {
  const v = sinTildes(posicion ?? "");
  if (!v) return null;
  let mejor: { linea: LineKey; patron: string } | null = null;
  for (const p of PATRONES) if (v.includes(p.patron) && (!mejor || p.patron.length > mejor.patron.length)) mejor = p;
  return mejor?.linea ?? null;
}
/** La línea: la del puesto de Wyscout si lo hay (donde juega de verdad), si no la de la hoja. */
function lineaDe(f: Ficha, perfil?: PerfilWyscout): LineKey | null {
  if (perfil) return perfil.puesto === "POR" ? "portero" : perfil.puesto === "CEN" || perfil.puesto === "LAT" ? "defensa" : perfil.puesto === "MED" ? "medio" : "ataque";
  return lineaDeHoja(f.posicion);
}
const miles = (n: number) => Math.round(n).toLocaleString("es-ES");
/* Ronda 3 (25/12/2026): el rasgo en una frase con su base («Pisa mucho el área: más que el 99 % de los de su puesto»). */
const textoRasgo = (r: RasgoWyscout, fuerte: boolean, iguales?: number) => rasgoEnPalabras(r, fuerte, iguales);
/** Su punto fuerte y su punto débil (lo que separa de verdad: ≥ P70 / ≤ P30, o su cifra más baja). */
/* 27/12/2026: sin penaltis ni porcentajes de pocos intentos, también en la copia vieja del aparato (rasgoFiable). */
const rasgosDe = (p?: PerfilWyscout) =>
  p && !p.muestraCorta
    ? { fuerte: p.fuertes.find(rasgoFiable) ?? null, flojo: p.flojos.find(rasgoFiable) ?? (p.peor && rasgoFiable(p.peor) ? p.peor : null) }
    : { fuerte: null, flojo: null };

/** Todo lo que se puede reproducir de un jugador, en orden: lo cortado en Coding y luego Hudl. */
function piezasDe(f: Ficha): Pieza[] {
  const piezas: Pieza[] = [];
  for (const c of f.cortes) {
    const src = srcDeCorte(c);
    if (!src) continue;
    piezas.push({ src, desde: c.inicioMs / 1000, hasta: c.finMs / 1000, titulo: accionesCorte(c).join(" · ") || "Corte de Coding", origen: "Coding" });
  }
  for (const l of f.listas) {
    for (const clip of l.clips) {
      if (!clip.url) continue;
      piezas.push({ src: enLaWeb(clip.url), titulo: accionesHudl(clip.titulo).join(" · ") || clip.titulo || "Clip de Hudl", origen: "Hudl" });
    }
  }
  for (const v of f.videos) if (v.url) piezas.push({ src: enLaWeb(v.url), titulo: `Vídeo de Hudl «${v.titulo}»`, origen: "Hudl" });
  return piezas;
}

/* ------------------------------------------------------------------ */
/*  Ver seguido: un reproductor que encadena cortes y clips             */
/* ------------------------------------------------------------------ */

function VerSeguido({ titulo, piezas, onCerrar }: { titulo: string; piezas: Pieza[]; onCerrar: () => void }) {
  const [n, setN] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  /* 25/12/2026: el Análisis visual (Laboratorio) necesita el elemento en estado y un hueco para sus mandos. */
  const [elVideo, setElVideo] = useState<HTMLVideoElement | null>(null);
  const [hostVisual, setHostVisual] = useState<HTMLDivElement | null>(null);
  const pieza = piezas[Math.min(n, piezas.length - 1)];
  const siguiente = () => setN((i) => (i + 1 < piezas.length ? i + 1 : i));
  /* El fin de un corte se ve en varios timeupdate seguidos: se avanza una vez por pieza. */
  const cerrada = useRef(-1);
  const alFinal = (v: HTMLVideoElement) => {
    if (cerrada.current === n) return;
    cerrada.current = n;
    if (n + 1 < piezas.length) setN(n + 1);
    else v.pause();
  };

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
      if (e.key === "ArrowRight") setN((i) => Math.min(piezas.length - 1, i + 1));
      if (e.key === "ArrowLeft") setN((i) => Math.max(0, i - 1));
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onCerrar, piezas.length]);

  if (!pieza) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label={`Ver seguido: ${titulo}`} className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-2 sm:p-6" onClick={onCerrar}>
      <div className="max-h-[100dvh] w-full max-w-4xl min-w-0 overflow-y-auto rounded-2xl border border-white/15 bg-[#0B0F14]" onClick={(e) => e.stopPropagation()}>
        <div className="flex min-w-0 items-center gap-2 px-3 py-2">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{titulo}</p>
          <span className="shrink-0 font-mono text-[12px] tabular-nums text-white/60">
            {n + 1} / {piezas.length}
          </span>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/[0.08] hover:text-white">
            <X size={16} />
          </button>
        </div>
        <div className="relative min-w-0">
        <video
          key={`${n}|${pieza.src}`}
          ref={(el) => {
            video.current = el;
            setElVideo(el);
          }}
          src={pieza.src}
          controls
          autoPlay
          playsInline
          className="aspect-video w-full bg-black"
          onLoadedMetadata={(e) => {
            cerrada.current = -1;
            if (pieza.desde) e.currentTarget.currentTime = pieza.desde;
          }}
          onTimeUpdate={(e) => {
            if (pieza.hasta && e.currentTarget.currentTime >= pieza.hasta) alFinal(e.currentTarget);
          }}
          onEnded={(e) => alFinal(e.currentTarget)}
        />
        <AnalisisVisual video={elVideo} fuente={pieza.src} panel={hostVisual} />
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 px-3 py-2">
          <button type="button" onClick={() => setN((i) => Math.max(0, i - 1))} disabled={n === 0} aria-label="Anterior" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/80 disabled:opacity-35">
            <ChevronLeft size={16} />
          </button>
          <button type="button" onClick={siguiente} disabled={n + 1 >= piezas.length} aria-label="Siguiente" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white/80 disabled:opacity-35">
            <ChevronRight size={16} />
          </button>
          <Pastilla color={pieza.origen === "Coding" ? ORO_CP : ESTADO.bajo}>{pieza.origen}</Pastilla>
          <p className="min-w-0 flex-1 truncate text-[13px] text-white/80">{pieza.titulo}</p>
        </div>
        <div ref={setHostVisual} className="min-w-0 px-3 pb-3 empty:hidden" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  La tarjeta de un jugador                                            */
/* ------------------------------------------------------------------ */

/**
 * Sus rupturas en Rompe líneas (25/12/2026, ronda 3): las mismas cifras que
 * Rompe líneas y Coding (hooks/useAmenazasRival.ts). `amenaza` si es uno de
 * sus 3; `orden` su puesto entre ellos.
 */
/** `dorsal`: el de Opta (27/12/2026, fútbol: con el de la hoja repetido, Campeny y Cano salían sin dorsal). */
export type RupturasDe = { total: number; partidos: number; amenaza: AmenazaRival | null; orden: number; dorsal?: number };
/** El dorsal de la hoja y, si falta o está repetido, el de Opta del cálculo de rupturas. */
const conDorsal = (f: Ficha, r?: RupturasDe): Ficha => (f.dorsal == null && r?.dorsal != null ? { ...f, dorsal: r.dorsal } : f);

/** Sus rupturas en Rompe líneas (sólo se calculan del próximo rival). */
const hrefJugadas = (nombre: string) => `/laboratorio/ruptura?modo=rival&jugador=${encodeURIComponent(nombre)}`;
/** Su ficha en Plantillas rivales (abre al jugador por su nombre). */
const hrefFicha = (equipo: string, nombre: string) => `/rivals?equipo=${encodeURIComponent(equipo)}&jugador=${encodeURIComponent(nombre)}`;
const hrefCoding = (equipoCoding: string, nombre: string) => `/coding?ambito=rival&equipo=${encodeURIComponent(equipoCoding)}&jugador=${encodeURIComponent(nombre)}`;

function TarjetaJugador({ f, equipo, equipoCoding, resaltada, onVer, esProximo, rupturas }: { f: Ficha; equipo: string; equipoCoding: string; resaltada: boolean; onVer: () => void; esProximo: boolean; rupturas?: RupturasDe }) {
  const clipsHudl = f.listas.reduce((s, l) => s + l.clips.filter((c) => c.url).length, 0);
  const segHudl = f.videos.reduce((s, v) => s + (v.segundos ?? 0), 0);
  const segCoding = f.cortes.reduce((s, c) => s + segundosCorte(c), 0);
  const sinServidor = f.cortes.filter((c) => !srcDeCorte(c));
  const piezas = piezasDe(f);
  const [fotoMal, setFotoMal] = useState(false);

  /* Qué enseña lo que hay de él: las acciones que más se repiten, con su cuenta. */
  const acciones = useMemo(() => {
    const cuenta = new Map<string, number>();
    const suma = (a: string) => cuenta.set(a, (cuenta.get(a) ?? 0) + 1);
    f.cortes.forEach((c) => accionesCorte(c).forEach(suma));
    f.listas.forEach((l) => l.clips.forEach((c) => accionesHudl(c.titulo).forEach(suma)));
    return [...cuenta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [f]);
  const tope = acciones[0]?.[1] ?? 1;

  const qs = (base: string) => `${base}?equipo=${encodeURIComponent(equipo)}&jugador=${encodeURIComponent(f.nombre)}`;
  /* Por nombre (25/12/2026): con dorsales repetidos en la hoja, el dorsal caía en otro. */
  const coding = hrefCoding(equipoCoding, f.nombre);

  return (
    <article
      id={`jugador-${f.clave}`}
      className={`relative min-w-0 scroll-mt-24 rounded-2xl border p-3.5 transition sm:p-4 ${resaltada ? "border-[#C8A96B]/70 bg-[#C8A96B]/[0.07] shadow-[0_0_0_1px_rgba(200,169,107,0.35)]" : "border-white/10 bg-white/[0.03]"}`}
    >
      <header className="flex min-w-0 items-center gap-3">
        {f.foto && !fotoMal ? (
          <img src={f.foto} alt="" className="h-11 w-11 shrink-0 rounded-full border border-white/15 object-cover" onError={() => setFotoMal(true)} />
        ) : (
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.04] font-mono text-sm font-bold tabular-nums text-white/85">
            {f.dorsal ?? <UserRound size={16} className="text-white/45" />}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-black tracking-tight text-white">{f.nombre}</h3>
          <p className="truncate text-[12px] text-white/60">{[f.dorsal != null ? String(f.dorsal) : "", f.posicion ?? ""].filter(Boolean).join(" · ") || equipo}</p>
        </div>
        {rupturas?.amenaza && <Pastilla color={ESTADO.alto} fuerte titulo="Uno de sus 3 de más amenaza en Rompe líneas">amenaza</Pastilla>}
        {f.enPlantilla && (
          <Link href={qs("/duelos")} title="Su duelo con el nuestro de enfrente" aria-label={`Duelo de ${f.nombre}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/15 text-white/75 hover:text-white">
            <Swords size={14} aria-hidden />
          </Link>
        )}
      </header>
      {rupturas?.amenaza && <p className="mt-1.5 text-[12px] leading-snug text-white/75">{fraseAmenaza(rupturas.amenaza, rupturas.partidos)}</p>}

      <div className="mt-3 flex min-w-0 flex-wrap gap-1.5">
        {clipsHudl > 0 && (
          <Pastilla color={ESTADO.bajo} titulo={`Listas de Hudl: ${f.listas.map((l) => `«${l.titulo}»`).join(", ")}`}>
            {clipsHudl} {clipsHudl === 1 ? "clip" : "clips"} de Hudl
          </Pastilla>
        )}
        {f.videos.length > 0 && (
          <Pastilla color={ESTADO.bajo} titulo="Vídeo suelto de Hudl («RIVAL - JUGADOR», versión 2)">
            {f.videos.length === 1 ? "1 vídeo" : `${f.videos.length} vídeos`} de Hudl{segHudl ? ` · ${mmss(segHudl)}` : ""}
          </Pastilla>
        )}
        {f.cortes.length > 0 && (
          <Pastilla color={ORO_CP} fuerte titulo="Cortes de su jugador en Coding (también los clips de Hudl abiertos allí, por el nombre del fichero)">
            {f.cortes.length} {f.cortes.length === 1 ? "corte" : "cortes"} de Coding · {mmss(segCoding)}
          </Pastilla>
        )}
      </div>

      {acciones.length > 0 && (
        <ul className="mt-3 grid min-w-0 gap-1" aria-label="Lo que enseñan sus clips">
          {acciones.map(([a, n]) => (
            <li key={a} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-[12px]">
              <span className="relative min-w-0 overflow-hidden rounded-md bg-white/[0.04] px-2 py-0.5">
                <span className="absolute inset-y-0 left-0 rounded-md bg-[#C8A96B]/25" style={{ width: `${Math.max(8, (n / tope) * 100)}%` }} aria-hidden />
                <span className="relative block truncate text-white/85">{a}</span>
              </span>
              <span className="font-mono tabular-nums text-white/60">{n}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-1.5">
        {piezas.length > 0 && (
          <button type="button" onClick={onVer} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#C8A96B] px-3 text-[12.5px] font-bold text-[#0B0F14] hover:brightness-110">
            <Play size={14} aria-hidden /> Ver seguido ({piezas.length})
          </button>
        )}
        <Link href={coding} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#C8A96B]/50 px-3 text-[12.5px] font-semibold text-white/85 hover:bg-white/[0.06] hover:text-white">
          <Scissors size={14} aria-hidden className="text-[#C8A96B]" /> {f.cortes.length ? "Cortar más" : "Cortar"}
        </Link>
        {f.enPlantilla && (
          <>
            <Link href={hrefFicha(equipo, f.nombre)} title="Su ficha en Plantillas rivales" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-semibold text-white/80 hover:text-white">
              <UserRound size={14} aria-hidden /> Ficha
            </Link>
            {esProximo && rupturas && rupturas.total > 0 && (
              <Link href={hrefJugadas(f.nombre)} title={`Sus ${rupturasTexto(rupturas.total)} ${basePartidos(rupturas.amenaza?.partidosCon ?? rupturas.partidos, rupturas.partidos)}, en Rompe líneas con el vídeo de Opta`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-[12.5px] font-semibold text-white/80 hover:text-white">
                <Zap size={14} aria-hidden /> {rupturas.total} {rupturas.total === 1 ? "jugada" : "jugadas"}
              </Link>
            )}
          </>
        )}
      </div>

      {sinServidor.length > 0 && (
        <p className="mt-2 text-[11.5px] leading-snug text-white/55">
          {sinServidor.length === f.cortes.length ? "Sus cortes" : sinServidor.length === 1 ? "1 corte" : `${sinServidor.length} cortes`} con vídeo del portátil:{" "}
          <Link href={sinServidor[0].enlace} className="font-semibold text-white/80 underline decoration-white/25 underline-offset-2 hover:text-white">
            se ven en Coding
          </Link>
          .
        </p>
      )}
    </article>
  );
}

/* ------------------------------------------------------------------ */
/*  Los que no tienen vídeo: por líneas, los que más juegan primero     */
/* ------------------------------------------------------------------ */

function Foto({ f, tam = 44 }: { f: Ficha; tam?: number }) {
  const [mal, setMal] = useState(false);
  return f.foto && !mal ? (
    <img src={f.foto} alt="" style={{ width: tam, height: tam }} className="shrink-0 rounded-full border border-white/15 object-cover" onError={() => setMal(true)} />
  ) : (
    <span style={{ width: tam, height: tam }} className="grid shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.04] font-mono text-sm font-bold tabular-nums text-white/85">
      {f.dorsal ?? <UserRound size={16} className="text-white/45" />}
    </span>
  );
}

function TarjetaOnce({ f, perfil, equipo, equipoCoding, esProximo, resaltada, rupturas }: { f: Ficha; perfil?: PerfilWyscout; equipo: string; equipoCoding: string; esProximo: boolean; resaltada: boolean; rupturas?: RupturasDe }) {
  const { fuerte, flojo } = rasgosDe(perfil);
  const puesto = perfil?.posicionTexto || rotuloDePuesto(f.posicion ?? "") || perfil?.puestoLabel || "";
  /* «Ver jugadas» sólo a quien tiene, con su número (ronda 3). */
  const conJugadas = esProximo && rupturas != null && rupturas.total > 0;
  const base = perfil ? ` (frente a ${perfil.iguales} de su puesto en la categoría, Wyscout)` : "";
  return (
    <article
      id={`jugador-${f.clave}`}
      className={`min-w-0 scroll-mt-24 rounded-2xl border p-3 ${resaltada ? "border-[#C8A96B]/70 bg-[#C8A96B]/[0.07] shadow-[0_0_0_1px_rgba(200,169,107,0.35)]" : "border-white/10 bg-white/[0.03]"}`}
    >
      <header className="flex min-w-0 items-center gap-2.5">
        <Foto f={f} />
        <div className="min-w-0 flex-1">
          <h4 className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[14px] font-black tracking-tight text-white">{f.nombre}</span>
            {rupturas?.amenaza && <Pastilla color={ESTADO.alto} fuerte titulo="Uno de sus 3 de más amenaza en Rompe líneas">amenaza</Pastilla>}
          </h4>
          <p className="truncate text-[11.5px] text-white/60">
            {[f.dorsal != null ? String(f.dorsal) : "", puesto, perfil ? `${miles(perfil.minutos)}′ · ${perfil.partidos} PJ` : ""].filter(Boolean).join(" · ") || equipo}
          </p>
        </div>
        {/* El duelo, como icono en la cabecera (ronda 3: una sola fila de botones). */}
        {esProximo && (
          <Link href={`/duelos?equipo=${encodeURIComponent(equipo)}&jugador=${encodeURIComponent(f.nombre)}`} title="Su duelo con el nuestro de enfrente" aria-label={`Duelo de ${f.nombre}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/15 text-white/75 hover:text-white">
            <Swords size={14} aria-hidden />
          </Link>
        )}
      </header>
      {rupturas?.amenaza && <p className="mt-2 text-[12px] font-semibold leading-snug text-white/85">{fraseAmenaza(rupturas.amenaza, rupturas.partidos)}</p>}
      {(fuerte || flojo) && (
        <ul className="mt-2 grid min-w-0 gap-1 text-[11.5px] leading-snug" aria-label="Lo que le separa de los de su puesto">
          {fuerte && (
            <li className="flex min-w-0 gap-1.5 text-white/80" title={`${fuerte.nombre} · percentil ${Math.round(fuerte.percentil)}${base}. ${fuerte.comoLeer}`}>
              <span className="mt-[5px] inline-block h-2 w-2 shrink-0 rounded-full bg-[#3FBF9B]" aria-hidden />
              <span className="min-w-0">{textoRasgo(fuerte, true, perfil?.iguales)}</span>
            </li>
          )}
          {flojo && (
            <li className="flex min-w-0 gap-1.5 text-white/80" title={`${flojo.nombre} · percentil ${Math.round(flojo.percentil)}${base}. ${flojo.comoLeer}`}>
              <span className="mt-[5px] inline-block h-2 w-2 shrink-0 rounded-full bg-[#E8735F]" aria-hidden />
              <span className="min-w-0">{textoRasgo(flojo, false, perfil?.iguales)}</span>
            </li>
          )}
        </ul>
      )}
      {perfil?.muestraCorta && <p className="mt-2 text-[11px] text-white/50">Menos de 270′: sin perfil todavía.</p>}
      <div className={`mt-2.5 grid min-w-0 gap-1.5 ${conJugadas ? "grid-cols-3" : "grid-cols-2"}`}>
        <Link href={hrefCoding(equipoCoding, f.nombre)} title={`Cortar a ${f.nombre} en Coding`} className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-[#C8A96B]/50 px-2 text-[12px] font-semibold text-white/85 hover:bg-white/[0.06] hover:text-white">
          <Scissors size={13} aria-hidden className="shrink-0 text-[#C8A96B]" /> <span className="truncate">Cortar</span>
        </Link>
        <Link href={hrefFicha(equipo, f.nombre)} title="Su ficha en Plantillas rivales" className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-white/15 px-2 text-[12px] font-semibold text-white/80 hover:text-white">
          <UserRound size={13} aria-hidden className="shrink-0" /> <span className="truncate">Ficha</span>
        </Link>
        {conJugadas && (
          <Link href={hrefJugadas(f.nombre)} aria-label={`${rupturas!.total} ${rupturas!.total === 1 ? "jugada" : "jugadas"} de ${f.nombre} en Rompe líneas`} title={`Sus ${rupturasTexto(rupturas!.total)} en Rompe líneas, con el vídeo de Opta`} className="inline-flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-lg border border-white/15 px-2 text-[12px] font-semibold text-white/80 hover:text-white">
            {/* 27/12/2026 (los tres jueces: «21 jugad…» cortado a 390 px): por debajo de 640 px, icono y número; la palabra, a la etiqueta accesible. */}
            <Zap size={13} aria-hidden className="shrink-0" /> <span className="truncate font-mono tabular-nums">{rupturas!.total}</span><span className="hidden truncate sm:inline">{rupturas!.total === 1 ? "jugada" : "jugadas"}</span>
          </Link>
        )}
      </div>
    </article>
  );
}

/** Una fila corta del resto de la plantilla (plegado). */
function FilaResto({ f, perfil, equipo, equipoCoding, resaltada }: { f: Ficha; perfil?: PerfilWyscout; equipo: string; equipoCoding: string; resaltada: boolean }) {
  const puesto = perfil?.posicionTexto || rotuloDePuesto(f.posicion ?? "");
  return (
    <li id={`jugador-${f.clave}`} className={`flex min-w-0 scroll-mt-24 items-center gap-2 rounded-xl px-2 py-1.5 ${resaltada ? "bg-[#C8A96B]/[0.1] ring-1 ring-[#C8A96B]/50" : ""}`}>
      <Foto f={f} tam={30} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12.5px] font-semibold text-white/90">{f.nombre}</span>
        <span className="block truncate text-[11px] text-white/55">{[f.dorsal != null ? String(f.dorsal) : "", puesto, perfil ? `${miles(perfil.minutos)}′` : ""].filter(Boolean).join(" · ")}</span>
      </span>
      <Link href={hrefFicha(equipo, f.nombre)} aria-label={`Ficha de ${f.nombre}`} title="Su ficha" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-white/70 hover:text-white">
        <UserRound size={14} aria-hidden />
      </Link>
      <Link href={hrefCoding(equipoCoding, f.nombre)} aria-label={`Cortar a ${f.nombre} en Coding`} title="Cortar en Coding" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[#C8A96B]/40 text-[#C8A96B] hover:bg-white/[0.06]">
        <Scissors size={14} aria-hidden />
      </Link>
    </li>
  );
}

const ONCE = 11;

function PlantillaPorLineas({
  fichas,
  perfiles,
  equipo,
  equipoCoding,
  esProximo,
  pedida,
  titulo,
  rupturas,
}: {
  fichas: Ficha[];
  perfiles: Map<string, PerfilWyscout>;
  equipo: string;
  equipoCoding: string;
  esProximo: boolean;
  pedida: string | null;
  titulo: string;
  rupturas: Map<string, RupturasDe>;
}) {
  /* Atado al rival (25/12/2026): al cambiar de equipo no se hereda el «ver el resto» del anterior. */
  const [restoDe, setRestoDe] = useState<string | null>(null);
  const verResto = restoDe === equipo;
  const conMinutos = fichas.filter((f) => (perfiles.get(f.clave)?.minutos ?? 0) > 0).sort((a, b) => (perfiles.get(b.clave)?.minutos ?? 0) - (perfiles.get(a.clave)?.minutos ?? 0));
  /*
  | Ronda 3 (25/12/2026): los 11 eran sólo por minutos (7 defensas, 1 medio) y
  | Gori, segunda amenaza de Rompe líneas, quedaba plegado. Primero sus
  | amenazas (las mismas de Rompe líneas y Coding), después los de más
  | minutos hasta 11, sin agrupar por líneas (no es su dibujo).
  | Sin Wyscout ni amenazas, nadie va en tarjeta y la plantilla sale por líneas, abierta.
  */
  const amenazas = fichas.filter((f) => rupturas.get(f.clave)?.amenaza).sort((a, b) => rupturas.get(a.clave)!.orden - rupturas.get(b.clave)!.orden);
  const once = [...amenazas, ...conMinutos.filter((f) => !amenazas.includes(f))].slice(0, ONCE);
  const resto = fichas.filter((f) => !once.includes(f));
  const abierto = verResto || !once.length || (pedida != null && resto.some((f) => f.clave === pedida));
  const porLinea = (lista: Ficha[]) =>
    [...LINEAS, { k: null, t: "Sin puesto" } as const]
      .map((l) => ({ ...l, suyos: lista.filter((f) => lineaDe(f, perfiles.get(f.clave)) === l.k) }))
      .filter((l) => l.suyos.length);

  if (!fichas.length) return null;

  return (
    <div className="mt-4 min-w-0">
      {once.length > 0 && (
        <>
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] font-semibold text-white/80">
            {amenazas.length ? (once.length > amenazas.length ? `Sus ${amenazas.length} amenazas y los ${once.length - amenazas.length} que más juegan` : `Sus ${amenazas.length} amenazas`) : `Los ${once.length} que más juegan`}
            <span className="font-normal text-white/55">· los % son frente a los de su puesto en la categoría (Wyscout, esta temporada)</span>
            <InfoTip etiqueta="De dónde sale">
              {amenazas.length ? `Primero, sus ${amenazas.length} jugadores de más amenaza en Rompe líneas (los mismos que en Coding), con sus rupturas en sus últimos partidos con evento a evento de Opta; después, ` : ""}los de más minutos esta temporada en las descargas de Wyscout de la categoría, hasta {ONCE}. No es su once ni su dibujo. Debajo de cada uno, lo que más le separa de los de su puesto (punto fuerte, verde, por encima del 70 %; punto débil, rojo, por debajo del 30 %; con menos de 270′ no se le saca perfil). «N jugadas» abre sus rupturas en Rompe líneas; sólo sale a quien tiene alguna.
            </InfoTip>
          </p>
          <div className="mt-2 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {once.map((f) => (
              <TarjetaOnce key={f.clave} f={conDorsal(f, rupturas.get(f.clave))} perfil={perfiles.get(f.clave)} equipo={equipo} equipoCoding={equipoCoding} esProximo={esProximo} resaltada={pedida === f.clave} rupturas={rupturas.get(f.clave)} />
            ))}
          </div>
        </>
      )}
      {resto.length > 0 && (
        <div className="mt-3 min-w-0">
          {once.length > 0 ? (
            <button type="button" onClick={() => setRestoDe(verResto ? null : equipo)} aria-expanded={abierto} className="inline-flex min-h-9 items-center gap-1 text-[12px] font-semibold text-white/70 hover:text-white">
              <ChevronDown className={`h-4 w-4 transition-transform ${abierto ? "rotate-180" : ""}`} aria-hidden /> El resto de la plantilla ({resto.length})
            </button>
          ) : (
            <p className="text-[12.5px] font-semibold text-white/80">{titulo}</p>
          )}
          {abierto && (
            <div className="mt-1.5 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {porLinea(resto).map((l) => (
                <section key={l.t} className="min-w-0">
                  <h4 className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/55">
                    {l.t} · {l.suyos.length}
                  </h4>
                  <ul className="mt-1 grid min-w-0 gap-0.5">
                    {l.suyos.map((f) => (
                      <FilaResto key={f.clave} f={conDorsal(f, rupturas.get(f.clave))} perfil={perfiles.get(f.clave)} equipo={equipo} equipoCoding={equipoCoding} resaltada={pedida === f.clave} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  La mesa                                                             */
/* ------------------------------------------------------------------ */

export function MesaJugadoresRival({
  equipo,
  equipoCoding,
  esProximo,
  plantilla,
  docHudl,
  cortes,
  jugadorPedido,
}: {
  equipo: string;
  /** El nombre con el que el coding guarda a este rival (para el enlace). */
  equipoCoding: string;
  esProximo: boolean;
  plantilla: JugadorCoding[];
  docHudl: DocHudlClips | null;
  /** Los cortes del coding de ESTE rival (ya filtrados). */
  cortes: CorteCoding[];
  /** `?jugador=` de la dirección: su tarjeta se resalta y se baja a ella. */
  jugadorPedido: string;
}) {
  /* Atado al rival (25/12/2026): el «Ver seguido» abierto no pasa al equipo siguiente. */
  const [viendoDe, setViendoDe] = useState<{ equipo: string; f: Ficha } | null>(null);
  const viendo = viendoDe?.equipo === equipo ? viendoDe.f : null;
  const setViendo = (f: Ficha | null) => setViendoDe(f ? { equipo, f } : null);
  /* El perfil de Wyscout de cada uno (minutos, punto fuerte y débil): la misma lectura que Scout individual, con la copia del aparato. */
  const perfilesRival = useRivalPerfiles(equipo);
  /* Quién amenaza (ronda 3): el mismo resumen que Rompe líneas y Coding; sólo se calcula del próximo rival, del resto vale la copia del aparato. */
  const amenazas = useAmenazasRival(equipo, { baja: esProximo });

  const fichas = useMemo(() => {
    /* Un dorsal repetido en la hoja no decide nada (25/12/2026): se resuelve por nombre. */
    const repetidos = dorsalesRepetidos(plantilla);
    const fiable = plantilla.map((j) => ({ ...j, dorsal: dorsalFiable(j.dorsal, repetidos) }));
    const plant = fiable.map((j) => ({ nombres: [j.nombre], dorsal: j.dorsal ?? null }));
    const listas = Object.entries(docHudl?.listas ?? {})
      .filter(([, l]) => esDelEquipo(l, equipo) && l.clips.some((c) => c.url))
      .map(([id, l]) => ({ id, ...l }));
    const videos = Object.entries(docHudl?.videos ?? {})
      .filter(([, v]) => v.url && esDelEquipo(v, equipo))
      .map(([id, v]) => ({ id, ...v }));

    const porClave = new Map<string, Ficha>();
    for (const j of fiable) {
      porClave.set(j.id, { clave: j.id, nombre: j.nombre, dorsal: j.dorsal, posicion: j.posicion, foto: j.foto, enPlantilla: true, listas: [], videos: [], cortes: [] });
    }
    const suelta = (nombre: string, dorsal?: number) => {
      const clave = `suelto-${nombre.toLocaleLowerCase("es")}`;
      if (!porClave.has(clave)) porClave.set(clave, { clave, nombre, dorsal, enPlantilla: false, listas: [], videos: [], cortes: [] });
      return porClave.get(clave)!;
    };
    /* Sólo si casa con UNO: con dos candidatos (dorsal repetido, nombre ambiguo) va suelta. */
    const unico = (l: { nombre?: string; dorsal?: string }) => {
      const casan = fiable.filter((j) => listasDelJugador([l], { nombres: [j.nombre], dorsal: j.dorsal ?? null }, plant).length > 0);
      return casan.length === 1 ? casan[0] : undefined;
    };

    for (const l of listas) {
      const suyo = unico(l);
      (suyo ? porClave.get(suyo.id)! : suelta(l.nombre ? enNombrePropio(l.nombre) : `Dorsal ${l.dorsal}`, l.dorsal ? Number(l.dorsal) : undefined)).listas.push(l);
    }
    for (const v of videos) {
      const suyo = unico(v);
      (suyo ? porClave.get(suyo.id)! : suelta(v.nombre ? enNombrePropio(v.nombre) : `Dorsal ${v.dorsal}`, v.dorsal ? Number(v.dorsal) : undefined)).videos.push(v);
    }
    for (const c of cortes) {
      if (!c.quien) continue;
      const leido = { nombre: c.quien.nombre, ...(c.quien.dorsal != null ? { dorsal: c.quien.dorsal } : {}) };
      const porDorsal = c.quien.dorsal != null && !c.quien.deFichero && !repetidos.has(c.quien.dorsal) ? fiable.filter((j) => j.dorsal === c.quien!.dorsal) : [];
      const suyo = jugadorDePlantilla(leido, fiable) ?? (porDorsal.length === 1 ? porDorsal[0] : null);
      (suyo ? porClave.get(suyo.id)! : suelta(enNombrePropio(c.quien.nombre), c.quien.dorsal)).cortes.push(c);
    }

    const todas = [...porClave.values()].sort((a, b) => (a.dorsal ?? 99) - (b.dorsal ?? 99) || a.nombre.localeCompare(b.nombre, "es"));
    return {
      con: todas.filter((f) => f.listas.length || f.videos.length || f.cortes.length),
      sin: todas.filter((f) => f.enPlantilla && !f.listas.length && !f.videos.length && !f.cortes.length),
      repetidos: repetidos.size,
    };
  }, [cortes, docHudl, equipo, plantilla]);

  /* Cada ficha de la plantilla con su entrada de Wyscout (uno a uno, por nombre). */
  const perfiles = useMemo(() => {
    const hoja = plantilla.map((j) => ({ JUGADOR: j.nombre, k: j.id }));
    return asignaPerfiles(hoja, perfilesRival?.perfiles ?? [], (f) => f.k);
  }, [perfilesRival, plantilla]);

  /* La tarjeta del jugador del enlace: tenga vídeo o no (ronda 2). */
  const pedida = useMemo(() => {
    if (!jugadorPedido) return null;
    const todas = [...fichas.con, ...fichas.sin];
    const p = jugadorPedido.toLocaleLowerCase("es");
    return (
      todas.find((f) => f.nombre.toLocaleLowerCase("es") === p) ??
      jugadorDePlantilla(/^\d{1,2}$/.test(jugadorPedido) ? { dorsal: jugadorPedido } : { nombre: jugadorPedido }, todas) ??
      null
    );
  }, [fichas, jugadorPedido]);
  const bajado = useRef("");
  useEffect(() => {
    if (!pedida || bajado.current === pedida.clave) return;
    bajado.current = pedida.clave;
    const t = setTimeout(() => document.getElementById(`jugador-${pedida.clave}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 250);
    return () => clearTimeout(t);
  }, [pedida]);

  /* Las rupturas de cada ficha (por nombre: Opta y la hoja no comparten id). */
  const rupturas = useMemo(() => {
    const mapa = new Map<string, RupturasDe>();
    if (!amenazas) return mapa;
    const todas = [...fichas.con, ...fichas.sin];
    for (const j of amenazas.jugadas) {
      const f = casaNombre(j.nombre, todas, (x) => x.nombre);
      if (!f || mapa.has(f.clave)) continue;
      const k = amenazas.amenazas.findIndex((a) => a.jugadorId === j.id);
      const dOpta = Number(j.dorsal);
      mapa.set(f.clave, { total: j.total, partidos: amenazas.partidos, amenaza: k >= 0 ? amenazas.amenazas[k] : null, orden: k, ...(Number.isInteger(dOpta) && dOpta > 0 ? { dorsal: dOpta } : {}) });
    }
    return mapa;
  }, [amenazas, fichas]);
  const primera = amenazas?.amenazas.find((a) => a.rupturas > 0) ?? null;
  /* El titular como orden (ronda 3): «CE Europa: corta primero a F. Ribeiro (7), 21 rupturas en 4 de sus últimos 5 partidos»; nunca lo que falta. */
  const orden = primera
    ? `${equipo}: corta primero a ${nombreCorto(primera.jugador)}${primera.dorsal ? ` (${primera.dorsal})` : ""}, ${rupturasTexto(primera.rupturas)} ${basePartidos(primera.partidosCon, amenazas!.partidos)}`
    : null;

  const totalHudl = fichas.con.reduce((s, f) => s + f.listas.reduce((t, l) => t + l.clips.filter((c) => c.url).length, 0) + f.videos.length, 0);
  const totalCortes = fichas.con.reduce((s, f) => s + f.cortes.length, 0);
  const segCortes = fichas.con.reduce((s, f) => s + f.cortes.reduce((t, c) => t + segundosCorte(c), 0), 0);
  const codingDelRival = `/coding?ambito=rival&equipo=${encodeURIComponent(equipoCoding)}`;
  const cuantoHay = [
    `${fichas.con.length} ${fichas.con.length === 1 ? "jugador" : "jugadores"} con vídeo`,
    totalHudl ? `${totalHudl} de Hudl` : "",
    totalCortes ? `${totalCortes} ${totalCortes === 1 ? "corte" : "cortes"} de Coding (${mmss(segCortes)})` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const info = (
    <InfoTip etiqueta="De dónde sale cada cifra">
      Hudl: las listas y vídeos que mandas a Hudl titulados «RIVAL - JUGADOR»; se bajan cada noche o con «Pedir a Hudl» (en la mesa de Hudl, más abajo). Coding: los cortes de cada jugador en la sesión de este rival en Coding, y los clips de Hudl abiertos allí, que se reconocen por el nombre del fichero («RIVAL - JUGADOR - 01 - …»). «Ver seguido» encadena lo que el servidor puede reproducir; un corte hecho con un vídeo del portátil se ve en Coding.
      {fichas.repetidos > 0 ? ` La hoja da el mismo dorsal a más de un jugador en ${fichas.repetidos} ${fichas.repetidos === 1 ? "caso" : "casos"}: ese dorsal no se enseña y todo se resuelve por el nombre.` : ""}
    </InfoTip>
  );

  const resto = (
    <PlantillaPorLineas
      fichas={fichas.sin}
      perfiles={perfiles}
      equipo={equipo}
      equipoCoding={equipoCoding}
      esProximo={esProximo}
      pedida={pedida?.clave ?? null}
      titulo={fichas.con.length ? "El resto, por líneas" : "Sus jugadores, por líneas"}
      rupturas={rupturas}
    />
  );

  /* «Abrir Coding»: en el móvil, a todo el ancho y con su texto (ronda 3); en escritorio, en la cabecera. */
  const abrirCoding = (ancho: boolean) => (
    <Link
      href={codingDelRival}
      className={`${ancho ? "flex w-full justify-center sm:hidden" : "hidden sm:inline-flex"} min-h-10 items-center gap-1.5 rounded-lg bg-[#C8A96B] px-3 text-[13px] font-bold text-[#0B0F14] hover:brightness-110`}
    >
      <Scissors size={14} aria-hidden /> Abrir Coding con {equipo}
    </Link>
  );

  /* Sin vídeo todavía: a quién cortar y un solo camino (Coding); «Pedir a Hudl» está en el archivo de Hudl. */
  if (!fichas.con.length) {
    return (
      <Bloque
        titulo={esProximo ? "Próximo rival · a quién cortar" : "Sus jugadores · a quién cortar"}
        info={info}
        frase={orden ?? `${equipo}${esProximo ? ", próximo rival" : ""}: elige a quién cortar entre los que más juegan`}
        accion={abrirCoding(false)}
        className="mt-5"
      >
        {abrirCoding(true)}
        {resto}
      </Bloque>
    );
  }

  return (
    <>
      <Bloque
        titulo="Por jugador · Hudl y Coding"
        info={info}
        frase={orden ?? cuantoHay}
        accion={abrirCoding(false)}
        className="mt-5"
      >
        {orden && <p className="-mt-1 mb-2 text-[12.5px] text-white/60">{cuantoHay}</p>}
        <div className="mb-3">{abrirCoding(true)}</div>
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {fichas.con.map((f) => (
            <TarjetaJugador key={f.clave} f={conDorsal(f, rupturas.get(f.clave))} equipo={equipo} equipoCoding={equipoCoding} resaltada={pedida?.clave === f.clave} onVer={() => setViendo(f)} esProximo={esProximo} rupturas={rupturas.get(f.clave)} />
          ))}
        </div>
        {resto}
      </Bloque>
      {viendo && <VerSeguido titulo={`${viendo.nombre} · ${equipo}`} piezas={piezasDe(viendo)} onCerrar={() => setViendo(null)} />}
    </>
  );
}

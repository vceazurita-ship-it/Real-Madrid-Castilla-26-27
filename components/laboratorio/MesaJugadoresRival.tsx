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
 */

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ListVideo, Play, Scissors, Swords, UserRound, X } from "lucide-react";

import { Bloque, InfoTip, ORO_CP, Pastilla, ESTADO } from "@/components/ui/kit";
import { BotonPedir } from "@/components/rivals/ClipsDeHudl";
import { jugadorDePlantilla } from "@/lib/coding/jugador-de-video";
import { esDelEquipo, listasDelJugador, type DocHudlClips, type ListaConId, type VideoConId } from "@/lib/hudl-clips";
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
      <div className="w-full max-w-4xl min-w-0 overflow-hidden rounded-2xl border border-white/15 bg-[#0B0F14]" onClick={(e) => e.stopPropagation()}>
        <div className="flex min-w-0 items-center gap-2 px-3 py-2">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">{titulo}</p>
          <span className="shrink-0 font-mono text-[12px] tabular-nums text-white/60">
            {n + 1} / {piezas.length}
          </span>
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/[0.08] hover:text-white">
            <X size={16} />
          </button>
        </div>
        <video
          key={`${n}|${pieza.src}`}
          ref={video}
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
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  La tarjeta de un jugador                                            */
/* ------------------------------------------------------------------ */

function TarjetaJugador({ f, equipo, equipoCoding, resaltada, onVer }: { f: Ficha; equipo: string; equipoCoding: string; resaltada: boolean; onVer: () => void }) {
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
  const coding = `/coding?ambito=rival&equipo=${encodeURIComponent(equipoCoding)}&jugador=${encodeURIComponent(f.dorsal != null && !f.enPlantilla ? String(f.dorsal) : f.nombre)}`;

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
      </header>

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
          <Scissors size={14} aria-hidden className="text-[#C8A96B]" /> {f.cortes.length ? "Cortar más en Coding" : "Cortar en Coding"}
        </Link>
        {f.enPlantilla && (
          <>
            <Link href={qs("/scout-rival-individual")} title="Su ficha en Scout individual" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[12.5px] font-semibold text-white/80 hover:text-white">
              <UserRound size={14} aria-hidden /> Ficha
            </Link>
            <Link href={qs("/duelos")} title="Su duelo con el nuestro de enfrente" aria-label="Duelo" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-[12.5px] font-semibold text-white/80 hover:text-white">
              <Swords size={14} aria-hidden /> <span className="max-sm:sr-only">Duelo</span>
            </Link>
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
  const [viendo, setViendo] = useState<Ficha | null>(null);

  const fichas = useMemo(() => {
    const plant = plantilla.map((j) => ({ nombres: [j.nombre], dorsal: j.dorsal ?? null }));
    const listas = Object.entries(docHudl?.listas ?? {})
      .filter(([, l]) => esDelEquipo(l, equipo) && l.clips.some((c) => c.url))
      .map(([id, l]) => ({ id, ...l }));
    const videos = Object.entries(docHudl?.videos ?? {})
      .filter(([, v]) => v.url && esDelEquipo(v, equipo))
      .map(([id, v]) => ({ id, ...v }));

    const porClave = new Map<string, Ficha>();
    for (const j of plantilla) {
      porClave.set(j.id, { clave: j.id, nombre: j.nombre, dorsal: j.dorsal, posicion: j.posicion, foto: j.foto, enPlantilla: true, listas: [], videos: [], cortes: [] });
    }
    const suelta = (nombre: string, dorsal?: number) => {
      const clave = `suelto-${nombre.toLocaleLowerCase("es")}`;
      if (!porClave.has(clave)) porClave.set(clave, { clave, nombre, dorsal, enPlantilla: false, listas: [], videos: [], cortes: [] });
      return porClave.get(clave)!;
    };

    for (const l of listas) {
      const suyo = plantilla.find((j) => listasDelJugador([l], { nombres: [j.nombre], dorsal: j.dorsal ?? null }, plant).length > 0);
      (suyo ? porClave.get(suyo.id)! : suelta(l.nombre ? enNombrePropio(l.nombre) : `Dorsal ${l.dorsal}`, l.dorsal ? Number(l.dorsal) : undefined)).listas.push(l);
    }
    for (const v of videos) {
      const suyo = plantilla.find((j) => listasDelJugador([v], { nombres: [j.nombre], dorsal: j.dorsal ?? null }, plant).length > 0);
      (suyo ? porClave.get(suyo.id)! : suelta(v.nombre ? enNombrePropio(v.nombre) : `Dorsal ${v.dorsal}`, v.dorsal ? Number(v.dorsal) : undefined)).videos.push(v);
    }
    for (const c of cortes) {
      if (!c.quien) continue;
      const leido = { nombre: c.quien.nombre, ...(c.quien.dorsal != null ? { dorsal: c.quien.dorsal } : {}) };
      const suyo = jugadorDePlantilla(leido, plantilla) ?? (c.quien.dorsal != null && !c.quien.deFichero ? plantilla.find((j) => j.dorsal === c.quien!.dorsal) ?? null : null);
      (suyo ? porClave.get(suyo.id)! : suelta(enNombrePropio(c.quien.nombre), c.quien.dorsal)).cortes.push(c);
    }

    const todas = [...porClave.values()].sort((a, b) => (a.dorsal ?? 99) - (b.dorsal ?? 99) || a.nombre.localeCompare(b.nombre, "es"));
    return {
      con: todas.filter((f) => f.listas.length || f.videos.length || f.cortes.length),
      sin: todas.filter((f) => f.enPlantilla && !f.listas.length && !f.videos.length && !f.cortes.length),
    };
  }, [cortes, docHudl, equipo, plantilla]);

  /* La tarjeta del jugador del enlace. */
  const pedida = useMemo(() => {
    if (!jugadorPedido) return null;
    const p = jugadorPedido.toLocaleLowerCase("es");
    return (
      fichas.con.find((f) => f.nombre.toLocaleLowerCase("es") === p) ??
      jugadorDePlantilla(/^\d{1,2}$/.test(jugadorPedido) ? { dorsal: jugadorPedido } : { nombre: jugadorPedido }, fichas.con) ??
      null
    );
  }, [fichas.con, jugadorPedido]);
  const bajado = useRef("");
  useEffect(() => {
    if (!pedida || bajado.current === pedida.clave) return;
    bajado.current = pedida.clave;
    const t = setTimeout(() => document.getElementById(`jugador-${pedida.clave}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    return () => clearTimeout(t);
  }, [pedida]);

  const totalHudl = fichas.con.reduce((s, f) => s + f.listas.reduce((t, l) => t + l.clips.filter((c) => c.url).length, 0) + f.videos.length, 0);
  const totalCortes = fichas.con.reduce((s, f) => s + f.cortes.length, 0);
  const segCortes = fichas.con.reduce((s, f) => s + f.cortes.reduce((t, c) => t + segundosCorte(c), 0), 0);
  const codingDelRival = `/coding?ambito=rival&equipo=${encodeURIComponent(equipoCoding)}`;

  const info = (
    <InfoTip etiqueta="De dónde sale cada cifra">
      Hudl: las listas y vídeos que mandas a Hudl titulados «RIVAL - JUGADOR»; se bajan cada noche o con «Pedir a Hudl». Coding: los cortes de cada jugador en la sesión de este rival en Coding, y los clips de Hudl abiertos allí, que se reconocen por el nombre del fichero («RIVAL - JUGADOR - 01 - …»). «Ver seguido» encadena lo que el servidor puede reproducir; un corte hecho con un vídeo del portátil se ve en Coding.
    </InfoTip>
  );

  const resto =
    fichas.sin.length > 0 ? (
      <div className="mt-4 min-w-0">
        <p className="text-[12px] font-semibold text-white/70">
          {fichas.con.length ? "El resto de la plantilla, a un toque de Coding" : "Su plantilla: elige a quién cortar"}
        </p>
        <ul className="mt-2 flex min-w-0 flex-wrap gap-1.5">
          {fichas.sin.map((f) => (
            <li key={f.clave}>
              <Link
                href={`/coding?ambito=rival&equipo=${encodeURIComponent(equipoCoding)}&jugador=${encodeURIComponent(f.nombre)}`}
                title={`Cortar a ${f.nombre} en Coding${f.posicion ? ` · ${f.posicion}` : ""}`}
                className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 text-[12px] text-white/80 transition hover:border-[#C8A96B]/50 hover:text-white"
              >
                {f.dorsal != null && <span className="font-mono tabular-nums text-white/50">{f.dorsal}</span>}
                <span className="truncate">{f.nombre}</span>
                <Scissors size={12} aria-hidden className="shrink-0 text-[#C8A96B]" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  /* Sin nada todavía: el estado vacío con los dos caminos. */
  if (!fichas.con.length) {
    return (
      <Bloque
        titulo={esProximo ? "Próximo rival" : "Sus jugadores"}
        info={info}
        frase={`${equipo}${esProximo ? " · próximo rival" : ""}. Corta a sus jugadores en Coding o trae sus listas de Hudl.`}
        className="mt-5"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Link href={codingDelRival} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#C8A96B] px-3.5 text-[13px] font-bold text-[#0B0F14] hover:brightness-110">
            <Scissors size={15} aria-hidden /> Abrir Coding con {equipo}
          </Link>
          <BotonPedir faltan={0} />
          <span className="text-[12px] text-white/55">En Hudl, una lista por jugador titulada «{equipo.toLocaleUpperCase("es")} - JUGADOR».</span>
        </div>
        {resto}
      </Bloque>
    );
  }

  return (
    <>
      <Bloque
        titulo="Por jugador · Hudl y Coding"
        info={info}
        frase={[
          `${fichas.con.length} ${fichas.con.length === 1 ? "jugador" : "jugadores"} con vídeo`,
          totalHudl ? `${totalHudl} de Hudl` : "",
          totalCortes ? `${totalCortes} ${totalCortes === 1 ? "corte" : "cortes"} de Coding (${mmss(segCortes)})` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        accion={
          <>
            <Link href={codingDelRival} title={`Abrir Coding con ${equipo}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#C8A96B]/50 px-2.5 text-[12px] font-semibold text-white/85 hover:text-white">
              <ListVideo size={14} aria-hidden className="text-[#C8A96B]" /> <span className="max-sm:sr-only">Coding</span>
            </Link>
            <BotonPedir faltan={0} />
          </>
        }
        className="mt-5"
      >
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {fichas.con.map((f) => (
            <TarjetaJugador key={f.clave} f={f} equipo={equipo} equipoCoding={equipoCoding} resaltada={pedida?.clave === f.clave} onVer={() => setViendo(f)} />
          ))}
        </div>
        {resto}
      </Bloque>
      {viendo && <VerSeguido titulo={`${viendo.nombre} · ${equipo}`} piezas={piezasDe(viendo)} onCerrar={() => setViendo(null)} />}
    </>
  );
}

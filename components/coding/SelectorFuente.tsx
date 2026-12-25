"use client";

/**
 * De dónde sale el vídeo del partido.
 *
 * Un partido de noventa minutos son varios gigas, así que la vía obvia —subir
 * el fichero desde el navegador— no existe aquí. Hay tres caminos, y la
 * pantalla dice de cada uno qué permite hacer, porque la diferencia es
 * importante:
 *
 * - **De la carpeta de partidos** de la máquina donde corre la app: se
 *   reproduce por trozos y ffmpeg corta sobre el mismo fichero. Es el camino
 *   completo.
 * - **De un enlace** (el bucket de Supabase, un vídeo con dirección directa):
 *   igual de completo, y ffmpeg puede cortarlo desde donde esté la app.
 * - **Del ordenador**, abriendo el fichero: se codifica y **se monta el vídeo
 *   aquí mismo**, en el navegador (`lib/coding/navegador.ts`). No se sube
 *   nada, no hace falta servidor y funciona igual con la app desplegada. Es
 *   el camino de quien tiene el partido en su portátil, que es lo normal.
 *
 * Por eso el fichero abierto viaja hacia arriba junto con la fuente: la
 * pantalla lo guarda para montar los vídeos después sin volver a pedirlo.
 *
 * ---
 *
 * **Se pueden abrir varios de una vez.** Un partido llega casi siempre partido
 * —cada parte en un fichero, y a veces la cámara táctica aparte—, y hasta
 * ahora había que elegir uno, codificarlo, y elegir el otro encima: la línea
 * de tiempo se quedaba con los cortes del primero mezclados con los minutos
 * del segundo. Ahora la sesión guarda una LISTA de vídeos, cada clip se queda
 * con el suyo y se pasa de uno a otro con un toque. Por eso lo que sale de
 * aquí es siempre una lista, aunque traiga un elemento.
 *
 * ---
 *
 * **Ronda 2 de los jueces (25/12/2026).** Con un rival elegido, sus partidos
 * de la carpeta salen como TARJETAS (contrario, jornada y resultado, leídos
 * del nombre del fichero) y el más reciente arriba, «Su último partido», a un
 * toque. Hay una cuarta fuente, **las listas de Hudl del rival**
 * (`hudl:clips-rival`, lib/hudl-clips.ts → `listasDelEquipo`): cada lista se
 * abre entera como vídeos sueltos por su dirección de la web, sin bajar el
 * .zip; el documento sólo se lee al desplegarla. Y el enlace va el último: en
 * el móvil, primero el vídeo.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, FolderOpen, Layers, Link2, ListVideo, Play, RefreshCw, Upload } from "lucide-react";

import { Button } from "@/components/abp/ui";
import type { FuenteVideo } from "@/lib/coding/modelo";
import { NotaPlegable } from "@/components/coding/piezas";
import { claveClub } from "@/lib/rivals/mismoClub";
import { useDocHudl } from "@/components/rivals/ClipsDeHudl";
import { listasDelEquipo, nombreDelClip } from "@/lib/hudl-clips";
import { nombreDeLista } from "@/lib/hudl-montaje";

type VideoDePartido = {
  ruta: string;
  nombre: string;
  tamano: number;
  modificado: string;
};

type Carpeta = {
  carpeta: string;
  existe: boolean;
  ffmpeg: boolean;
  videos: VideoDePartido[];
};

/* Con coma decimal, como el resto de la app: «4,51 GB» (19/10/2026). */
const gigas = (bytes: number) =>
  `${(bytes / 1024 ** 3).toLocaleString("es-ES", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} GB`;

/** Un vídeo listo para abrir: qué es, con qué se reproduce y de dónde salió. */
export type VideoElegido = {
  fuente: FuenteVideo;
  /** Con qué `src` se reproduce. */
  src: string;
  /** El fichero del disco, sólo en el camino «del ordenador». */
  fichero?: File;
};

/**
 * Cómo se llama el vídeo de un enlace.
 *
 * Dos cosas que estaban mal en una línea:
 *
 * - `decodeURIComponent` **revienta** con un `%` suelto —`URIError`— y eso
 *   ocurre de verdad: basta pegar una URL con un «100%» en el nombre. La
 *   excepción salía dentro del `onClick`, así que el botón no hacía nada y no
 *   se decía por qué.
 * - Cortando por «/» a pelo, la última pieza de una URL firmada se lleva TODA
 *   la cadena de consulta: el vídeo se llamaba
 *   `partido.mp4?X-Amz-Signature=…` y, como la sesión identifica los vídeos por
 *   el nombre, el mismo partido con otra firma era otro vídeo.
 */
function nombreDeEnlace(url: string) {
  let camino = url;

  try {
    camino = new URL(url).pathname;
  } catch {
    /* Sin protocolo no es una URL: se corta a mano y ya. */
    camino = url.split("?")[0].split("#")[0];
  }

  const ultimo = camino.split("/").filter(Boolean).pop() ?? "partido";

  try {
    return decodeURIComponent(ultimo) || "partido";
  } catch {
    return ultimo || "partido";
  }
}

/*
| 16/11/2026 (fútbol): la carpeta sólo enseña los vídeos del equipo elegido.
| Con Real Murcia salía un «Villarreal B - CD Teruel». Se cruza por las
| palabras del nombre sin siglas (claveClub): «Real Murcia» → «murcia».
*/
function esDelEquipo(nombreVideo: string, equipo: string) {
  const palabras = claveClub(equipo)
    .split(" ")
    .filter((palabra) => palabra.length >= 4);

  if (palabras.length === 0) return true;

  const video = ` ${claveClub(nombreVideo)} `;

  return palabras.some((palabra) => video.includes(palabra));
}

/** 05/12/2026 (jueces, marketing): el nombre de la carpeta, como se escribe («videos» → «Vídeos», «tactica» → «Táctica»). */
function rotuloCarpeta(nombre: string) {
  const fijo: Record<string, string> = { videos: "Vídeos", tactica: "Táctica", tacticas: "Tácticas" };
  const t = nombre.trim();
  return fijo[t.toLowerCase()] ?? (t ? t[0].toUpperCase() + t.slice(1) : t);
}

/*
| Lo que dice el nombre del fichero de un partido (25/12/2026): la jornada
| («J17»), el resultado («2-1», nunca una fecha) y el contrario (la parte del
| nombre que no es el equipo elegido). Si no se lee, el nombre tal cual.
*/
type FichaVideo = { titulo: string; jornada: number | null; resultado: string };
function fichaDeVideo(nombre: string, equipo?: string): FichaVideo {
  const base = nombre.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[_]+/g, " ");
  const j = base.match(/\bJ(?:ornada)?\s?(\d{1,2})\b/i);
  const r = base.match(/(?<![\d-])(\d{1,2})\s?[-–]\s?(\d{1,2})(?![\d-])/);
  const limpio = base
    .replace(/\b\d{4}[-.]\d{2}[-.]\d{2}\b/g, " ")
    .replace(/\bJ(?:ornada)?\s?\d{1,2}\b/gi, " ")
    .replace(r?.[0] ?? "\u0000", " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[-–·\s]+|[-–·\s]+$/g, "");
  const partes = limpio.split(/\s+(?:-|–|vs\.?|v)\s+/i).map((t) => t.trim()).filter(Boolean);
  const contrario = equipo && partes.length === 2 ? partes.find((t) => !esDelEquipo(t, equipo)) : undefined;
  return {
    titulo: contrario && partes.some((t) => esDelEquipo(t, equipo!)) ? `vs ${contrario}` : limpio || nombre,
    jornada: j ? Number(j[1]) : null,
    resultado: r ? `${r[1]}-${r[2]}` : "",
  };
}

/** Las listas de Hudl del rival, para abrir sus clips como vídeos (sin bajar el .zip). */
function ListasHudlDelRival({ equipo, onElegir }: { equipo: string; onElegir: (elegidos: VideoElegido[]) => void }) {
  const doc = useDocHudl();
  const listas = listasDelEquipo(doc, equipo).filter((l) => l.clips.some((c) => c.url));
  if (!doc) return <p className="text-[11.5px] text-white/55">Leyendo las listas de Hudl…</p>;
  if (!listas.length)
    return (
      <p className="text-[11.5px] leading-relaxed text-white/55">
        De {equipo} no hay listas de Hudl bajadas. En Hudl, una lista por jugador titulada «{equipo.toLocaleUpperCase("es")} - JUGADOR»; se bajan cada noche.
      </p>
    );
  return (
    <ul className="grid min-w-0 gap-1.5 sm:grid-cols-2">
      {listas.map((l) => {
        const clips = l.clips.filter((c) => c.url);
        return (
          <li key={l.id} className="min-w-0">
            <button
              type="button"
              onClick={() => {
                const absoluta = (u: string) => (/^https?:\/\//i.test(u) ? u : `${window.location.origin}${u.startsWith("/") ? "" : "/"}${u}`);
                onElegir(
                  clips.map((c, i) => {
                    const url = absoluta(c.url);
                    /* El nombre «RIVAL - JUGADOR - 01 - …» ata cada corte a su jugador (lib/coding/jugador-de-video). */
                    return { fuente: { tipo: "url" as const, url, nombre: nombreDelClip(l, c, i + 1) }, src: url };
                  }),
                );
              }}
              title={`Abrir los ${clips.length} clips de «${l.titulo}» en esta sesión`}
              className="flex w-full min-w-0 items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-left hover:border-white/25"
            >
              <ListVideo size={15} aria-hidden className="shrink-0 text-[#C8A96B]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12.5px] font-semibold text-white/90">{nombreDeLista(l) || l.titulo}</span>
                <span className="block truncate text-[11px] text-white/55">«{l.titulo}»</span>
              </span>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-white/60">{clips.length} clips</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function SelectorFuente({
  fuente,
  videos,
  equipo,
  onElegir,
}: {
  fuente: FuenteVideo | null;
  /** Los que ya están en la sesión, para no ofrecerlos como novedad. */
  videos?: FuenteVideo[];
  /** El rival elegido: la carpeta enseña sólo sus vídeos (los demás, plegados). */
  equipo?: string;
  /** Los vídeos elegidos. El primero es el que se pone delante. */
  onElegir: (elegidos: VideoElegido[]) => void;
}) {
  const [carpetaEntera, setCarpeta] = useState<Carpeta | null>(null);
  const [verOtros, setVerOtros] = useState(false);
  const [verHudl, setVerHudl] = useState(false);

  /* Los de otros equipos se quedan fuera hasta que se pidan. */
  const otros =
    carpetaEntera && equipo
      ? carpetaEntera.videos.filter((video) => !esDelEquipo(video.nombre, equipo)).length
      : 0;
  const carpeta =
    carpetaEntera && equipo && !verOtros
      ? { ...carpetaEntera, videos: carpetaEntera.videos.filter((video) => esDelEquipo(video.nombre, equipo)) }
      : carpetaEntera;
  const sinNadaDelEquipo = Boolean(equipo) && !verOtros && carpeta !== null && carpeta.videos.length === 0 && otros > 0;
  const [cargando, setCargando] = useState(true);
  const [enlace, setEnlace] = useState("");

  /* Se admiten varias direcciones pegadas de golpe, una por línea. */
  const enlaces = enlace
    .split(/[\s\n]+/)
    .map((trozo) => trozo.trim())
    .filter((trozo) => /^https?:\/\//i.test(trozo));

  /* Se sube uno para releer la carpeta: el botón no llama al efecto, lo pide. */
  const [relectura, setRelectura] = useState(0);

  const entrada = useRef<HTMLInputElement>(null);

  /* Los que ya están abiertos, para marcarlos en la lista de la carpeta. */
  const yaEstan = new Set((videos ?? []).map((video) => video.nombre));

  useEffect(() => {
    let vivo = true;

    fetch("/api/coding/videos", { cache: "no-store" })
      .then((respuesta) => respuesta.json())
      .then((datos) => {
        if (!vivo) return;

        setCarpeta(
          datos?.ok
            ? {
                carpeta: datos.carpeta,
                existe: datos.existe,
                ffmpeg: datos.ffmpeg,
                videos: datos.videos ?? [],
              }
            : null,
        );

        setCargando(false);
      })
      .catch(() => {
        if (!vivo) return;

        setCarpeta(null);
        setCargando(false);
      });

    return () => {
      vivo = false;
    };
  }, [relectura]);

  const lee = useCallback(() => {
    setCargando(true);
    setRelectura((vuelta) => vuelta + 1);
  }, []);

  /* Sus partidos de la carpeta como tarjetas, el último primero (por jornada; si no, por fecha del fichero). */
  const fichas = (carpeta?.videos ?? [])
    .map((video) => ({ video, ficha: fichaDeVideo(video.nombre, equipo && !verOtros ? equipo : undefined) }))
    .sort((a, b) => (b.ficha.jornada ?? -1) - (a.ficha.jornada ?? -1) || String(b.video.modificado).localeCompare(String(a.video.modificado)));
  const ultimo = equipo && !verOtros ? (fichas[0] ?? null) : null;
  const resto = ultimo ? fichas.slice(1) : fichas;
  const abre = (video: VideoDePartido) =>
    onElegir([
      {
        fuente: { tipo: "archivo", ruta: video.ruta, nombre: video.nombre },
        src: `/api/coding/video?ruta=${encodeURIComponent(video.ruta)}`,
      },
    ]);

  return (
    <div className="min-w-0 space-y-4">
      {/* ------------------------- LA CARPETA ------------------------- */}

      {sinNadaDelEquipo ? (
        /* Ronda 3 (25/12/2026): sin nombrar lo que falta; sólo un enlace discreto a los demás. */
        <button type="button" onClick={() => setVerOtros(true)} className="inline-flex min-h-9 items-center gap-1.5 text-[12px] font-semibold text-white/65 underline decoration-white/25 underline-offset-2 hover:text-white">
          <FolderOpen size={13} className="shrink-0 text-[#C8A96B]" aria-hidden />
          Partidos de otros equipos ({otros})
        </button>
      ) : (
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-white/55">
            <FolderOpen size={13} className="text-[#C8A96B]" />
            {equipo && !verOtros ? `Sus partidos en la carpeta (${carpeta?.videos.length ?? 0})` : "Carpeta de partidos"}
          </p>

          <span className="flex flex-wrap items-center gap-2">
            {(carpeta?.videos.length ?? 0) > 1 && (
              <Button
                icon={Layers}
                onClick={() =>
                  onElegir(
                    (carpeta?.videos ?? []).map((video) => ({
                      fuente: {
                        tipo: "archivo" as const,
                        ruta: video.ruta,
                        nombre: video.nombre,
                      },
                      src: `/api/coding/video?ruta=${encodeURIComponent(video.ruta)}`,
                    })),
                  )
                }
                title="Abrir todos los vídeos de la carpeta en esta sesión"
              >
                Abrir los {carpeta?.videos.length}
              </Button>
            )}

            <Button icon={RefreshCw} onClick={lee} disabled={cargando}>
              {cargando ? "Leyendo…" : "Actualizar"}
            </Button>
          </span>
        </div>

        {carpeta && !carpeta.existe && (
          <p className="mb-2 break-all text-[11px] text-white/50" title={carpeta.carpeta}>
            {rotuloCarpeta(carpeta.carpeta.split(/[\\/]+/).filter(Boolean).pop() ?? carpeta.carpeta)} · todavía no existe: créala y deja ahí los partidos
          </p>
        )}

        {/* Su último partido, a un toque (como «Su último partido» de la portada, pero cortable). */}
        {ultimo && (
          <button
            type="button"
            onClick={() => abre(ultimo.video)}
            title={`Abrir ${ultimo.video.nombre}`}
            className={`mb-2 flex w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
              fuente?.tipo === "archivo" && fuente.ruta === ultimo.video.ruta ? "border-[#C8A96B]/60 bg-[#C8A96B]/[0.1]" : "border-[#C8A96B]/45 bg-[#C8A96B]/[0.06] hover:bg-[#C8A96B]/[0.12]"
            }`}
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#C8A96B] text-[#0B0F14]" aria-hidden>
              <Play size={15} className="ml-0.5" fill="currentColor" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/60">
                Su último partido en la carpeta{ultimo.ficha.jornada != null ? ` · J${ultimo.ficha.jornada}` : ""}
              </span>
              <span className="block truncate text-[14px] font-semibold text-white">
                {ultimo.ficha.titulo}
                {ultimo.ficha.resultado ? <span className="ml-2 font-mono tabular-nums text-white/80">{ultimo.ficha.resultado}</span> : null}
              </span>
            </span>
            <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-white/55">{gigas(ultimo.video.tamano)}</span>
          </button>
        )}

        {resto.length > 0 ? (
          <ul className="grid max-h-72 min-w-0 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
            {resto.map(({ video, ficha }) => {
              const activo =
                fuente?.tipo === "archivo" && fuente.ruta === video.ruta;

              return (
                <li key={video.ruta} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => abre(video)}
                    title={video.nombre}
                    className={`flex w-full min-w-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                      activo
                        ? "border-[#C8A96B]/60 bg-[#C8A96B]/[0.08]"
                        : "border-white/10 bg-white/[0.02] hover:border-white/25"
                    }`}
                  >
                    {ficha.jornada != null && (
                      <span className="shrink-0 rounded-md border border-white/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white/80">J{ficha.jornada}</span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] font-semibold text-white/90">{ficha.titulo}</span>
                      <span className="block truncate text-[10.5px] text-white/50">
                        {[ficha.resultado, rotuloCarpeta(video.ruta.split(/[\\/]+/).slice(-2, -1)[0] ?? ""), gigas(video.tamano)].filter(Boolean).join(" · ")}
                      </span>
                    </span>

                    {yaEstan.has(video.nombre) && !activo && (
                      <span
                        className="shrink-0 text-[#C8A96B]"
                        title="Ya está abierto en esta sesión"
                      >
                        <Check size={12} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          !cargando && !ultimo && (
            <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-[11px] leading-relaxed text-white/50">
              No hay vídeos en la carpeta. Deja ahí el partido —o apunta a otra
              con <code className="text-white/60">CODING_VIDEOS_DIR</code>— y
              pulsa Actualizar.
            </p>
          )
        )}

        {equipo && otros > 0 && (
          <button
            type="button"
            onClick={() => setVerOtros((valor) => !valor)}
            className="mt-1.5 text-[11px] text-white/55 underline-offset-4 transition hover:text-white hover:underline"
          >
            {verOtros ? `Sólo los de ${equipo}` : `Ver también ${otros === 1 ? "el de otro equipo" : `los ${otros} de otros equipos`}`}
          </button>
        )}

        {carpeta && !carpeta.ffmpeg && (
          <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/[0.07] px-3 py-2 text-[11px] leading-relaxed text-white/75">
            En este servidor no está el motor de vídeo: se puede codificar y
            guardar, pero no cortar el vídeo.
          </p>
        )}
      </div>
      )}

      {/* ------------------- LAS LISTAS DE HUDL DEL RIVAL ------------------- */}

      {equipo && (
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => setVerHudl((v) => !v)}
            aria-expanded={verHudl}
            className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-white/55 hover:text-white"
          >
            <ListVideo size={13} className="text-[#C8A96B]" />
            Listas de Hudl de {equipo}
            <ChevronDown size={13} className={`transition-transform ${verHudl ? "rotate-180" : ""}`} aria-hidden />
          </button>
          {/* Se monta al abrirla: así el documento de Hudl no se lee si no se pide. */}
          {verHudl && <ListasHudlDelRival equipo={equipo} onElegir={onElegir} />}
        </div>
      )}

      {/* ------------------------ DEL ORDENADOR ----------------------- */}

      <div className="min-w-0">
        <p className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-white/55">
          <Upload size={13} className="text-[#C8A96B]" />
          Del ordenador
        </p>

        <Button icon={Upload} onClick={() => entrada.current?.click()}>
          Abrir ficheros
        </Button>

        <input
          ref={entrada}
          type="file"
          accept="video/*"
          /* Varios de una vez: las dos partes de un partido se abren juntas. */
          multiple
          className="hidden"
          onChange={(evento) => {
            const ficheros = [...(evento.target.files ?? [])];

            if (ficheros.length === 0) return;

            onElegir(
              ficheros.map((fichero) => ({
                fuente: { tipo: "local" as const, nombre: fichero.name },
                src: URL.createObjectURL(fichero),
                fichero,
              })),
            );

            evento.target.value = "";
          }}
        />

        <NotaPlegable className="mt-1.5 text-white/50" resumen="Se pueden abrir varios a la vez. No se sube nada: el navegador los lee del disco.">
          Las dos partes, la cámara táctica: quedan todos en la sesión y se
          pasa de uno a otro con un toque, cada uno con sus cortes. Se
          codifica y se montan los vídeos aquí mismo, así que funciona igual
          con la app abierta desde internet. Al recargar hay que volver a
          abrirlos: el navegador no guarda el permiso.
        </NotaPlegable>
      </div>

      {/* -------------------------- EL ENLACE (el último: en el móvil, primero el vídeo) ------------------------- */}

      <div className="min-w-0">
        <p className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-white/55">
          <Link2 size={13} className="text-[#C8A96B]" />
          Desde un enlace
        </p>

        <div className="flex flex-wrap gap-2">
          <input
            value={enlace}
            onChange={(evento) => setEnlace(evento.target.value)}
            placeholder="https://…/partido.mp4"
            aria-label="Enlace directo al vídeo"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/40 focus:border-[#C8A96B]/50"
          />

          <Button
            tone="primary"
            disabled={enlaces.length === 0}
            onClick={() => {
              onElegir(
                enlaces.map((url) => ({
                  fuente: {
                    tipo: "url" as const,
                    url,
                    nombre: nombreDeEnlace(url),
                  },
                  src: url,
                })),
              );

              setEnlace("");
            }}
          >
            {enlaces.length > 1 ? `Usar los ${enlaces.length}` : "Usar el enlace"}
          </Button>
        </div>

        <NotaPlegable className="mt-1.5 text-white/50" resumen="Tiene que ser el vídeo en sí, no la página que lo enseña.">
          Una URL de YouTube o de HUDL no se puede reproducir ni cortar desde
          aquí. Se pueden pegar varias de una vez, una por línea.
        </NotaPlegable>
      </div>
    </div>
  );
}

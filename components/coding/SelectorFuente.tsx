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
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, FolderOpen, Layers, Link2, RefreshCw, Upload } from "lucide-react";

import { Button } from "@/components/abp/ui";
import type { FuenteVideo } from "@/lib/coding/modelo";
import { NotaPlegable } from "@/components/coding/piezas";
import { claveClub } from "@/lib/rivals/mismoClub";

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

  return (
    <div className="min-w-0 space-y-4">
      {/* ------------------------- LA CARPETA ------------------------- */}

      {/* 16/11/2026 (expertos, ronda 18): sin vídeos suyos en la carpeta, lo que
          sí hay a un toque (sus goles y cómo le marcan, en vídeo) y, aparte,
          la carpeta entera; antes era «no tiene vídeos · ver el de otro equipo». */}
      {sinNadaDelEquipo ? (
        /* 17/11/2026 (ronda 19, fútbol y marketing): sus goles y cómo le marcan
           salían tres veces; quedan sólo en «A un toque», bajo el marcador. */
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-[12px]">
          <button
            type="button"
            onClick={() => setVerOtros(true)}
            className="inline-flex items-center gap-1.5 text-[11px] text-white/55 underline-offset-4 transition hover:text-white hover:underline"
          >
            <FolderOpen size={13} className="shrink-0 text-[#C8A96B]" />
            Carpeta de partidos ({otros})
          </button>
        </div>
      ) : (
      <div className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-white/35">
            <FolderOpen size={13} className="text-[#C8A96B]" />
            Carpeta de partidos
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

        {carpeta && (
          <p className="mb-2 break-all text-[10px] text-white/25" title={carpeta.carpeta}>
            {rotuloCarpeta(carpeta.carpeta.split(/[\\/]+/).filter(Boolean).pop() ?? carpeta.carpeta)}
            {!carpeta.existe && " · todavía no existe: créala y deja ahí los partidos"}
          </p>
        )}

        {carpeta && carpeta.videos.length > 0 ? (
          <ul className="max-h-56 space-y-1 overflow-y-auto pr-1">
            {carpeta.videos.map((video) => {
              const activo =
                fuente?.tipo === "archivo" && fuente.ruta === video.ruta;

              return (
                <li key={video.ruta}>
                  <button
                    type="button"
                    onClick={() =>
                      onElegir([
                        {
                          fuente: {
                            tipo: "archivo",
                            ruta: video.ruta,
                            nombre: video.nombre,
                          },
                          src: `/api/coding/video?ruta=${encodeURIComponent(video.ruta)}`,
                        },
                      ])
                    }
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition ${
                      activo
                        ? "border-[#C8A96B]/60 bg-[#C8A96B]/[0.08]"
                        : "border-white/10 bg-white/[0.02] hover:border-white/25"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-all text-[12px] text-white/80" title={video.nombre}>
                        {video.nombre}
                      </span>

                      <span className="block text-[10px] text-white/30 [overflow-wrap:anywhere]" title={video.ruta}>
                        {rotuloCarpeta(video.ruta.split(/[\\/]+/).slice(-2, -1)[0] ?? "")}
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

                    <span className="shrink-0 text-[10px] tabular-nums text-white/30">
                      {gigas(video.tamano)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          !cargando && (
            <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-center text-[11px] leading-relaxed text-white/30">
              No hay vídeos en la carpeta. Deja ahí el partido —o apunta a otra
              con <code className="text-white/50">CODING_VIDEOS_DIR</code>— y
              pulsa Actualizar.
            </p>
          )
        )}

        {equipo && otros > 0 && (
          <button
            type="button"
            onClick={() => setVerOtros((valor) => !valor)}
            className="mt-1.5 text-[11px] text-white/50 underline-offset-4 transition hover:text-white hover:underline"
          >
            {verOtros ? `Sólo los de ${equipo}` : `Ver también ${otros === 1 ? "el de otro equipo" : `los ${otros} de otros equipos`}`}
          </button>
        )}

        {carpeta && !carpeta.ffmpeg && (
          <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/[0.07] px-3 py-2 text-[11px] leading-relaxed text-amber-200/80">
            En este servidor no está el motor de vídeo: se puede codificar y
            guardar, pero no cortar el vídeo.
          </p>
        )}
      </div>
      )}

      {/* -------------------------- EL ENLACE ------------------------- */}

      <div className="min-w-0">
        <p className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-white/35">
          <Link2 size={13} className="text-[#C8A96B]" />
          Desde un enlace
        </p>

        <div className="flex flex-wrap gap-2">
          <input
            value={enlace}
            onChange={(evento) => setEnlace(evento.target.value)}
            placeholder="https://…/partido.mp4"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-[#C8A96B]/50"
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

        <NotaPlegable className="mt-1.5 text-white/40" resumen="Tiene que ser el vídeo en sí, no la página que lo enseña.">
          Una URL de YouTube o de HUDL no se puede reproducir ni cortar desde
          aquí. Se pueden pegar varias de una vez, una por línea.
        </NotaPlegable>
      </div>

      {/* ------------------------ DEL ORDENADOR ----------------------- */}

      <div className="min-w-0">
        <p className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-white/35">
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

        <NotaPlegable className="mt-1.5 text-white/40" resumen="Se pueden abrir varios a la vez. No se sube nada: el navegador los lee del disco.">
          Las dos partes, la cámara táctica: quedan todos en la sesión y se
          pasa de uno a otro con un toque, cada uno con sus cortes. Se
          codifica y se montan los vídeos aquí mismo, así que funciona igual
          con la app abierta desde internet. Al recargar hay que volver a
          abrirlos: el navegador no guarda el permiso.
        </NotaPlegable>
      </div>
    </div>
  );
}

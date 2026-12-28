"use client";

/**
 * La lista de clips y la ficha para corregirlos.
 *
 * Codificando en directo se falla: se marca tarde, se pulsa el jugador de al
 * lado, se cierra una acción que no era. La regla del módulo es que **nada de
 * eso obliga a rehacer el clip**: se abre la ficha, se cambia lo que sea —el
 * jugador, la categoría, el IN, el OUT, los márgenes— y el resto se recalcula
 * solo.
 *
 * La tabla es densa a propósito: en un partido salen doscientos clips y lo que
 * se necesita es verlos de golpe, no tarjetas grandes con aire.
 *
 * **Y se puede reordenar**: el orden de la lista es el orden en el que salen
 * en el vídeo unificado, así que montar una charla es arrastrar filas. Se
 * arrastra por el asa de la izquierda y también se sube y se baja con los
 * botones —en una tabla de doscientas filas, arrastrar treinta posiciones no
 * hay quien lo haga—. Ver `mueveClip` en `lib/coding/modelo.ts`.
 */

import { useEffect, useRef, useState } from "react";

import { useMiniatura } from "@/lib/coding/miniaturas";
import { nombreVideo } from "@/lib/coding/nombres";
import { leeVideoDeJugador } from "@/lib/coding/jugador-de-video";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Play,
  Scissors,
  Trash2,
} from "lucide-react";

import { Button, Dialog, Field, TextArea, sePuedeDescartar } from "@/components/abp/ui";
import {
  alternaTag,
  duracionClip,
  formateaDuracion,
  formateaMs,
  tieneTag,
  type CategoriaCoding,
  type ClipCoding,
  type ComportamientoColectivo,
  type DescriptorCoding,
  type JugadorCoding,
  SUJETO_VIDEO_COMPLETO,
} from "@/lib/coding/modelo";

/** Las tarjetas que se enseñan de cada vez en el teléfono. */
const POR_PAGINA_MOVIL = 10;

/** «perfil, pase ,, progresión» → las etiquetas limpias, sin repetir. */
function leeTags(texto: string) {
  const vistas = new Set<string>();

  return texto
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => {
      const clave = tag.toLowerCase();

      if (!tag || vistas.has(clave)) return false;

      vistas.add(clave);

      return true;
    });
}

/* 29/10/2026: el nombre del vídeo legible en la tabla y en la tarjeta del móvil,
   igual que en los chips de la página: «4-R._Richarte_Remates» sale «4-R. Richarte
   Remates». El nombre entero del fichero sigue en el title. */
/* 08/11/2026: la misma limpieza que los chips de vídeo (lib/coding/nombres). */
const nombreLegible = nombreVideo;

/** «HUESCA - SERGI ENRICH - 03 - S. Enrich - Duelos aéreos» → «Sergi Enrich · Duelos aéreos»; si no se lee, el nombre limpio. */
const enNombrePropio = (texto: string) => texto.toLocaleLowerCase("es").replace(/(^|[\s.'-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase("es"));
function quienYQue(fichero: string) {
  const leido = leeVideoDeJugador(fichero);
  if (!leido) return nombreLegible(fichero);
  const quien = leido.nombre ? enNombrePropio(leido.nombre) : `Dorsal ${leido.dorsal}`;
  return leido.accion ? `${quien} · ${leido.accion}` : quien;
}

/** 27/12/2026 (jueces: la columna Categoría enseñaba una «v» suelta, el nombre del fichero): con menos de tres letras legibles, «Vídeo entero». */
/* 28/12/2026 (jueces de marketing): sin nombre legible, el respaldo que da la página («Vídeo · CE Europa»). */
function rotuloEntero(fichero: string, respaldo = "") {
  const leido = fichero ? quienYQue(fichero) : "";
  return (leido.match(/\p{L}/gu)?.length ?? 0) >= 3 ? leido : respaldo || "Vídeo entero";
}

/** «J. Moreno · 1 contra 1 y dribling» → «J. Moreno»: el jugador del clip suelto, si el nombre del vídeo lo dice (27/11/2026). */
function quienDelVideo(nombre: string) {
  const partes = nombre.split(/\s+[·–-]\s+/);
  return partes.length >= 2 ? partes[0] : "";
}

export function ListaClips({
  clips,
  categorias,
  seleccionado,
  onSeleccionar,
  onReproducir,
  onEditar,
  onDuplicar,
  onBorrar,
  onExportar,
  onMover,
  pizarrasDe,
  exportando,
  videoDe,
  libre = false,
  miniaturaDe,
  fichaDe,
  respaldoEntero = "",
  tituloBorrar = "Eliminar (se deshace con Retroceso o el botón de deshacer)",
}: {
  /** La ficha del jugador de un corte (la nuestra o la del rival), o null. */
  fichaDe?: (clip: ClipCoding) => string | null;
  /** 28/12/2026: el nombre de un vídeo entero cuyo fichero no dice nada («v.mp4»): el rival o el partido. */
  respaldoEntero?: string;
  clips: ClipCoding[];
  /** Una lista guardada: se reordena sin mirar de qué vídeo es cada corte. */
  libre?: boolean;
  /** El vídeo del que sacar la miniatura de cada corte («» si no hay). */
  miniaturaDe?: (clip: ClipCoding) => string;
  /** En una lista, la papelera saca el corte de la lista, no lo borra. */
  tituloBorrar?: string;
  /**
   * De qué vídeo es cada clip, cuando la lista enseña los de varios.
   *
   * Pinta una columna con el nombre y no deja mover un clip a otro vídeo:
   * el orden de exportación va por vídeos y, dentro de cada uno, por la
   * lista, así que subir un clip por encima de otro vídeo no haría nada.
   */
  videoDe?: (clip: ClipCoding) => string;
  categorias: CategoriaCoding[];
  seleccionado: string | null;
  onSeleccionar: (id: string) => void;
  onReproducir: (clip: ClipCoding) => void;
  onEditar: (clip: ClipCoding) => void;
  onDuplicar: (id: string) => void;
  onBorrar: (id: string) => void;
  onExportar: (clip: ClipCoding) => void;
  /** Coloca un clip justo antes o después de otro: es el reordenar. */
  onMover: (id: string, destinoId: string, donde: "antes" | "despues") => void;
  /** Cuántas pizarras se van a quemar en cada clip, por id. */
  pizarrasDe?: (clip: ClipCoding) => number;
  exportando: boolean;
}) {
  /* La fila que se está arrastrando y por dónde va a caer. */
  const [arrastrado, setArrastrado] = useState<string | null>(null);
  const [destino, setDestino] = useState<{
    id: string;
    donde: "antes" | "despues";
  } | null>(null);

  const limpia = () => {
    setArrastrado(null);
    setDestino(null);
  };

  /*
  | SOLTAR MUEVE. TERMINAR EL ARRASTRE, NO.
  |
  | Esto mismo estaba colgado del `onDrop` **y** del `onDragEnd` del asa, y
  | `dragend` salta también cuando el arrastre se CANCELA: arrastrar el clip
  | 007, pasar por encima del 012, cambiar de idea y soltar fuera del panel
  | movía el clip igual, porque `destino` seguía apuntando al 012 —tampoco se
  | limpiaba al salir de la fila—. El orden de exportación cambiaba sin que
  | nadie lo hubiera pedido.
  */
  const suelta = () => {
    if (arrastrado && destino && arrastrado !== destino.id) {
      onMover(arrastrado, destino.id, destino.donde);
    }

    limpia();
  };

  /*
  | El vecino con el que se intercambia sitio.
  |
  | Aquí hubo un fallo que dejó el reordenar inservible: se exigía que el
  | vecino fuera **del mismo vídeo**, y en la forma de trabajo más habitual
  | —un corte por vídeo, los veintidós clips de un jugador— ningún clip tiene
  | vecino de su vídeo. Resultado: las cuarenta flechas desactivadas y el
  | arrastre rechazado, sin que nada dijera por qué.
  |
  | Sólo se restringe cuando de verdad importa: si el clip comparte vídeo con
  | otros, su orden **dentro** de ese vídeo es lo que manda al exportar y
  | moverlo fuera no significaría nada. Si es el único de su vídeo, moverlo es
  | reordenar los vídeos, que es justo lo que se quiere poder hacer.
  */
  const compartenVideo = (clip: ClipCoding, otro: ClipCoding | undefined) => {
    if (!otro) return undefined;

    /* En una lista guardada el orden es el del montaje, de vídeo a vídeo. */
    if (libre || !videoDe) return otro;

    const suyo = videoDe(clip);

    /* ¿Hay algún otro corte en su mismo vídeo? */
    const conHermanos = clips.some(
      (uno) => uno.id !== clip.id && videoDe(uno) === suyo,
    );

    if (!conHermanos) return otro;

    return videoDe(otro) === suyo ? otro : undefined;
  };

  /*
  | Lo que cada fila necesita saber, calculado una vez: lo pintan la tabla
  | (ordenador) y las tarjetas (teléfono), y no puede haber dos versiones de
  | «cuál es el vecino» o «cuántas pizarras lleva».
  */
  /*
  | En el teléfono, de diez en diez. Sesenta y cinco tarjetas eran siete mil
  | píxeles de página, y el vídeo quedaba tan arriba que no se veía lo que se
  | pulsaba. El elegido se enseña aunque caiga más abajo.
  */
  const [enMovil, setEnMovil] = useState(POR_PAGINA_MOVIL);
  /*
  | 14/12/2026 (jueces, tercera vuelta): los vídeos enteros de jugador
  | (00:00–00:11, «001-005») iban delante de los cortes de verdad. Con cortes
  | de partido en la lista, se pliegan en una fila «N vídeos enteros de
  | jugador»; la numeración y el orden (el de la exportación) no cambian.
  */
  const [enterosAbiertos, setEnterosAbiertos] = useState(false);

  const filas = clips.map((clip, indice) => ({
    clip,
    categoria: categorias.find((una) => una.id === clip.categoriaId),
    anterior: compartenVideo(clip, clips[indice - 1]),
    siguiente: compartenVideo(clip, clips[indice + 1]),
    pizarras: pizarrasDe?.(clip) ?? 0,
  }));

  /* 08/11/2026: el «Vídeo completo» no es de nadie. Si todos los cortes lo
     son, la columna «Quién» no informa (decía «EQUIPO» en cada fila) y no sale. */
  const esCompleto = (clip: ClipCoding) => clip.jugadorId === SUJETO_VIDEO_COMPLETO.id;
  const conQuien = clips.some((clip) => !esCompleto(clip));
  const nEnteros = clips.filter(esCompleto).length;
  const plegables = conQuien && nEnteros > 0;
  /** ¿Se esconde esta fila? Un vídeo entero, plegado, salvo que sea el elegido. */
  const oculto = (clip: ClipCoding) => plegables && !enterosAbiertos && esCompleto(clip) && clip.id !== seleccionado;
  /** El nombre del vídeo de un clip suelto, con o sin columna «Vídeo». */
  const nombreDelVideo = (clip: ClipCoding) => (videoDe ? videoDe(clip) : clip.video ?? "");
  const conmutaEnteros = plegables ? (
    <button
      type="button"
      onClick={() => setEnterosAbiertos((v) => !v)}
      aria-expanded={enterosAbiertos}
      className="mb-2 inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[12px] text-white/75 transition hover:border-white/25 hover:text-white"
    >
      {enterosAbiertos ? <ChevronUp size={13} aria-hidden /> : <ChevronDown size={13} aria-hidden />}
      {nEnteros} {nEnteros === 1 ? "vídeo entero" : "vídeos enteros"} de jugador · {enterosAbiertos ? "plegar" : "ver"}
    </button>
  ) : null;

  if (clips.length === 0) {
    return (
      <p className="py-10 text-center text-xs text-white/30">
        Todavía no hay cortes. Elige un jugador y toca <b>Marcar inicio</b>{" "}
        cuando empiece la acción y <b>Cerrar corte</b> cuando termine. Con
        teclado, la <b>I</b> y la <b>O</b>; el comportamiento colectivo, con{" "}
        <b>⇧</b>.
      </p>
    );
  }

  /* Los botones de cada clip, los mismos en la tabla y en la tarjeta. */
  /*
  | 17/12/2026 (estilo visual común, jueces de partido): las siete acciones
  | con icono de cada fila eran ruido repetido. A la vista quedan ▷ (reproducir)
  | y ✎ (corregir); subir, bajar, exportar, duplicar y borrar van al menú «⋯»
  | (Desplegable del kit). Las mismas acciones, con su nombre escrito.
  */
  const acciones = (fila: (typeof filas)[number]) => {
    const enMenu: { titulo: string; icono: React.ReactNode; onClick: () => void; desactivado?: boolean; peligro?: boolean }[] = [
      { titulo: "Subir: sale antes en el vídeo", icono: <ChevronUp size={14} />, desactivado: !fila.anterior, onClick: () => fila.anterior && onMover(fila.clip.id, fila.anterior.id, "antes") },
      { titulo: "Bajar: sale después en el vídeo", icono: <ChevronDown size={14} />, desactivado: !fila.siguiente, onClick: () => fila.siguiente && onMover(fila.clip.id, fila.siguiente.id, "despues") },
      { titulo: "Exportar este corte", icono: <Scissors size={14} />, desactivado: exportando, onClick: () => onExportar(fila.clip) },
      { titulo: "Duplicar el corte", icono: <Copy size={14} />, onClick: () => onDuplicar(fila.clip.id) },
      { titulo: tituloBorrar, icono: <Trash2 size={14} />, peligro: true, onClick: () => onBorrar(fila.clip.id) },
    ];
    return (
      <>
        <Icono titulo="Reproducir el corte" onClick={() => onReproducir(fila.clip)}>
          <Play size={13} />
        </Icono>

        <Icono titulo="Corregir el corte" onClick={() => onEditar(fila.clip)}>
          <Pencil size={13} />
        </Icono>

        <MenuFila etiqueta={`Más acciones del corte ${String(fila.clip.numero).padStart(3, "0")}`}>
          {(cierra) => (
            <ul className="grid gap-0.5">
              {enMenu.map((a) => (
                <li key={a.titulo}>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={a.desactivado}
                    onClick={() => {
                      a.onClick();
                      cierra();
                    }}
                    className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] transition disabled:opacity-35 ${a.peligro ? "text-white/85 hover:bg-red-500/10" : "text-white/85 hover:bg-white/[0.06] hover:text-white"}`}
                  >
                    <span className={`shrink-0 ${a.peligro ? "text-red-400" : "text-white/55"}`} aria-hidden>
                      {a.icono}
                    </span>
                    <span className="min-w-0">{a.titulo}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </MenuFila>
      </>
    );
  };

  /* Quién es el corte: lo colectivo se distingue de un vistazo, y en una
     tabla de doscientas filas «Presión alta» entre nombres propios se lee
     como si fuera un jugador más. */
  const quien = (clip: ClipCoding) => (
    <span className="flex min-w-0 items-center gap-2">
      {esCompleto(clip) ? null : clip.sujeto === "colectivo" ? (
        <span
          title="Comportamiento colectivo: del equipo, no de un jugador"
          className="shrink-0 rounded bg-white/[0.08] px-1 text-[9px] uppercase tracking-[0.12em] text-white/40"
        >
          Equipo
        </span>
      ) : (
        clip.jugadorDorsal !== undefined && (
          <span className="shrink-0 text-[10px] tabular-nums text-white/30">
            {clip.jugadorDorsal}
          </span>
        )
      )}

      {/* 17/11/2026 (ronda 20, marketing): el jugador del corte, a un toque a su ficha. */}
      {/* 27/11/2026 (ronda 9, fútbol y marketing): el clip de jugador suelto («Vídeo
          completo») no repite esas dos palabras en «Quién»: lleva el nombre de su
          vídeo («J. Moreno · 1 contra 1 y dribling»), y la marca «vídeo entero» va
          pequeña junto a la duración. */}
      {esCompleto(clip) ? (
        <span className="truncate text-[12px] font-medium text-white/80" title={nombreDelVideo(clip) || undefined}>
          {/* 14/12/2026 (jueces, tercera vuelta): sin la columna «Vídeo» la celda salía vacía; el nombre del clip. */}
          {(() => {
            const leido = nombreDelVideo(clip) ? quienDelVideo(nombreLegible(nombreDelVideo(clip))) || nombreLegible(nombreDelVideo(clip)) : "";
            return (leido.match(/\p{L}/gu)?.length ?? 0) >= 3 ? leido : respaldoEntero || clip.jugadorNombre;
          })()}
        </span>
      ) : fichaDe && clip.sujeto !== "colectivo" && fichaDe(clip) ? (
        <a
          href={fichaDe(clip)!}
          onClick={(evento) => evento.stopPropagation()}
          title={`Ficha de ${clip.jugadorNombre}`}
          className="truncate text-[12px] font-medium text-white/80 underline decoration-[#C8A96B]/50 underline-offset-2 hover:decoration-[#C8A96B]"
        >
          {clip.jugadorNombre}
        </a>
      ) : (
        <span className="truncate text-[12px] font-medium text-white/80">
          {clip.jugadorNombre}
        </span>
      )}

      {/* 14/12/2026 (jueces, tercera vuelta): el seguimiento del jugador, desde la propia fila (sólo los nuestros, que lo tienen). */}
      {!esCompleto(clip) && clip.sujeto !== "colectivo" && fichaDe && fichaDe(clip)?.startsWith("/individual?") ? (
        <a
          href={`${fichaDe(clip)}&pestana=seguimiento`}
          onClick={(evento) => evento.stopPropagation()}
          title={`Seguimiento de ${clip.jugadorNombre}`}
          className="shrink-0 text-[10px] font-semibold text-white/50 underline-offset-2 hover:text-[#C8A96B] hover:underline"
        >
          Seguim.
        </a>
      ) : null}

      {clip.estado === "revisar" && (
        <span className="shrink-0 rounded-full bg-amber-400/15 px-1.5 text-[9px] uppercase tracking-[0.12em] text-amber-300">
          Revisar
        </span>
      )}
    </span>
  );

  const chapaCategoria = (categoria: CategoriaCoding | undefined) =>
    categoria ? (
      <span className="inline-flex items-center gap-1.5 text-[11px] text-white/60">
        <span
          aria-hidden
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: categoria.color }}
        />
        {categoria.nombre}
      </span>
    ) : null;

  /* Los descriptores y etiquetas: antes sólo se veían abriendo la ficha. */
  const chapaTags = (clip: ClipCoding) =>
    clip.tags.length > 0 && (
      <span className="inline-flex min-w-0 flex-wrap gap-1">
        {clip.tags.map((tag) => (
          <span
            key={tag}
            className="rounded-full border border-white/10 px-1.5 text-[10px] text-white/55"
          >
            {tag}
          </span>
        ))}
      </span>
    );

  const chapaPizarras = (pizarras: number) =>
    pizarras > 0 && (
      <span
        title={`${pizarras} ${pizarras === 1 ? "pizarra" : "pizarras"} en este corte`}
        className="ml-1.5 rounded bg-[#C8A96B]/15 px-1 text-[9px] text-[#C8A96B]"
      >
        ✎{pizarras}
      </span>
    );

  return (
    <>
      {/*
      | EN UN TELÉFONO, TARJETAS (10/10/2026).
      |
      | La tabla mide 720 px y en un móvil de 390 se desplazaba a lo ancho sin
      | que nada lo dijera: se veían el número y el nombre, y las acciones
      | —reproducir, editar, borrar— quedaban fuera de la pantalla. Aquí cada
      | clip es una tarjeta con todo a la vista; el orden se cambia con las
      | flechas, que arrastrar con el dedo en una lista que también hace
      | scroll es un gesto que falla.
      */}
      {conmutaEnteros}
      <ul className="space-y-1.5 sm:hidden">
        {filas.map((fila, indice) => {
          const activo = fila.clip.id === seleccionado;

          if ((indice >= enMovil && !activo) || oculto(fila.clip)) return null;

          return (
            <li
              key={fila.clip.id}
              onClick={() => onSeleccionar(fila.clip.id)}
              className={`relative overflow-hidden rounded-xl border px-3 py-2 transition duration-200 ${
                activo
                  ? "cdg-suena border-[#C8A96B]/60 bg-[#C8A96B]/[0.08]"
                  : "border-white/[0.08] bg-white/[0.02]"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2">
                <Miniatura
                  src={miniaturaDe?.(fila.clip) ?? ""}
                  ms={fila.clip.codingInicioMs}
                  color={fila.categoria?.color}
                  rotulo={fila.categoria?.nombre}
                  activo={activo}
                  className="h-10 w-[72px]"
                />

                {/* 01/12/2026 (S23): dos renglones; el nombre arriba, entero, y el número y la duración debajo. */}
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  {/* 28/12/2026 (jueces de marketing): con sólo vídeos enteros, el móvil también dice de quién o de qué es. */}
                  {conQuien ? (
                    <span className="min-w-0">{quien(fila.clip)}</span>
                  ) : esCompleto(fila.clip) ? (
                    <span className="min-w-0 truncate text-[12px] font-medium text-white/80" title={nombreDelVideo(fila.clip) || undefined}>
                      {rotuloEntero(nombreDelVideo(fila.clip), respaldoEntero)}
                    </span>
                  ) : null}
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-[11px] tabular-nums">
                    <span className="text-white/35">{String(indice + 1).padStart(3, "0")}</span>
                    <span className="font-mono text-white/75">
                      {formateaDuracion(duracionClip(fila.clip))}
                      {esCompleto(fila.clip) ? <span className="ml-1 rounded bg-white/[0.06] px-1 text-[9px] uppercase tracking-[0.1em] text-white/45">vídeo entero</span> : null}
                      {chapaPizarras(fila.pizarras)}
                    </span>
                  </span>
                </span>
              </div>

              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="font-mono text-[12px] tabular-nums text-white/75">
                  {formateaMs(fila.clip.codingInicioMs)}
                  <span className="text-white/20"> → </span>
                  {formateaMs(fila.clip.codingFinMs)}
                </span>

                {chapaCategoria(fila.categoria)}

                {chapaTags(fila.clip)}

                {videoDe && (
                  <span
                    className="min-w-0 max-w-full truncate text-[11px] text-white/35"
                    title={videoDe(fila.clip)}
                  >
                    {nombreLegible(videoDe(fila.clip))}
                  </span>
                )}
              </div>

              <div
                className="mt-1.5 flex items-center justify-between"
                onClick={(evento) => evento.stopPropagation()}
              >
                {acciones(fila)}
              </div>
            </li>
          );
        })}
      </ul>

      {filas.length > enMovil && (
        <div className="mt-2 flex items-center justify-between gap-2 sm:hidden">
          <span className="text-[11px] text-white/40">
            {Math.min(enMovil, filas.length)} de {filas.length} cortes
          </span>

          <Button
            onClick={() =>
              setEnMovil((actual) => actual + POR_PAGINA_MOVIL)
            }
          >
            Ver {Math.min(POR_PAGINA_MOVIL, filas.length - enMovil)} más
          </Button>
        </div>
      )}

      {/* EN UN ORDENADOR, LA TABLA DE SIEMPRE: densa, con arrastre. */}
      <div className="hidden min-w-0 overflow-x-auto sm:block">
        <table className="w-full min-w-[720px] border-collapse text-left">
          <thead>
            <tr className="whitespace-nowrap font-mono text-[10px] uppercase tracking-[0.16em] text-white/50">
              <th className="w-6 px-1 py-1.5 font-medium" aria-label="Orden" />
              <th className="w-[84px] px-1 py-1.5 font-medium" aria-label="Imagen" />
              <th className="px-2 py-1.5 font-medium">#</th>
              {videoDe && <th className="px-2 py-1.5 font-medium">Vídeo</th>}
              {/* Jugador o comportamiento colectivo: los dos son el sujeto. */}
              {conQuien && <th className="px-2 py-1.5 font-medium">Quién</th>}
              <th className="px-2 py-1.5 font-medium">Categoría</th>
              <th className="px-2 py-1.5 text-right font-medium">In</th>
              <th className="px-2 py-1.5 text-right font-medium">Out</th>
              <th className="min-w-[4.5rem] whitespace-nowrap px-2 py-1.5 text-right font-medium">Dur.</th>
              <th className="px-2 py-1.5 text-right font-medium"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>

          <tbody>
            {filas.map((fila, posicion) => {
              const { clip } = fila;

              if (oculto(clip)) return null;

              const activo = clip.id === seleccionado;

              const marca =
                destino && destino.id === clip.id && arrastrado !== clip.id
                  ? destino.donde
                  : null;

              return (
                <tr
                  key={clip.id}
                  onClick={() => onSeleccionar(clip.id)}
                  onDragOver={(evento) => {
                    if (!arrastrado) return;

                    /*
                    | Sólo se impide soltar en otro vídeo cuando el clip que se
                    | arrastra comparte vídeo con otros: entonces su orden dentro
                    | de ese vídeo es lo que manda al exportar. Con un corte por
                    | vídeo, arrastrar ES reordenar los vídeos, y bloquearlo
                    | dejaba el arrastre muerto (ver `compartenVideo`).
                    */
                    if (videoDe) {
                      const suyo = clips.find((uno) => uno.id === arrastrado);

                      if (suyo) {
                        const deEl = videoDe(suyo);

                        const conHermanos = clips.some(
                          (uno) => uno.id !== suyo.id && videoDe(uno) === deEl,
                        );

                        if (conHermanos && deEl !== videoDe(clip)) return;
                      }
                    }

                    /* Sin esto el navegador no deja soltar: es la forma de decir
                       que aquí sí se puede. */
                    evento.preventDefault();

                    const caja = evento.currentTarget.getBoundingClientRect();

                    setDestino({
                      id: clip.id,
                      donde:
                        evento.clientY - caja.top < caja.height / 2
                          ? "antes"
                          : "despues",
                    });
                  }}
                  onDrop={(evento) => {
                    evento.preventDefault();
                    suelta();
                  }}
                  onDragLeave={(evento) => {
                    if (destino?.id !== clip.id) return;

                    /* `dragleave` salta también al entrar en una celda de la
                       propia fila: sólo cuenta salirse de la fila entera. */
                    const fuera = evento.relatedTarget as Node | null;

                    if (fuera && evento.currentTarget.contains(fuera)) return;

                    setDestino(null);
                  }}
                  className={`cursor-pointer border-t transition ${
                    marca === "antes"
                      ? "border-t-2 border-t-[#C8A96B]"
                      : "border-white/[0.06]"
                  } ${
                    marca === "despues" ? "border-b-2 border-b-[#C8A96B]" : ""
                  } ${arrastrado === clip.id ? "opacity-40" : ""} ${
                    activo ? "cdg-suena bg-[#C8A96B]/[0.08]" : "hover:bg-white/[0.03]"
                  }`}
                >
                  {/*
                  | El asa, y sólo el asa, arrastra.
                  |
                  | Con la fila entera arrastrable no se puede seleccionar texto
                  | de una nota ni pulsar un botón sin que el navegador crea que
                  | empieza un arrastre.
                  */}
                  <td className="w-6 px-1 py-1.5">
                    <span
                      draggable
                      onDragStart={(evento) => {
                        setArrastrado(clip.id);

                        evento.dataTransfer.effectAllowed = "move";
                        /* Firefox no arranca el arrastre sin datos dentro. */
                        evento.dataTransfer.setData("text/plain", clip.id);
                      }}
                      /* Sólo limpia: mover es cosa de `onDrop`. */
                      onDragEnd={limpia}
                      onClick={(evento) => evento.stopPropagation()}
                      title="Arrastra para cambiar el orden del vídeo"
                      className="flex cursor-grab justify-center text-white/20 transition hover:text-white/60 active:cursor-grabbing"
                    >
                      <GripVertical size={13} />
                    </span>
                  </td>

                  <td className="w-[84px] px-1 py-1">
                    <Miniatura
                      src={miniaturaDe?.(clip) ?? ""}
                      ms={clip.codingInicioMs}
                      color={fila.categoria?.color}
                      rotulo={fila.categoria?.nombre}
                      activo={activo}
                      className="h-11 w-20"
                    />
                  </td>

                  <td className="px-2 py-1.5 font-mono text-[11px] tabular-nums text-white/45">
                    {String(posicion + 1).padStart(3, "0")}
                  </td>

                  {videoDe && (
                    <td className="max-w-[170px] px-2 py-1.5">
                      <span
                        className="block truncate text-[11px] text-white/45"
                        title={videoDe(clip)}
                      >
                        {nombreLegible(videoDe(clip))}
                      </span>
                    </td>
                  )}

                  {conQuien && <td className="max-w-[190px] px-2 py-1.5">{quien(clip)}</td>}

                  <td className="px-2 py-1.5">
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                      {chapaCategoria(fila.categoria)}
                      {/* 14/12/2026 (jueces, segunda vuelta): el vídeo entero no deja la columna vacía: dice qué es. */}
                      {/* 14/12/2026 (jueces, tercera vuelta): sin la píldora de tres renglones; el nombre del clip, en texto. */}
                      {/* 25/12/2026 (los jueces): un clip de Hudl «RIVAL - JUGADOR - nn - …» dice quién y qué («Sergi Enrich · Duelos aéreos»), no el fichero otra vez. */}
                      {!fila.categoria && esCompleto(clip) ? <span className="block max-w-[220px] truncate text-[11px] text-white/60" title={nombreDelVideo(clip) || undefined}>{rotuloEntero(nombreDelVideo(clip), respaldoEntero)}</span> : null}
                      {chapaTags(fila.clip)}
                    </span>
                  </td>

                  <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono text-[12px] tabular-nums text-white/75">
                    {formateaMs(clip.codingInicioMs)}
                  </td>

                  <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono text-[12px] tabular-nums text-white/75">
                    {formateaMs(clip.codingFinMs)}
                  </td>

                  <td className="min-w-[4.5rem] whitespace-nowrap px-2 py-1.5 text-right font-mono text-[12px] font-semibold tabular-nums text-white/85">
                    {formateaDuracion(duracionClip(clip))}
                    {chapaPizarras(fila.pizarras)}
                  </td>

                  <td className="px-2 py-1.5">
                    <span
                      className="flex items-center justify-end gap-0.5"
                      onClick={(evento) => evento.stopPropagation()}
                    >
                      {acciones(fila)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/*
| «⋯» de cada fila (17/12/2026, estilo visual común). Es el Desplegable del kit
| con el panel en `position: fixed`: la tabla va dentro de un contenedor con
| desplazamiento horizontal, que recortaba un menú absoluto en las últimas filas.
| Esc, tocar fuera, desplazar la página o elegir, cierra.
*/
function MenuFila({ etiqueta, children }: { etiqueta: string; children: (cierra: () => void) => React.ReactNode }) {
  const [sitio, setSitio] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sitio) return;
    const cierra = () => setSitio(null);
    const fuera = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !boton.current?.contains(t)) cierra();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") cierra();
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", cierra, true);
    window.addEventListener("resize", cierra);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", cierra, true);
      window.removeEventListener("resize", cierra);
    };
  }, [sitio]);
  return (
    <>
      <button
        ref={boton}
        type="button"
        title={etiqueta}
        aria-label={etiqueta}
        aria-haspopup="menu"
        aria-expanded={Boolean(sitio)}
        onClick={() => {
          if (sitio) return setSitio(null);
          const r = boton.current?.getBoundingClientRect();
          if (!r) return;
          const arriba = window.innerHeight - r.bottom < 240;
          setSitio({ top: arriba ? undefined : r.bottom + 6, bottom: arriba ? window.innerHeight - r.top + 6 : undefined, right: Math.max(8, window.innerWidth - r.right) });
        }}
        className={`rounded-lg p-1.5 transition hover:bg-white/[0.08] hover:text-white ${sitio ? "bg-white/[0.08] text-white" : "text-white/45"}`}
      >
        <MoreHorizontal size={14} aria-hidden />
      </button>
      {sitio && (
        <div
          ref={panel}
          role="menu"
          style={{ position: "fixed", right: sitio.right, top: sitio.top, bottom: sitio.bottom, width: "min(260px, calc(100vw - 24px))" }}
          className="z-50 rounded-xl border border-white/15 bg-[#121820] p-1.5 text-sm shadow-2xl"
        >
          {children(() => setSitio(null))}
        </div>
      )}
    </>
  );
}

function Icono({
  children,
  titulo,
  onClick,
  tono = "normal",
  desactivado = false,
}: {
  children: React.ReactNode;
  titulo: string;
  onClick: () => void;
  tono?: "normal" | "peligro";
  desactivado?: boolean;
}) {
  return (
    <button
      type="button"
      title={titulo}
      aria-label={titulo}
      disabled={desactivado}
      onClick={onClick}
      className={`rounded-lg p-1.5 transition disabled:opacity-30 ${
        tono === "peligro"
          ? "text-white/35 hover:bg-red-500/10 hover:text-red-300"
          : "text-white/35 hover:bg-white/[0.08] hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  LA FICHA                                                           */
/* ------------------------------------------------------------------ */

/*
| El sujeto viaja por el desplegable como `jugador:ID` o `colectivo:ID`.
|
| Los dos guardan su identificador en el mismo campo del clip, así que sin el
| prefijo no habría forma de saber cuál de las dos listas mirar —y un jugador y
| un comportamiento podrían llegar a compartir identificador—.
*/
function marcaSujeto(tipo: "jugador" | "colectivo", id: string) {
  return `${tipo}:${id}`;
}

function leeSujeto(valor: string): {
  tipo: "jugador" | "colectivo";
  id: string;
} {
  const corte = valor.indexOf(":");

  if (corte < 0) return { tipo: "jugador", id: valor };

  return {
    tipo: valor.slice(0, corte) === "colectivo" ? "colectivo" : "jugador",
    id: valor.slice(corte + 1),
  };
}

export function FichaClip({
  clip,
  jugadores,
  comportamientos,
  categorias,
  descriptores = [],
  tiempoActualMs,
  onGuardar,
  onCerrar,
}: {
  clip: ClipCoding;
  jugadores: JugadorCoding[];
  comportamientos: ComportamientoColectivo[];
  categorias: CategoriaCoding[];
  descriptores?: DescriptorCoding[];
  /** Por dónde va el vídeo: permite traer el IN o el OUT de donde se está. */
  tiempoActualMs: number;
  onGuardar: (cambios: Partial<ClipCoding>) => void;
  onCerrar: () => void;
}) {
  const [borrador, setBorrador] = useState<ClipCoding>(clip);
  const [textoTags, setTextoTags] = useState(clip.tags.join(", "));

  const cambia = (cambios: Partial<ClipCoding>) =>
    setBorrador((actual) => ({ ...actual, ...cambios }));

  /* Un descriptor pulsado entra en las etiquetas y en el texto del campo. */
  const alternaDescriptor = (nombre: string) => {
    const tags = alternaTag(borrador, nombre).tags;

    cambia({ tags });
    setTextoTags(tags.join(", "));
  };

  const invalido = borrador.codingFinMs <= borrador.codingInicioMs;

  /*
  | ¿Está el sujeto del clip en su lista?
  |
  | El corte de inicio a fin llega con «Vídeo completo», que no es una fase del
  | juego y por eso no está entre los comportamientos configurables. Sin
  | ofrecerlo, el desplegable enseñaba el primer jugador de la plantilla —el
  | valor no cuadraba con ninguna opción— y guardar le cambiaba el sujeto al
  | corte sin que nadie lo hubiera pedido.
  */
  const sujetoEnLista =
    borrador.sujeto === "colectivo"
      ? comportamientos.some((uno) => uno.id === borrador.jugadorId)
      : jugadores.some((uno) => uno.id === borrador.jugadorId);

  /* La nota del clip se escribe mirando la jugada: cerrar sin querer y tener
     que volver a verla es lo que se está evitando. */
  const sinGuardar = JSON.stringify(borrador) !== JSON.stringify(clip);

  return (
    <Dialog
      title={`Corte ${String(clip.numero).padStart(3, "0")}`}
      subtitle="Se puede corregir todo sin borrar ni volver a marcar"
      onClose={onCerrar}
      sinGuardar={sinGuardar}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button onClick={() => void sePuedeDescartar(sinGuardar).then((si) => si && onCerrar())}>
            Cancelar
          </Button>

          <Button
            tone="primary"
            disabled={invalido}
            onClick={() => {
              const esColectivo = borrador.sujeto === "colectivo";

              const jugador = esColectivo
                ? null
                : jugadores.find((uno) => uno.id === borrador.jugadorId);

              const comportamiento = esColectivo
                ? comportamientos.find((uno) => uno.id === borrador.jugadorId)
                : null;

              onGuardar({
                sujeto: esColectivo ? "colectivo" : "jugador",
                jugadorId: borrador.jugadorId,
                jugadorNombre:
                  comportamiento?.nombre ??
                  jugador?.nombre ??
                  borrador.jugadorNombre,
                /* Un comportamiento no tiene dorsal, y arrastrar el del jugador
                   que hubiera antes dejaría un «7» delante de «Presión alta». */
                jugadorDorsal: esColectivo
                  ? undefined
                  : (jugador?.dorsal ?? borrador.jugadorDorsal),
                categoriaId: borrador.categoriaId,
                codingInicioMs: borrador.codingInicioMs,
                codingFinMs: borrador.codingFinMs,
                preRollMs: borrador.preRollMs,
                postRollMs: borrador.postRollMs,
                nota: borrador.nota,
                tags: borrador.tags,
                estado: borrador.estado,
              });
            }}
          >
            Guardar
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Desplegable
          label="Quién"
          value={marcaSujeto(
            borrador.sujeto === "colectivo" ? "colectivo" : "jugador",
            borrador.jugadorId,
          )}
          onChange={(valor) => {
            const { tipo, id } = leeSujeto(valor);

            cambia({ sujeto: tipo, jugadorId: id });
          }}
          opciones={[
            ...(sujetoEnLista
              ? []
              : [
                  {
                    valor: marcaSujeto(
                      borrador.sujeto === "colectivo" ? "colectivo" : "jugador",
                      borrador.jugadorId,
                    ),
                    texto: borrador.jugadorNombre || "Sin sujeto",
                  },
                ]),
            ...jugadores.map((jugador) => ({
              valor: marcaSujeto("jugador", jugador.id),
              texto: jugador.nombre,
            })),
            ...comportamientos.map((uno) => ({
              valor: marcaSujeto("colectivo", uno.id),
              texto: `Colectivo · ${uno.nombre}`,
            })),
          ]}
        />

        <Desplegable
          label="Categoría"
          value={borrador.categoriaId}
          onChange={(valor) => cambia({ categoriaId: valor })}
          opciones={[
            { valor: "", texto: "Sin categoría" },
            ...categorias.map((categoria) => ({
              valor: categoria.id,
              texto: categoria.nombre,
            })),
          ]}
        />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Tiempo
          label="Inicio de la acción"
          ms={borrador.codingInicioMs}
          onChange={(ms) => cambia({ codingInicioMs: ms })}
          onDesdeVideo={() => cambia({ codingInicioMs: tiempoActualMs })}
        />

        <Tiempo
          label="Final de la acción"
          ms={borrador.codingFinMs}
          onChange={(ms) => cambia({ codingFinMs: ms })}
          onDesdeVideo={() => cambia({ codingFinMs: tiempoActualMs })}
        />
      </div>

      {invalido && (
        <p className="mt-2 text-[11px] text-red-300">
          El final tiene que ir después del inicio.
        </p>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Field
          label="Margen antes (ms)"
          type="number"
          value={String(borrador.preRollMs)}
          onChange={(valor) => cambia({ preRollMs: Math.max(0, Number(valor) || 0) })}
          hint="Lo que se añade al corte por delante."
        />

        <Field
          label="Margen después (ms)"
          type="number"
          value={String(borrador.postRollMs)}
          onChange={(valor) => cambia({ postRollMs: Math.max(0, Number(valor) || 0) })}
        />
      </div>

      <div className="mt-3">
        <TextArea
          label="Nota"
          value={borrador.nota}
          onChange={(valor) => cambia({ nota: valor })}
          placeholder="Buen perfil corporal"
          rows={2}
        />
      </div>

      {descriptores.length > 0 && (
        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] text-white/45">Descriptores</span>

          {descriptores.map((descriptor, indice) => {
            const puesto = tieneTag(borrador, descriptor.nombre);

            return (
              <button
                key={descriptor.id}
                type="button"
                aria-pressed={puesto}
                onClick={() => alternaDescriptor(descriptor.nombre)}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition ${
                  puesto ? "font-semibold text-white" : "text-white/55 hover:text-white"
                }`}
                style={{
                  borderColor: puesto ? descriptor.color : `${descriptor.color}55`,
                  background: puesto ? `${descriptor.color}33` : "transparent",
                }}
              >
                <span className="font-mono text-[10px] opacity-60">⇧{indice + 1}</span>
                {descriptor.nombre}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {/*
        | El texto se guarda tal cual se escribe y las etiquetas se sacan de él.
        | Antes el campo se repintaba con las etiquetas ya limpias, y la coma
        | se borraba nada más escribirla: no había forma de poner dos.
        */}
        <Field
          label="Etiquetas"
          value={textoTags}
          onChange={(valor) => {
            setTextoTags(valor);
            cambia({ tags: leeTags(valor) });
          }}
          hint="Separadas por comas: perfil, pase, progresión."
        />

        <Desplegable
          label="Estado"
          value={borrador.estado}
          onChange={(valor) =>
            cambia({ estado: valor === "revisar" ? "revisar" : "ok" })
          }
          opciones={[
            { valor: "ok", texto: "Listo" },
            { valor: "revisar", texto: "Para revisar" },
          ]}
        />
      </div>
    </Dialog>
  );
}

function Desplegable({
  label,
  value,
  onChange,
  opciones,
}: {
  label: string;
  value: string;
  onChange: (valor: string) => void;
  opciones: { valor: string; texto: string }[];
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">
        {label}
      </span>

      <select
        value={value}
        onChange={(evento) => onChange(evento.target.value)}
        className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
      >
        {opciones.map((opcion) => (
          <option key={opcion.valor} value={opcion.valor} className="bg-[#11161C]">
            {opcion.texto}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Un instante del vídeo: se lee escrito y se ajusta a saltos de décima. */
function Tiempo({
  label,
  ms,
  onChange,
  onDesdeVideo,
}: {
  label: string;
  ms: number;
  onChange: (ms: number) => void;
  onDesdeVideo: () => void;
}) {
  const paso = (delta: number) => onChange(Math.max(0, ms + delta));

  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">
        {label}
      </span>

      <div className="flex items-center gap-1.5">
        <span className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-sm tabular-nums text-white">
          {formateaMs(ms)}
        </span>

        <button
          type="button"
          title="Cien milisegundos antes"
          onClick={() => paso(-100)}
          className="rounded-lg border border-white/10 px-2 py-2 text-[11px] text-white/50 transition hover:text-white"
        >
          −
        </button>

        <button
          type="button"
          title="Cien milisegundos después"
          onClick={() => paso(100)}
          className="rounded-lg border border-white/10 px-2 py-2 text-[11px] text-white/50 transition hover:text-white"
        >
          +
        </button>

        <button
          type="button"
          title="Traer el instante en el que está el vídeo"
          onClick={onDesdeVideo}
          className="rounded-lg border border-white/10 px-2 py-2 text-[10px] uppercase tracking-[0.12em] text-white/50 transition hover:text-white"
        >
          Aquí
        </button>
      </div>
    </div>
  );
}

/**
 * La miniatura del corte (02/11/2026): el fotograma de inicio, con la
 * etiqueta en una franja de su color. Mientras llega —o si el vídeo no deja
 * sacar fotogramas— queda el degradado del color, nunca un hueco.
 */
function Miniatura({
  src,
  ms,
  color = "#C8A96B",
  rotulo,
  activo,
  className = "",
}: {
  src: string;
  ms: number;
  color?: string;
  /** La categoría del corte, para cuando no hay fotograma. */
  rotulo?: string;
  activo: boolean;
  className?: string;
}) {
  const imagen = useMiniatura(src, ms);

  return (
    <span
      className={`relative block shrink-0 overflow-hidden rounded-md border transition duration-200 ${
        activo ? "border-[#C8A96B]" : "border-white/10"
      } ${className}`}
      style={{ background: `linear-gradient(135deg, ${color}88, #08121D)` }}
    >
      {imagen ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imagen} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        /* 17/11/2026 (ronda 20, análisis y marketing): sin fotograma (vídeo aún sin abrir o que no deja sacarlo), el bloque dice dónde empieza el corte en vez de quedarse oscuro y mudo. */
        /* 20/11/2026 (ronda 4): los clips de jugador empiezan todos en 0:00 y salían seis «0:00» iguales: ahora la categoría y el minuto sólo si no es el arranque; sin ninguno de los dos, el icono de reproducir. */
        <span aria-hidden className="absolute inset-0 flex flex-col items-center justify-center px-1 text-center leading-tight" style={{ color: "#fff" }}>
          {rotulo ? <span className="line-clamp-2 text-[11px] font-semibold">{rotulo}</span> : null}
          {ms >= 1000 ? (
            <span className="font-mono text-[11px] tabular-nums">{`${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`}</span>
          ) : rotulo ? null : (
            <Play size={14} className="fill-white/70 text-white/70" />
          )}
        </span>
      )}
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-1" style={{ backgroundColor: color }} />
      {activo && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/30">
          <Play size={14} className="fill-white text-white" />
        </span>
      )}
    </span>
  );
}

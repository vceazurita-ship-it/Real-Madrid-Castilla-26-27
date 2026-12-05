"use client";

/**
 * Los cortes de un jugador, dentro de su ficha.
 *
 * El coding vive en su pantalla, pero el sitio donde se consulta el trabajo de
 * un jugador es su ficha: aquí aparecen todos sus cortes de todos los partidos
 * codificados, sin que nadie tenga que copiarlos ni volver a subirlos. Es la
 * misma información —el documento de cada sesión—, leída por jugador en vez de
 * por partido.
 *
 * Lo que se puede hacer sin salir de la ficha:
 *
 * - **Verlos**, saltando al coding en el minuto exacto.
 * - **Elegir unos cuantos** y bajarse el vídeo con todos pegados, con la
 *   carátula del club delante. Es el vídeo que se le enseña al jugador.
 * - **Bajarse los cortes sueltos** en un ZIP.
 *
 * Sirve igual para los nuestros y para un rival: lo único que cambia es lo que
 * lleva la carátula, y eso lo decide quien monta el componente.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Film, Package, Scissors, SquareCheck, SquareDashed } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/abp/ui";
import { descargaEnMarcha, encargaDescarga } from "@/lib/trabajos/descargas";
import { borraImagenes, preparaImagenes } from "@/lib/coding/imagenes";
import { caratulaDeJugador, type DatosCaratula } from "@/lib/coding/portada";
import {
  apodoCoding,
  duracionClip,
  formateaDuracion,
  formateaMs,
  formateaTotal,
  type ClipCoding,
  type FuenteVideo,
} from "@/lib/coding/modelo";

type ClipConPartido = ClipCoding & {
  /** La clave del documento del que sale: distingue dos clips con el mismo id. */
  sesion: string;
  sesionTitulo: string;
  ambito: string;
  fuente: FuenteVideo | null;
  enlace: string;
};

/**
 * Cómo se identifica un corte en esta lista.
 *
 * El `id` de un clip sólo es único **dentro de su sesión** —se numera desde
 * uno en cada partido—, y aquí se juntan los cortes de todos los partidos. Sin
 * la clave del documento delante, marcar el primer corte de un partido marcaba
 * también el del otro, y el vídeo unificado salía con acciones que nadie había
 * elegido.
 */
const claveDe = (clip: { sesion: string; id: string }) =>
  `${clip.sesion}-${clip.id}`;

export function ClipsDelJugador({
  jugadorId,
  nombres,
  caratula,
  ambito,
  vacio,
  onCuenta,
}: {
  /** Cuántos cortes tiene, al terminar de buscar (05/12/2026: la ficha decide si enseña un solo estado vacío). */
  onCuenta?: (n: number) => void;
  /**
   * Lo que se pinta sin cortes. Por defecto, el aviso de cómo se crean; la
   * ficha del rival pasa una marca para esconder el bloque entero, porque allí
   * lo que no tiene dato no se nombra (21/10/2026).
   */
  vacio?: React.ReactNode;
  jugadorId: string;
  /**
   * Cómo se llama (el de la pantalla, el de la hoja, el apodo). Con esto la
   * ruta cruza los clips por nombre y no por el ID, que la hoja renumera: sin
   * él, tras una renumeración salían los cortes de otro jugador.
   */
  nombres?: string[];
  /** Con qué se pinta la portada del vídeo unificado. */
  caratula: DatosCaratula;
  /** Limita la búsqueda: los cortes de nuestros partidos o los de rival. */
  ambito?: "partido" | "rival";
}) {
  const [clips, setClips] = useState<ClipConPartido[]>([]);

  const [cargando, setCargando] = useState(true);
  const [elegidos, setElegidos] = useState<string[]>([]);

  useEffect(() => {
    if (!cargando) onCuenta?.(clips.length);
  }, [cargando, clips.length, onCuenta]);

  /* En texto para el efecto: un array nuevo en cada render lo relanzaría. */
  const nombresClave = (nombres ?? [])
    .map((nombre) => nombre.trim())
    .filter(Boolean)
    .join("|");

  useEffect(() => {
    if (!jugadorId) return;

    let vivo = true;

    const parametros = new URLSearchParams({ jugador: jugadorId });

    if (nombresClave) {
      nombresClave
        .split("|")
        .forEach((nombre) => parametros.append("nombre", nombre));
    }

    if (ambito) parametros.set("ambito", ambito);

    fetch(`/api/coding/sesiones?${parametros.toString()}`, {
      cache: "no-store",
    })
      .then((respuesta) => respuesta.json())
      .then((datos) => {
        if (!vivo) return;

        setClips(datos?.ok ? (datos.clips ?? []) : []);
        setCargando(false);
      })
      .catch(() => {
        if (!vivo) return;

        setClips([]);
        setCargando(false);
      });

    return () => {
      vivo = false;
    };
  }, [ambito, jugadorId, nombresClave]);

  const seleccionados = useMemo(
    () =>
      elegidos.length > 0
        ? clips.filter((clip) => elegidos.includes(claveDe(clip)))
        : clips,
    [clips, elegidos],
  );

  const exporta = useCallback(
    async (formato: "unificado" | "zip") => {
      /*
      | Sólo los que el servidor puede leer: carpeta o enlace. Un corte de un
      | fichero del portátil entraba igual, la ruta rechazaba la petición
      | entera y no salía ninguno.
      */
      const lista = seleccionados.filter(
        (clip) => clip.fuente && clip.fuente.tipo !== "local",
      );

      if (lista.length === 0) {
        toast.error(
          "Estos cortes no tienen un vídeo que el servidor pueda leer.",
          {
            description:
              "Se codificaron con un fichero del ordenador. Llévalo a la carpeta de partidos para poder montarlos desde aquí.",
          },
        );
        return;
      }

      const fuera = seleccionados.length - lista.length;

      if (fuera > 0) {
        toast.warning(
          `${fuera} ${fuera === 1 ? "corte se queda" : "cortes se quedan"} fuera`,
          {
            description:
              "Son de un vídeo del ordenador, que el servidor no puede leer. El resto sale igual.",
          },
        );
      }

      const nombre = `${apodoCoding(caratula.nombre)}-cortes`;
      const titulo =
        formato === "unificado"
          ? `Vídeo unificado · ${caratula.nombre}`
          : `Cortes sueltos (ZIP) · ${caratula.nombre}`;

      if (descargaEnMarcha(titulo)) {
        toast("Ya se está preparando", { description: titulo });
        return;
      }

      /* La foto de lo pedido: la tarea no puede leer la pantalla, que puede irse. */
      const datosCaratula = caratula;

      /*
      | En segundo plano (08/11/2026): el servidor corta y la píldora enseña
      | por dónde va; se puede seguir por la app y avisa al terminar.
      */
      encargaDescarga({
        titulo,
        vuelta: window.location.pathname + window.location.search,
        tarea: async ({ avanza, senal }) => {
          avanza(
            formato === "unificado"
              ? `Montando el vídeo con ${lista.length} cortes…`
              : `Cortando ${lista.length} cortes…`,
          );

          /* La carátula sube al bucket y se borra al terminar: ver más abajo. */
          let rutas: string[] = [];

          try {
            const portada =
              formato === "unificado" ? await caratulaDeJugador(datosCaratula) : null;

            /*
            | La carátula no viaja dentro de la petición.
            |
            | Es un fotograma a toda página, y en el cuerpo del JSON se pasa ella
            | sola de los 4,5 MB que aguanta una petición en el despliegue: era el
            | 413 del vídeo unificado. Ver `lib/coding/imagenes.ts`.
            */
            const imagenes = await preparaImagenes({ portada });

            rutas = imagenes.rutas;

            const respuesta = await fetch("/api/coding/export", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: senal,
              body: JSON.stringify({
                modo: "preciso",
                formato,
                nombre,
                portada: imagenes.portada,
                portadaSegundos: 4,
                clips: lista.map((clip) => ({
                  nombre: `${apodoCoding(clip.sesionTitulo)}/${String(clip.numero).padStart(3, "0")}`,
                  inicioMs: clip.inicioMs,
                  finMs: clip.finMs,
                  fuente:
                    clip.fuente?.tipo === "url"
                      ? { tipo: "url", url: clip.fuente.url }
                      : clip.fuente?.tipo === "archivo"
                        ? { tipo: "archivo", ruta: clip.fuente.ruta }
                        : undefined,
                })),
              }),
            });

            if (!respuesta.ok) {
              const error = await respuesta.json().catch(() => null);

              throw new Error(
                error?.error ?? `El servidor respondió ${respuesta.status}`,
              );
            }

            return {
              blob: await respuesta.blob(),
              nombre: `${nombre}.${formato === "zip" ? "zip" : "mp4"}`,
            };
          } finally {
            void borraImagenes(rutas);
          }
        },
      });
    },
    [caratula, seleccionados],
  );

  if (cargando) {
    return (
      <p className="py-4 text-center text-xs text-white/30">
        Buscando cortes del coding…
      </p>
    );
  }

  if (clips.length === 0) {
    if (vacio !== undefined) return <>{vacio}</>;

    return (
      <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-[11px] leading-relaxed text-white/30">
        Todavía no hay cortes de este jugador. Se crean solos al codificar un
        partido en{" "}
        <Link href="/coding" className="text-[#C8A96B] hover:underline">
          Coding de partido
        </Link>
        .
      </p>
    );
  }

  const total = seleccionados.reduce(
    (suma, clip) => suma + duracionClip(clip),
    0,
  );

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          tone="primary"
          icon={Film}
          onClick={() => void exporta("unificado")}
          title="Todos los cortes elegidos en un solo vídeo, con la carátula delante"
        >
          Vídeo unificado
        </Button>

        <Button
          icon={Package}
          onClick={() => void exporta("zip")}
        >
          Cortes sueltos (ZIP)
        </Button>

        <Button
          icon={elegidos.length > 0 ? SquareCheck : SquareDashed}
          onClick={() =>
            setElegidos((actual) =>
              actual.length > 0 ? [] : clips.map(claveDe),
            )
          }
        >
          {elegidos.length > 0 ? "Todos" : "Elegir"}
        </Button>

        <span className="text-[11px] text-white/35">
          {seleccionados.length} de {clips.length} · {formateaTotal(total)}
        </span>
      </div>

      <ul className="max-h-80 space-y-1 overflow-y-auto pr-1">
        {clips.map((clip) => {
          const clave = claveDe(clip);
          const marcado = elegidos.includes(clave);

          return (
            <li
              key={clave}
              className={`flex min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-1.5 transition ${
                marcado
                  ? "border-[#C8A96B]/50 bg-[#C8A96B]/[0.07]"
                  : "border-white/10 bg-white/[0.02]"
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  setElegidos((actual) =>
                    actual.includes(clave)
                      ? actual.filter((uno) => uno !== clave)
                      : [...actual, clave],
                  )
                }
                className="shrink-0 text-white/40 transition hover:text-white"
                title={marcado ? "Quitar de la selección" : "Añadir a la selección"}
              >
                {marcado ? <SquareCheck size={15} /> : <SquareDashed size={15} />}
              </button>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] text-white/75">
                  {clip.sesionTitulo}
                </span>

                <span className="block truncate text-[10px] tabular-nums text-white/30">
                  {formateaMs(clip.codingInicioMs)} ·{" "}
                  {formateaDuracion(duracionClip(clip))}
                  {clip.nota ? ` · ${clip.nota}` : ""}
                </span>
              </span>

              <Link
                href={clip.enlace}
                title="Abrir el coding de ese partido en este corte"
                aria-label="Abrir el coding de ese partido en este corte"
                className="shrink-0 rounded-lg p-1.5 text-white/35 transition hover:bg-white/[0.08] hover:text-white"
              >
                <Scissors size={13} />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

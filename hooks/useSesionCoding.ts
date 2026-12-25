"use client";

import { useCallback, useMemo, useRef } from "react";

import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import {
  TIPO_CODING,
  alternaTag,
  borradorVideoCompleto,
  claveSesion,
  creaClip,
  mismaFuente,
  mueveClip,
  nombreDeFuente,
  normalizaSesion,
  normalizaVideos,
  ordenaPorTiempo,
  problemaDeClip,
  recalculaClip,
  sesionVacia,
  type AmbitoCoding,
  type BorradorClip,
  type ClipCoding,
  type ConfigCoding,
  type FuenteVideo,
  type SesionCoding,
} from "@/lib/coding/modelo";
import type { ClipImportado } from "@/lib/coding/intercambio";
import type { EscenaTel } from "@/lib/coding/telestracion";

/**
 * La sesión de coding: los clips de un partido, guardándose solos.
 *
 * Se apoya en `useRemoteDoc`, que ya escribe en `app_documents` con retardo,
 * cachea en el navegador y sigue funcionando sin conexión. Aquí encima van las
 * dos cosas que este módulo necesita y que un documento genérico no da:
 *
 * - **Deshacer.** Se guarda la lista de clips anterior a cada cambio, no el
 *   cambio: son unos cientos de objetos pequeños y así deshacer es volver a
 *   poner un array, sin tener que invertir la operación que se hizo.
 * - **Numeración estable.** El número de un clip es el nombre del fichero que
 *   se exporta, así que no puede reordenarse al borrar uno de en medio: se
 *   toma siempre el mayor usado más uno.
 */

const TOPE_DESHACER = 60;

export function useSesionCoding(opciones: {
  ambito: AmbitoCoding;
  refId: string;
  titulo: string;
  config: ConfigCoding;
}) {
  const { ambito, refId, titulo, config } = opciones;

  const doc = useRemoteDoc<SesionCoding>({
    key: claveSesion(ambito, refId),
    kind: TIPO_CODING,
    fallback: sesionVacia(ambito, refId, titulo, config),
    debounce: 700,
  });

  const sesion = useMemo(
    () => normalizaSesion(doc.value, ambito, refId, titulo, config),
    [ambito, config, doc.value, refId, titulo],
  );

  /*
  | Cada paso de deshacer lleva la sesión en la que se dio.
  |
  | Cambiar de rival o de partido no desmonta la pantalla, así que la pila
  | seguía viva: deshacer en el rival B le ponía los clips del rival A, y se
  | autoguardaba. Los pasos de otra sesión se descartan.
  */
  const clave = claveSesion(ambito, refId);

  /*
  | Cada paso lleva TAMBIÉN las pizarras, y no es un detalle.
  |
  | Mientras lo único que se deshacía eran cortes sueltos bastaba con `clips`.
  | Vaciar la sesión para empezar otro bloque se lleva además las escenas, y un
  | deshacer que devolviera los cortes pero no los dibujos sería peor que no
  | tener deshacer: parecería que lo ha recuperado todo.
  */
  const historial = useRef<
    { clave: string; clips: ClipCoding[]; escenas: EscenaTel[] }[]
  >([]);

  /*
  | Lo deshecho, para rehacerlo (⇧ + retroceso).
  |
  | Cualquier cambio nuevo que entre en el deshacer la vacía: rehacer después
  | de haber marcado otro corte devolvería un estado que ya no existe.
  */
  const rehechos = useRef<
    { clave: string; clips: ClipCoding[]; escenas: EscenaTel[] }[]
  >([]);

  const { setValue } = doc;

  const muta = useCallback(
    (cambio: (actual: SesionCoding) => SesionCoding, conDeshacer = false) => {
      if (conDeshacer) {
        rehechos.current = [];
        historial.current = [
          ...historial.current
            .filter((paso) => paso.clave === clave)
            .slice(-(TOPE_DESHACER - 1)),
          { clave, clips: sesion.clips, escenas: sesion.escenas },
        ];
      }

      setValue((crudo) => {
        const actual = normalizaSesion(crudo, ambito, refId, titulo, config);

        return {
          ...cambio(actual),
          actualizadoEn: new Date().toISOString(),
        };
      });
    },
    [ambito, clave, config, refId, sesion.clips, sesion.escenas, setValue, titulo],
  );

  /* ------------------------------------------------------------ clips */

  const siguienteNumero = useCallback(
    (clips: ClipCoding[]) =>
      clips.reduce((mayor, clip) => Math.max(mayor, clip.numero), 0) + 1,
    [],
  );

  /**
   * Crea un clip. Devuelve el motivo si no se ha podido, o `null` si sí.
   *
   * Devolver el problema en vez de lanzar es lo que permite a la pantalla
   * enseñarlo sin envolver cada llamada en un `try`: en mitad de un partido,
   * un error no puede costar más de un aviso.
   */
  const añadeClip = useCallback(
    (borrador: BorradorClip) => {
      const problema = problemaDeClip(borrador);

      if (problema) return problema;

      muta((actual) => {
        const clip = creaClip(
          borrador,
          siguienteNumero(actual.clips),
          new Date().toISOString(),
        );

        /* De qué vídeo es. Con uno solo da igual, pero con dos partes
           abiertas es lo único que separa el minuto 3 de cada una. */
        const video = nombreDeFuente(actual.fuente);

        return {
          ...actual,
          clips: [...actual.clips, video ? { ...clip, video } : clip],
          abierta: true,
        };
      }, true);

      return null;
    },
    [muta, siguienteNumero],
  );

  /**
   * Mete de una vez los clips de un timeline importado (XML de SportsCode).
   *
   * Un solo paso de deshacer para todos: si el fichero no era el bueno, se
   * retira entero con una tecla. Van al vídeo que está delante, que es sobre
   * el que se importó.
   */
  const añadeImportados = useCallback(
    (lista: ClipImportado[], duracionVideoMs?: number) => {
      const validos = lista.filter(
        (uno) => problemaDeClip(uno.borrador) === null,
      );

      if (validos.length === 0) return 0;

      muta((actual) => {
        const video = nombreDeFuente(actual.fuente);
        const ahora = new Date().toISOString();

        let numero = siguienteNumero(actual.clips);

        const nuevos = validos.map((uno) => {
          const clip = creaClip(
            { ...uno.borrador, duracionVideoMs },
            numero++,
            ahora,
          );

          return {
            ...clip,
            tags: uno.tags,
            nota: uno.nota,
            ...(video ? { video } : {}),
          };
        });

        return { ...actual, clips: [...actual.clips, ...nuevos], abierta: true };
      }, true);

      return validos.length;
    },
    [muta, siguienteNumero],
  );

  /**
   * Mete o saca un vídeo de la exportación.
   *
   * No toca sus cortes: apartar un vídeo es no llevárselo esta vez, no
   * borrar lo codificado.
   */
  const ponVideoFuera = useCallback(
    (nombres: string | string[], fuera: boolean) => {
      muta((actual) => {
        const lista = new Set(actual.videosFuera ?? []);

        for (const nombre of Array.isArray(nombres) ? nombres : [nombres]) {
          if (fuera) lista.add(nombre);
          else lista.delete(nombre);
        }

        return { ...actual, videosFuera: [...lista] };
      });
    },
    [muta],
  );

  /** La carátula elegida, guardada con la sesión. `null` vuelve a la propuesta. */
  const ponCaratula = useCallback(
    (id: string | null) => {
      muta((actual) => ({ ...actual, caratula: id ?? undefined }));
    },
    [muta],
  );

  /**
   * Los cortes de inicio a fin de varios vídeos, de una sola vez.
   *
   * Al subir tres vídeos a la vez tienen que entrar los tres cortes, y en el
   * orden en el que se eligieron: medirlos por separado los metía según
   * fuera acabando cada medida, y un solo cambio es además un solo paso de
   * deshacer. Las reglas son las de `ponCorteCompleto`: una vez por vídeo, y
   * sólo si el vídeo no trae cortes.
   */
  const ponCortesCompletos = useCallback(
    (
      lista: { fuente: FuenteVideo; duracionMs: number }[],
      opciones: {
        /**
         * Aunque el vídeo ya tuviera su corte alguna vez.
         *
         * Es lo que pide elegir los vídeos A MANO: el 15/09/2026 la sesión del
         * Águilas tenía seis vídeos y sólo tres cortes, porque los otros tres
         * ya habían pasado por la sesión y al volver a elegirlos no entraban.
         * Lo que no fuerza es lo automático —la copia a la carpeta, la
         * adopción—: ahí un corte borrado a propósito no puede reaparecer.
         * Un vídeo que ya tiene cortes nunca recibe otro.
         */
        forzar?: boolean;
        /**
         * De quién es cada vídeo, por su nombre (25/12/2026): los clips de
         * Hudl de un jugador rival llegan como «RIVAL - JUGADOR - nn - …» y
         * su corte entero nace ya con el jugador y sus acciones como
         * etiquetas, en vez de como «Vídeo completo», que no es de nadie.
         */
        sujetoDe?: (nombre: string) => {
          jugadorId: string;
          jugadorNombre: string;
          jugadorDorsal?: number;
          tags?: string[];
        } | null;
      } = {},
    ) => {
      const validos = lista.filter(
        (uno) => uno.duracionMs > 0 && Boolean(nombreDeFuente(uno.fuente)),
      );

      if (validos.length === 0) return;

      muta((actual) => {
        const primero = nombreDeFuente(actual.videos[0]);

        const marcados = new Set(actual.videosConCorte);

        const ahora = new Date().toISOString();

        let clips = actual.clips;

        for (const { fuente, duracionMs } of validos) {
          const nombre = nombreDeFuente(fuente);

          if (marcados.has(nombre) && !opciones.forzar) continue;

          marcados.add(nombre);

          if (clips.some((clip) => (clip.video ?? primero) === nombre)) continue;

          const suyo = opciones.sujetoDe?.(nombre) ?? null;

          const clip = creaClip(
            suyo
              ? {
                  ...borradorVideoCompleto(duracionMs),
                  sujeto: "jugador",
                  jugadorId: suyo.jugadorId,
                  jugadorNombre: suyo.jugadorNombre,
                  jugadorDorsal: suyo.jugadorDorsal,
                }
              : borradorVideoCompleto(duracionMs),
            siguienteNumero(clips),
            ahora,
          );

          clips = [
            ...clips,
            { ...clip, video: nombre, ...(suyo?.tags?.length ? { tags: suyo.tags } : {}) },
          ];
        }

        return { ...actual, clips, videosConCorte: [...marcados] };
      }, true);
    },
    [muta, siguienteNumero],
  );

  /**
   * Le pone a un vídeo el corte de inicio a fin, si no lo tiene ya.
   *
   * Es lo que hace que abrir un vídeo baste: el corte que casi siempre se
   * quiere —el vídeo entero— ya está hecho, y quien necesite uno más corto lo
   * marca encima con el I y el O de siempre.
   *
   * Se hace una sola vez por vídeo (`videosConCorte`) y sólo si el vídeo no
   * trae cortes: al volver a un partido codificado no aparece nada nuevo, y
   * borrar el corte completo es definitivo.
   */
  const ponCorteCompleto = useCallback(
    (fuente: FuenteVideo, duracionMs: number) => {
      if (!(duracionMs > 0)) return;

      muta((actual) => {
        const nombre = nombreDeFuente(fuente);

        if (!nombre) return actual;

        if (actual.videosConCorte.includes(nombre)) return actual;

        const marcados = [...actual.videosConCorte, nombre];

        /* Los clips de antes de que existiera `video` son del primero. */
        const primero = nombreDeFuente(actual.videos[0]);

        const tieneClips = actual.clips.some(
          (clip) => (clip.video ?? primero) === nombre,
        );

        if (tieneClips) return { ...actual, videosConCorte: marcados };

        const clip = creaClip(
          borradorVideoCompleto(duracionMs),
          siguienteNumero(actual.clips),
          new Date().toISOString(),
        );

        /*
        | La sesión NO se da por abierta por esto.
        |
        | «Abierta» es lo que hace saltar el aviso de «quedó a medias» al
        | volver, y quien abre un vídeo para verlo no ha empezado a codificar
        | nada: el aviso lo enciende el primer corte marcado a mano.
        */
        return {
          ...actual,
          clips: [...actual.clips, { ...clip, video: nombre }],
          videosConCorte: marcados,
        };
      }, true);
    },
    [muta, siguienteNumero],
  );

  const actualizaClip = useCallback(
    (id: string, cambios: Partial<ClipCoding>, duracionVideoMs?: number) => {
      muta(
        (actual) => ({
          ...actual,
          clips: actual.clips.map((clip) =>
            clip.id === id
              ? recalculaClip({ ...clip, ...cambios }, {}, duracionVideoMs)
              : clip,
          ),
        }),
        true,
      );
    },
    [muta],
  );

  /** Pone o quita un descriptor (⇧1…⇧9). Entra en el deshacer. */
  const alternaDescriptor = useCallback(
    (id: string, nombre: string) => {
      muta(
        (actual) => ({
          ...actual,
          clips: actual.clips.map((clip) =>
            clip.id === id ? alternaTag(clip, nombre) : clip,
          ),
        }),
        true,
      );
    },
    [muta],
  );

  const borraClip = useCallback(
    (id: string) => {
      muta(
        (actual) => ({
          ...actual,
          clips: actual.clips.filter((clip) => clip.id !== id),
        }),
        true,
      );
    },
    [muta],
  );

  const duplicaClip = useCallback(
    (id: string) => {
      muta((actual) => {
        const original = actual.clips.find((clip) => clip.id === id);

        if (!original) return actual;

        const numero = siguienteNumero(actual.clips);

        return {
          ...actual,
          clips: [
            ...actual.clips,
            {
              ...original,
              id: `clip-${numero}-${Math.round(original.codingInicioMs)}`,
              numero,
              creadoEn: new Date().toISOString(),
            },
          ],
        };
      }, true);
    },
    [muta, siguienteNumero],
  );

  /* ------------------------------------------------------------ orden */

  /*
  | Reordenar entra en el deshacer de los clips, como borrar o duplicar.
  |
  | Un arrastre que cae donde no era es exactamente el fallo que el
  | `Backspace` tiene que poder retirar: mover una fila no es «ver» la lista de
  | otra forma, es cambiar el vídeo que va a salir.
  */
  const mueveClipA = useCallback(
    (id: string, destinoId: string, donde: "antes" | "despues") => {
      muta(
        (actual) => ({
          ...actual,
          clips: mueveClip(actual.clips, id, destinoId, donde),
        }),
        true,
      );
    },
    [muta],
  );

  /**
   * Devuelve al orden del partido. Con `ids`, sólo esos clips —los del vídeo
   * que está delante—, cada uno dentro de los huecos que ya ocupaban: el orden
   * hecho a mano en los otros vídeos de la sesión no se toca.
   */
  const ordenaClipsPorTiempo = useCallback(
    (ids?: string[]) => {
      muta((actual) => {
        if (!ids) return { ...actual, clips: ordenaPorTiempo(actual.clips) };

        const cuales = new Set(ids);

        const ordenados = ordenaPorTiempo(
          actual.clips.filter((clip) => cuales.has(clip.id)),
        );

        let siguiente = 0;

        return {
          ...actual,
          clips: actual.clips.map((clip) =>
            cuales.has(clip.id) ? ordenados[siguiente++] : clip,
          ),
        };
      }, true);
    },
    [muta],
  );

  const deshacer = useCallback(() => {
    /* Sólo los pasos de esta sesión: ver `historial`. */
    const propios = historial.current.filter((paso) => paso.clave === clave);

    const anterior = propios[propios.length - 1];

    if (!anterior) {
      historial.current = [];

      return false;
    }

    historial.current = propios.slice(0, -1);

    rehechos.current = [
      ...rehechos.current.filter((paso) => paso.clave === clave),
      { clave, clips: sesion.clips, escenas: sesion.escenas },
    ];

    muta((actual) => ({
      ...actual,
      clips: anterior.clips,
      escenas: anterior.escenas,
    }));

    return true;
  }, [clave, muta, sesion.clips, sesion.escenas]);

  const rehacer = useCallback(() => {
    const propios = rehechos.current.filter((paso) => paso.clave === clave);

    const siguiente = propios[propios.length - 1];

    if (!siguiente) {
      rehechos.current = [];

      return false;
    }

    rehechos.current = propios.slice(0, -1);

    historial.current = [
      ...historial.current
        .filter((paso) => paso.clave === clave)
        .slice(-(TOPE_DESHACER - 1)),
      { clave, clips: sesion.clips, escenas: sesion.escenas },
    ];

    muta((actual) => ({
      ...actual,
      clips: siguiente.clips,
      escenas: siguiente.escenas,
    }));

    return true;
  }, [clave, muta, sesion.clips, sesion.escenas]);

  /**
   * Vacía los cortes para empezar otro bloque, dejando los vídeos puestos.
   *
   * Un partido se codifica por tandas: se marcan los cortes de un jugador o de
   * un aspecto, se exportan o se suben, y se vuelve a empezar sobre el MISMO
   * vídeo. Hasta ahora eso era borrar los clips de uno en uno —veinte veces la
   * papelera— o cambiar de sesión y perder el vídeo abierto, la carátula y los
   * ajustes.
   *
   * Qué se lleva y qué no:
   *
   * - **Se va** lo del bloque terminado: los cortes, las pizarras pintadas
   *   sobre ellos y la marca de qué vídeos ya recibieron su corte de inicio a
   *   fin (`videosConCorte`), para que al vaciar vuelva a ofrecerse el vídeo
   *   entero como primer corte del bloque nuevo.
   * - **Se queda** todo lo que costó preparar: los vídeos abiertos, cuál está
   *   delante, la carátula elegida, los márgenes, los fps y la configuración.
   *
   * Entra en el deshacer, así que un vaciado por error se retira con el
   * `Backspace` de siempre —y ahora vuelven también las pizarras—. Devuelve lo
   * que se ha llevado para que la pantalla pueda decirlo.
   */
  const vaciaCortes = useCallback(() => {
    const llevado = { clips: sesion.clips.length, escenas: sesion.escenas.length };

    if (llevado.clips === 0 && llevado.escenas === 0) return llevado;

    muta(
      (actual) => ({
        ...actual,
        clips: [],
        escenas: [],
        videosConCorte: [],
        videosFuera: [],
        /* El aviso de «quedó a medias» sobra: el bloque se ha cerrado a
           propósito, no se ha dejado a medias. */
        abierta: false,
      }),
      true,
    );

    return llevado;
  }, [muta, sesion.clips.length, sesion.escenas.length]);

  /* ----------------------------------------------------- las listas */

  /*
  | Las listas van fuera del deshacer, como las pizarras: el Retroceso es del
  | marcado, y que deshaga «guardar la lista de la charla» sería una sorpresa.
  */
  const guardaLista = useCallback(
    (nombre: string, clipIds: string[]) => {
      const id = `lista-${Date.now().toString(36)}`;

      muta((actual) => ({
        ...actual,
        listas: [
          ...(actual.listas ?? []),
          { id, nombre: nombre.trim() || "Lista", clipIds: [...new Set(clipIds)] },
        ],
      }));

      return id;
    },
    [muta],
  );

  const borraLista = useCallback(
    (id: string) => {
      muta((actual) => ({
        ...actual,
        listas: (actual.listas ?? []).filter((lista) => lista.id !== id),
      }));
    },
    [muta],
  );

  /** Cambia el orden dentro de una lista; el de la sesión no se toca. */
  const mueveEnLista = useCallback(
    (
      listaId: string,
      id: string,
      destinoId: string,
      donde: "antes" | "despues",
    ) => {
      muta((actual) => ({
        ...actual,
        listas: (actual.listas ?? []).map((lista) => {
          if (lista.id !== listaId || id === destinoId) return lista;

          const resto = lista.clipIds.filter((uno) => uno !== id);
          const posicion = resto.indexOf(destinoId);

          if (posicion < 0) return lista;

          const corte = donde === "antes" ? posicion : posicion + 1;

          return {
            ...lista,
            clipIds: [...resto.slice(0, corte), id, ...resto.slice(corte)],
          };
        }),
      }));
    },
    [muta],
  );

  const quitaDeLista = useCallback(
    (listaId: string, id: string) => {
      muta((actual) => ({
        ...actual,
        listas: (actual.listas ?? []).map((lista) =>
          lista.id === listaId
            ? { ...lista, clipIds: lista.clipIds.filter((uno) => uno !== id) }
            : lista,
        ),
      }));
    },
    [muta],
  );

  /* --------------------------------------------------- las pizarras */

  /*
  | Las pizarras se guardan **fuera del deshacer de los clips**.
  |
  | El `Backspace` del coding tiene que borrar la última acción marcada, no la
  | última flecha pintada: son dos trabajos distintos y mezclarlos haría que
  | deshacer en mitad de un partido diera un resultado imprevisible. La pizarra
  | tiene su propio deshacer, dentro de la pizarra.
  */
  const guardaEscena = useCallback(
    (escena: EscenaTel) => {
      muta((actual) => {
        const existe = actual.escenas.some((una) => una.id === escena.id);

        /* De qué vídeo es, igual que un clip: `tMs` es un instante dentro de
           uno concreto. Lo que ya tuviera vídeo no se toca. */
        const suya: EscenaTel = escena.video
          ? escena
          : { ...escena, video: nombreDeFuente(actual.fuente) || undefined };

        return {
          ...actual,
          escenas: existe
            ? actual.escenas.map((una) => (una.id === suya.id ? suya : una))
            : [...actual.escenas, suya].sort((a, b) => a.tMs - b.tMs),
        };
      });
    },
    [muta],
  );

  /**
   * Cambiar algo de una pizarra ya pintada sin volver a pintarla.
   *
   * Lo que más se usa es el instante: marcando en directo la pausa se hace
   * medio segundo tarde, y hasta ahora el dibujo se quedaba clavado donde
   * cayó —para moverlo había que borrarlo y repetirlo—. Los dibujos van en
   * proporciones del lienzo, así que cambiar `tMs` no les hace nada: lo que
   * cambia es el fotograma de debajo.
   *
   * Si se toca el instante hay que **volver a ordenar**: la lista de pizarras
   * y la línea de tiempo dan por hecho que van en orden.
   */
  const ajustaEscena = useCallback(
    (escenaId: string, cambios: Partial<EscenaTel>) => {
      muta((actual) => {
        const escenas = actual.escenas.map((una) =>
          una.id === escenaId ? { ...una, ...cambios } : una,
        );

        return {
          ...actual,
          escenas:
            cambios.tMs === undefined
              ? escenas
              : [...escenas].sort((a, b) => a.tMs - b.tMs),
        };
      });
    },
    [muta],
  );

  /**
   * En qué cortes se reutiliza una pizarra, además de en el suyo.
   *
   * Se guarda en la escena y no en el clip porque la pizarra es lo que se
   * reparte: borrar un corte no puede llevarse por delante el dibujo, que es
   * la misma razón por la que las escenas viven en la sesión y no en el clip.
   */
  const ponClipsDeEscena = useCallback(
    (escenaId: string, clipIds: string[]) => {
      muta((actual) => ({
        ...actual,
        escenas: actual.escenas.map((una) =>
          una.id === escenaId
            ? { ...una, clipIds: clipIds.length > 0 ? clipIds : undefined }
            : una,
        ),
      }));
    },
    [muta],
  );

  const borraEscena = useCallback(
    (id: string) => {
      muta((actual) => ({
        ...actual,
        escenas: actual.escenas.filter((una) => una.id !== id),
      }));
    },
    [muta],
  );

  /*
  | Quita una pizarra sólo si se ha quedado sin dibujos (19/10/2026).
  |
  | «Pizarra» crea la escena en el acto, antes de pintar nada, y salir sin
  | dibujar la dejaba guardada: vacía, congelada de partida, y parando el
  | vídeo cada vez que se pasaba por ese minuto sin enseñar nada. Se mira
  | dentro del actualizador, con lo último guardado —el «Listo» del editor
  | guarda el último trazo justo antes de salir—, así que una pizarra con
  | algo dentro no se toca nunca.
  */
  const borraEscenaSiVacia = useCallback(
    (id: string) => {
      muta((actual) => {
        const suya = actual.escenas.find((una) => una.id === id);

        if (!suya || suya.dibujos.length > 0) return actual;

        return {
          ...actual,
          escenas: actual.escenas.filter((una) => una.id !== id),
        };
      });
    },
    [muta],
  );

  /* ------------------------------------------------------- la sesión */

  /**
   * Pone un vídeo delante. Si no estaba en la sesión, entra en la lista.
   *
   * Es el camino de siempre —elegir un vídeo— y ahora además no se pierde el
   * anterior: los dos quedan a un toque y cada uno con sus clips.
   */
  const ponFuente = useCallback(
    (fuente: FuenteVideo | null, fps?: number) => {
      muta((actual) => ({
        ...actual,
        fuente,
        videos: normalizaVideos(actual.videos, fuente),
        fps: fps && fps > 0 ? fps : actual.fps,
      }));
    },
    [muta],
  );

  /**
   * Añade varios vídeos de una vez y deja delante el primero de los nuevos.
   *
   * Abrir las dos partes de un partido es un solo gesto: se eligen los dos
   * ficheros y la sesión se queda con los dos. Los que ya estaban no se
   * duplican —se comparan por nombre— y si el mismo vídeo llega ahora por la
   * carpeta cuando antes era del disco, gana el de la carpeta, que es el que
   * el servidor puede cortar.
   */
  const añadeVideos = useCallback(
    (fuentes: FuenteVideo[]) => {
      if (fuentes.length === 0) return;

      muta((actual) => {
        const videos = normalizaVideos([...actual.videos, ...fuentes], actual.fuente);

        /* Se pone delante el primero de los que se acaban de abrir. */
        const nuevo =
          videos.find((video) => mismaFuente(video, fuentes[0])) ?? actual.fuente;

        return { ...actual, videos, fuente: nuevo };
      });
    },
    [muta],
  );

  /**
   * Saca un vídeo de la sesión.
   *
   * **No se lleva sus clips por delante**: si tiene alguno, no se quita y la
   * pantalla lo dice. Quitar un vídeo con veinte cortes dentro sería perder
   * media tarde de trabajo con un toque.
   */
  const quitaVideo = useCallback(
    (fuente: FuenteVideo) => {
      /* El updater de `muta` lo ejecuta React al renderizar, así que leerlo
         justo después devolvía siempre `false`: quien preguntara si se
         había quitado recibía un «no» con el vídeo ya fuera. */
      let quitado = false;

      muta((actual) => {
        const nombre = nombreDeFuente(fuente);

        const primero = nombreDeFuente(actual.videos[0]);

        const tieneClips = actual.clips.some(
          (clip) => (clip.video ?? primero) === nombre,
        );

        if (tieneClips) return actual;

        const videos = actual.videos.filter(
          (video) => nombreDeFuente(video) !== nombre,
        );

        quitado = true;

        return {
          ...actual,
          videos,
          /* Quitado del todo: si se vuelve a subir, vuelve a entrar con su
             corte de inicio a fin, como uno nuevo. */
          videosConCorte: actual.videosConCorte.filter((uno) => uno !== nombre),
          videosFuera: (actual.videosFuera ?? []).filter((uno) => uno !== nombre),
          fuente: mismaFuente(actual.fuente, fuente)
            ? (videos[0] ?? null)
            : actual.fuente,
        };
      });

      return quitado;
    },
    [muta],
  );

  const ponAjustes = useCallback(
    (cambios: Partial<Pick<SesionCoding, "preRollMs" | "postRollMs" | "fps">>) => {
      muta((actual) => ({ ...actual, ...cambios }));
    },
    [muta],
  );

  /** Cierra la sesión: es lo que apaga el aviso de «quedó a medias». */
  const cierra = useCallback(() => {
    muta((actual) => ({ ...actual, abierta: false }));
  }, [muta]);

  const abre = useCallback(() => {
    muta((actual) => ({ ...actual, abierta: true }));
  }, [muta]);

  return {
    sesion,
    status: doc.status,
    localOnly: doc.localOnly,
    lastSavedAt: doc.lastSavedAt,
    /** Hay clips marcados que todavía no están en el servidor. */
    sinGuardar: doc.sinGuardar,
    /** Manda ya lo pendiente (el botón «Guardar ahora» de la cabecera). */
    guardaYa: doc.guardaYa,
    añadeClip,
    añadeImportados,
    ponCorteCompleto,
    ponCortesCompletos,
    ponVideoFuera,
    ponCaratula,
    actualizaClip,
    borraClip,
    duplicaClip,
    mueveClipA,
    ordenaClipsPorTiempo,
    deshacer,
    rehacer,
    alternaDescriptor,
    vaciaCortes,
    guardaLista,
    borraLista,
    mueveEnLista,
    quitaDeLista,
    guardaEscena,
    ajustaEscena,
    ponClipsDeEscena,
    borraEscena,
    borraEscenaSiVacia,
    ponFuente,
    añadeVideos,
    quitaVideo,
    ponAjustes,
    abre,
    cierra,
  };
}

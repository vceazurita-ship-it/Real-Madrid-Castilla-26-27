"use client";

import { Antetitulo } from "@/components/ui/Migas";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Copy,
  FolderOpen,
  Loader2,
  Users,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  PresentationIcon,
  Trash2,
  TriangleAlert,
  Undo2,
  Check,
  FlaskConical,
  Wand2,
  ChevronDown,
  CircleHelp,
  MoreHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { confirmar } from "@/lib/avisos";
import { Desplegable, ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";

import Link from "next/link";
import { Sidebar } from "@/components/ui/sidebar";
import { AccesosDelRival } from "@/components/rivals/AccesosDelRival";
import { useAmenazaDelRival } from "@/components/rivals/AmenazaDelRival";
import { useDuelosClave, type DueloClave } from "@/hooks/useDuelosClave";
import { duelosPorPeso, sentidoDeLaConsigna } from "@/lib/duelos";
import { Topbar } from "@/components/ui/topbar";
import EstadoGuardado from "@/components/tactics/EstadoGuardado";
import OnceTitular from "@/components/tactics/OnceTitular";
import TacticsBoard from "@/components/tactics/TacticsBoard";
import { usePantallaCompleta } from "@/hooks/usePantallaCompleta";
import { usePlayers } from "@/hooks/usePlayers";
import { useRivalSquads } from "@/hooks/useRivalSquads";
import { useBajasPartido, type BajasPartido } from "@/hooks/useBajasPartido";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import type { ConBaja } from "@/lib/tactics/disponibilidad";
import {
  dosOnces,
  numerosDelOnce,
  DIBUJO_DE_PARTIDA,
} from "@/lib/tactics/dosOnces";
import { emptyDoc, normalizeDoc, tacticId } from "@/lib/tactics/helpers";
import { type RevisaSitio, bajasDelRival, escenasSinNumeroRepetido, fichasDeSuOnceMarcado, idEscenaOnces, onceIncompleto, oncesDeLaSemana, semanaActual, semanaSinHuella, tableroSinTocar } from "@/lib/tactics/oncesSemana";
import type { RivalSquad } from "@/lib/tactics/rivals";
import type { TacticsDoc } from "@/lib/tactics/types";
import { cn } from "@/lib/utils";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { useEscudos } from "@/components/data/graficas";
import { enlacesDelRival, useJornadasRivales } from "@/components/rivals/EnlacesDelRival";

interface BoardRef {
  id: string;
  nombre: string;
}

interface BoardIndex {
  boards: BoardRef[];
}

const EMPTY_INDEX: BoardIndex = { boards: [] };

/**
 * Cómo se llama el tablero al que lleva el enlace de la portada.
 *
 * Tiene el suyo propio a propósito. Poblar el tablero que estuviera abierto
 * —«Teruel CF», con el trabajo de la semana— sería meter veintidós fichas
 * encima de lo de alguien; y no poblar nada deja el enlace sin hacer lo que
 * promete. Con un tablero aparte las dos cosas se cumplen: la portada siempre
 * lleva a un campo con los dos onces puestos, y lo demás no se toca.
 */
const TABLERO_DE_ONCES = "Once 4-2-3-1";

/* El parámetro sólo existe en el navegador: en el servidor, no hay. */
function hayParametroOnce() {
  return new URLSearchParams(window.location.search).has("once");
}

function enBlanco() {
  return false;
}

function seSabraAlLlegar(avisa: () => void) {
  const aviso = setTimeout(avisa, 0);

  return () => clearTimeout(aviso);
}

export default function PizarraTacticaPage() {
  /*
  | Cuando la pantalla completa es la de toda la página —así se llega desde el
  | enlace de la portada, porque el navegador no deja cambiar de elemento sin
  | un gesto nuevo— el menú y la barra de arriba siguen ahí ocupando sitio, que
  | es justo lo que se venía a quitar. Mientras dure, se retiran ellos y el
  | encabezado, y el tablero se queda con la pantalla.
  |
  | Si la pantalla completa es la del propio tablero, todo esto queda fuera del
  | elemento y no se ve de todas formas: esconderlo no cambia nada y no hay que
  | distinguir los dos casos.
  */
  const { enPantallaCompleta: sinCromo } = usePantallaCompleta();

  /* El próximo partido, para el nombre con el que nace una pizarra nueva. */
  const [partido, setPartido] = useState<{ rival: string; fecha: string } | undefined>(undefined);

  useEffect(() => {
    let vivo = true;

    void semanaActual()
      .then((s) => {
        if (vivo && s) setPartido({ rival: s.rival, fecha: s.fecha });
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
    };
  }, []);

  /*
  | ¿Se llega desde la portada pidiendo los dos onces?
  |
  | Se lee de la barra de direcciones y no con `useSearchParams`: ése obliga a
  | envolver la página en un `Suspense` para poder prerenderizarla —el build
  | falla sin él— y aquí no hace falta tanto, porque esto no pinta nada: sólo
  | decide si un tablero vacío se puebla. Con la instantánea de servidor en
  | `false` no hay desajuste al hidratar, y el aviso de una vez hace que se
  | vuelva a mirar ya en el navegador.
  */
  const conOnces = useSyncExternalStore(seSabraAlLlegar, hayParametroOnce, enBlanco);

  /*
  |--------------------------------------------------------------------------
  | Y SI EL NAVEGADOR NO DA LA PANTALLA COMPLETA, SE LA DAMOS NOSOTROS
  |--------------------------------------------------------------------------
  |
  | El enlace de la portada la pide en el propio clic, que es la única forma de
  | que un navegador la conceda. En el ordenador y en Android la da; **el
  | Safari del iPhone no la da nunca** —sólo se la concede a los vídeos— y en
  | algunas tablets tampoco, así que se llegaba aquí con el menú, la barra de
  | arriba y el marco del navegador puestos y el campo del tamaño de una
  | postal: justo lo que el botón promete evitar.
  |
  | Si medio segundo después de llegar seguimos en ventana, el campo se abre
  | ocupando la pantalla entera por CSS (`PitchStage`, `fixed inset-0`), que no
  | necesita permiso de nadie. Se decide **una sola vez**: salir de la pantalla
  | completa de verdad más tarde no puede volver a abrir el campo encima.
  */
  const [pantallaNuestra, setPantallaNuestra] = useState(false);

  const decidido = useRef(false);

  useEffect(() => {
    if (!conOnces || decidido.current) return;

    if (sinCromo) {
      decidido.current = true;

      return;
    }

    const reloj = setTimeout(() => {
      decidido.current = true;

      setPantallaNuestra(true);
    }, 600);

    return () => clearTimeout(reloj);
  }, [conOnces, sinCromo]);

  const { players: plantillaDeLaHoja } = usePlayers();
  /* Quién no puede jugar el próximo partido: lo marcado aquí, no la columna ESTADO de la hoja (01/11/2026). */
  const { plantilla: players, bajas } = useBajasPartido(plantillaDeLaHoja);
  const { squads } = useRivalSquads();

  const {
    value: index,
    setValue: setIndex,
    status: estadoIndice,
    localOnly: indexLocalOnly,
  } = useRemoteDoc<BoardIndex>({
    key: "tactics:index",
    kind: "tactics-index",
    fallback: EMPTY_INDEX,
  });

  /*
  |--------------------------------------------------------------------------
  | NO SE TOCA LA LISTA HASTA QUE HA LLEGADO
  |--------------------------------------------------------------------------
  |
  | Mientras carga, `index` es el respaldo vacío. Crear una pizarra en ese
  | momento guardaba una lista con **sólo la nueva** y se llevaba por delante
  | las que había: pasó de verdad el 06/09/2026 y hubo que reconstruir la
  | lista a mano contra Supabase —los tableros no se pierden, porque cada uno
  | es su propio documento, pero desaparecen de la pantalla y nadie sabe por
  | qué—.
  |
  | Basta con no dejar escribir antes de tiempo. Es cuestión de un segundo, y
  | de un segundo depende no perder el trabajo de una temporada.
  |
  | Y tampoco se escribe cuando **no se ha podido preguntar al servidor y la
  | lista está vacía**: ahí el vacío no significa «no hay pizarras», significa
  | «no se sabe», y crear una encima borraría las que haya. Con la lista ya
  | cargada —aunque después se caiga la red— se sigue trabajando con
  | normalidad, que para eso está el modo local.
  */
  const listaCargada =
    estadoIndice !== "loading" && !(indexLocalOnly && (index?.boards ?? []).length === 0);

  const boards = useMemo(() => index?.boards ?? [], [index]);

  const [activeId, setActiveId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  /*
  | Con qué nace cada pizarra nueva (21/10/2026): en blanco, con los dos onces
  | ya puestos o como copia de otra. Cada tablero es su propio documento, así
  | que la copia no puede escribirse desde aquí: se le pasa al editor de la
  | pizarra nueva y él la guarda en cuanto sabe que su documento está vacío.
  */
  const [semillas, setSemillas] = useState<Record<string, TacticsDoc>>({});

  /** El documento de la pizarra abierta, para poder duplicarla. */
  const docAbierto = useRef<TacticsDoc | null>(null);

  // La primera pizarra se selecciona sola en cuanto llega el índice.
  useEffect(() => {
    if (activeId && boards.some((board) => board.id === activeId)) return;

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveId(boards[0]?.id ?? null);
  }, [boards, activeId]);

  const active = boards.find((board) => board.id === activeId) ?? null;

  /*
  | Llegando desde la portada se abre el tablero de los dos onces.
  |
  | Si no existe se crea —una sola vez, de ahí el cerrojo— y si ya está, se
  | selecciona y se deja como se dejó: quien pintó ahí el jueves se lo
  | encuentra el viernes. Los tableros con nombre propio no se rozan.
  */
  const onceAtendido = useRef(false);

  useEffect(() => {
    if (onceAtendido.current || !listaCargada) return;

    const suyo = boards.find((board) => board.nombre === TABLERO_DE_ONCES);

    /*
    | Desde el 13/10/2026 el tablero de los onces existe siempre (se rellena
    | solo cada semana): si no está, se crea aunque no se llegue desde la
    | portada. Lo que se selecciona sólo cambia si se llega desde la portada.
    */
    if (!conOnces) {
      if (suyo) return;

      onceAtendido.current = true;
      setIndex((actual) =>
        (actual?.boards ?? []).some((b) => b.nombre === TABLERO_DE_ONCES)
          ? actual
          : { boards: [{ id: tacticId("board"), nombre: TABLERO_DE_ONCES }, ...(actual?.boards ?? [])] },
      );

      return;
    }

    onceAtendido.current = true;

    /* Igual que la selección de la primera pizarra de más arriba: esto no es
       una cascada de renders, es una intención de navegación que se atiende
       una sola vez y se cierra con el cerrojo. */
    if (suyo) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveId(suyo.id);

      return;
    }

    const board: BoardRef = { id: tacticId("board"), nombre: TABLERO_DE_ONCES };

    setIndex((actual) => ({ boards: [...(actual?.boards ?? []), board] }));

     
    setActiveId(board.id);
  }, [boards, conOnces, listaCargada, setIndex]);

  /*
  | Llegando del Creador de tareas (24/12/2026): «Abrir en la pizarra táctica»
  | deja la tarea ya convertida (una escena por fase) en el sessionStorage y
  | abre `?desdeTarea=1`. Se crea SIEMPRE un tablero nuevo —con nombre que no
  | se repita— y la tarea entra como su semilla: nunca pisa uno que exista.
  | Se atiende una vez y se borra lo dejado.
  */
  const tareaAtendida = useRef(false);

  useEffect(() => {
    if (tareaAtendida.current || !listaCargada) return;
    if (!new URLSearchParams(window.location.search).has("desdeTarea")) return;

    tareaAtendida.current = true;

    let traida: { nombre?: string; doc?: TacticsDoc } | null = null;

    try {
      traida = JSON.parse(sessionStorage.getItem("rmcf-tarea-a-pizarra") ?? "null");
      sessionStorage.removeItem("rmcf-tarea-a-pizarra");
    } catch {
      traida = null;
    }

    window.history.replaceState(null, "", window.location.pathname);

    if (!traida?.doc) return;

    const propuesto = `Tarea · ${String(traida.nombre ?? "sin nombre").slice(0, 60)}`;
    const ocupados = new Set(boards.map((b) => b.nombre.trim().toLowerCase()));
    let nombre = propuesto;

    for (let n = 2; ocupados.has(nombre.trim().toLowerCase()); n += 1) nombre = `${propuesto} ${n}`;

    const board: BoardRef = { id: tacticId("board"), nombre };

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSemillas((antes) => ({ ...antes, [board.id]: { ...normalizeDoc(traida.doc, nombre), titulo: nombre } }));
    setIndex((actual) => ({ boards: [...(actual?.boards ?? []), board] }));
    setActiveId(board.id);
    toast.success(`Pizarra «${nombre}» creada con la tarea`, { description: "Una escena por fase, con sus flechas." });
  }, [boards, listaCargada, setIndex]);

  const createBoard = (como: "blanco" | "onces" | "copia" = "blanco") => {
    if (!listaCargada) return;

    const original = como === "copia" ? active : null;

    if (como === "copia" && (!original || !docAbierto.current)) return;

    /*
    | Nace con el nombre con el que saldrá su fichero (tercera vuelta,
    | 21/10/2026): «Pizarra 2» encabezaba la lista y la cabecera, y luego la
    | lámina salía con otro. El rival y el día del próximo partido, y si se
    | repite, con número.
    */
    const propuesto = original
      ? `${original.nombre} (copia)`
      : partido
        ? [partido.rival, como === "onces" ? "Los dos onces" : diaCorto(partido.fecha)].filter(Boolean).join(" · ")
        : `Pizarra ${boards.length + 1}`;

    const ocupados = new Set(boards.map((b) => b.nombre.trim().toLowerCase()));
    let nombre = propuesto;

    for (let n = 2; ocupados.has(nombre.trim().toLowerCase()); n += 1) nombre = `${propuesto} ${n}`;

    const board: BoardRef = { id: tacticId("board"), nombre };

    if (como === "onces") {
      const base = emptyDoc(board.nombre);

      const semilla: TacticsDoc = {
        ...base,
        scenes: [{ ...base.scenes[0], nombre: "Los dos onces", tokens: dosOnces(DIBUJO_DE_PARTIDA) }],
      };

      setSemillas((antes) => ({ ...antes, [board.id]: semilla }));
    }

    if (como === "copia" && docAbierto.current) {
      const copia = normalizeDoc(docAbierto.current, board.nombre);

      /* Las escenas con identificador nuevo; las fichas conservan el suyo, que es lo que anima. */
      const semilla: TacticsDoc = {
        ...copia,
        titulo: board.nombre,
        semanaOnces: undefined,
        scenes: copia.scenes.map((escena) => ({ ...escena, id: tacticId("scene") })),
      };

      setSemillas((antes) => ({ ...antes, [board.id]: semilla }));
    }

    /* Sobre lo que haya en ese momento, no sobre lo que se leyó al pintar. */
    setIndex((actual) => ({
      boards: [...(actual?.boards ?? []), board],
    }));

    setActiveId(board.id);
    toast.success(como === "copia" ? `Copia de «${original?.nombre}» creada` : "Pizarra creada");
  };

  const renameBoard = (id: string, nombre: string) => {
    if (!listaCargada) return;

    setIndex((actual) => ({
      boards: (actual?.boards ?? []).map((board) =>
        board.id === id ? { ...board, nombre } : board
      ),
    }));
  };

  /*
  | Eliminar se puede deshacer (19/10/2026). Era un clic en la papelera, sin
  | pregunta y sin vuelta atrás, justo al lado del lápiz de renombrar: la
  | pizarra desaparecía de la lista y, aunque su documento sigue guardado, no
  | había forma de volver a llegar a ella desde la pantalla. Ahora el aviso
  | trae «Deshacer», que la devuelve a su sitio de la lista.
  */
  const recuerdaDoc = useCallback((actual: TacticsDoc) => {
    docAbierto.current = actual;
  }, []);

  const deleteBoard = (id: string) => {
    if (!listaCargada) return;

    const posicion = boards.findIndex((board) => board.id === id);
    const quitada = boards[posicion];

    if (!quitada) return;

    setIndex((actual) => ({
      boards: (actual?.boards ?? []).filter((board) => board.id !== id),
    }));

    if (id === activeId) setActiveId(null);

    toast.success(`Pizarra «${quitada.nombre}» eliminada`, {
      duration: 8000,
      action: {
        label: "Deshacer",
        onClick: () => {
          setIndex((actual) => {
            const lista = actual?.boards ?? [];

            if (lista.some((board) => board.id === quitada.id)) return actual;

            const copia = [...lista];
            copia.splice(Math.min(posicion, copia.length), 0, quitada);

            return { boards: copia };
          });

          setActiveId(quitada.id);
        },
      },
    });
  };

  return (
    <main data-pizarra-tactica className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        {!sinCromo && <Sidebar />}

        <section className="flex min-w-0 flex-1 flex-col">
          {!sinCromo && <Topbar />}

          <div
            className={cn(
              "space-y-4",
              /* A la derecha, sitio para el botón flotante: tapaba el borde del tablero (16/11/2026, ronda 17). */
              sinCromo ? "p-2" : "py-6 pl-4 pr-4 sm:pl-6 sm:pr-20 lg:pl-10",
            )}
          >
            {!sinCromo && (
            <header>
              <p className="text-xs uppercase tracking-[0.32em] text-[#C8A96B] sm:text-[11px]">
                <Antetitulo />
              </p>

              {/* Misma cabecera que el resto de pantallas (02/11/2026, revisión de diseño). */}
              <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
                Pizarra táctica
              </h1>

              {/* Una línea (21/10/2026): eran tres y empujaban el campo fuera de la pantalla. */}
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-white/55">
                Fichas, flechas y escenas que se reproducen moviéndose: para la
                charla, el proyector y el grupo.
              </p>
            </header>
            )}

            {!sinCromo && indexLocalOnly && (
              <p className="flex items-start gap-2 rounded-2xl border border-amber-400/25 bg-amber-400/5 px-4 py-3 text-xs leading-relaxed text-amber-200/90">
                <TriangleAlert size={15} className="mt-0.5 shrink-0" />
                {/* Sin jerga de base de datos (19/10/2026): quien lo lee es el
                    cuerpo técnico, y casi siempre es falta de conexión. */}
                <span>
                  No hay conexión con el servidor: lo que hagas se guarda en
                  este dispositivo y se subirá solo cuando vuelva. Mientras
                  tanto, el resto del staff no verá estos cambios.
                </span>
              </p>
            )}

            <div
              className={cn(
                /* minmax(0, 1fr) y no «1fr» a secas (30/10/2026): la pista
                   implícita crecía con la barra de herramientas y a 390 px la
                   columna entera se iba unos 65 px a la derecha. */
                "grid grid-cols-[minmax(0,1fr)] items-start gap-5",
                !sinCromo && "xl:grid-cols-[260px_minmax(0,1fr)]",
              )}
            >
              {/* BIBLIOTECA */}

              {!sinCromo && (
              <aside
                data-export-hide
                className="rounded-3xl border border-white/10 bg-[#11161D] p-3 xl:sticky xl:top-6"
              >
                <div className="mb-3 flex items-center justify-between">
                  <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-white/45">
                    <FolderOpen size={13} className="text-[#C8A96B]" />
                    Pizarras
                  </p>

                  <span className="rounded-full bg-white/5 px-2 py-0.5 text-xs font-semibold tabular-nums text-white/55">
                    {boards.length}
                  </span>
                </div>

                {/* En el móvil la biblioteca se desliza en una fila: en columna
                    empujaba el campo hasta bien pasado el final de la pantalla. */}
                <div className="flex gap-1.5 overflow-x-auto pb-1 xl:block xl:space-y-1.5 xl:overflow-x-visible xl:pb-0">
                  {boards.length === 0 && (
                    <p className="w-full rounded-xl border border-dashed border-white/10 px-3 py-6 text-center text-[11px] text-white/35">
                      Todavía no hay ninguna pizarra
                    </p>
                  )}

                  {boards.map((board) => (
                    <div
                      key={board.id}
                      className={cn(
                        "flex shrink-0 items-center gap-1 rounded-xl border px-1 transition xl:shrink",
                        board.id === activeId
                          ? "border-[#C8A96B]/50 bg-[#C8A96B]/10"
                          : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"
                      )}
                    >
                      {renaming === board.id ? (
                        <input
                          autoFocus
                          defaultValue={board.nombre}
                          onBlur={(event) => {
                            renameBoard(board.id, event.target.value.trim() || board.nombre);
                            setRenaming(null);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") event.currentTarget.blur();
                            if (event.key === "Escape") setRenaming(null);
                          }}
                          className="min-w-0 max-w-[9rem] flex-1 rounded-lg bg-black/40 px-2 py-2 text-xs text-white outline-none xl:max-w-none"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setActiveId(board.id)}
                          className={cn(
                            "min-w-0 max-w-[9rem] flex-1 truncate px-2 py-2 text-left text-xs font-semibold xl:max-w-none",
                            board.id === activeId
                              ? "text-[#C8A96B]"
                              : "text-white/65"
                          )}
                        >
                          {board.nombre}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setRenaming(board.id)}
                        title="Renombrar"
                        aria-label={`Renombrar ${board.nombre}`}
                        className="rounded-lg p-1.5 text-white/30 transition hover:bg-white/10 hover:text-white"
                      >
                        <Pencil size={12} />
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteBoard(board.id)}
                        title="Eliminar (se puede deshacer)"
                        aria-label={`Eliminar ${board.nombre}`}
                        className="rounded-lg p-1.5 text-white/30 transition hover:bg-red-500/15 hover:text-red-300"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>

                {/* 17/12/2026 (2.ª vuelta, análisis): un primario «Nueva»; «Con los dos onces» y «Duplicar», en su «⋯». */}
                <div className="mt-3 flex items-stretch gap-1.5">
                  <button
                    type="button"
                    onClick={() => createBoard("blanco")}
                    disabled={!listaCargada}
                    title={listaCargada ? "Una pizarra nueva, con el campo vacío" : "Esperando a que cargue la lista…"}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.07] px-2 py-2.5 text-xs font-semibold text-white transition hover:border-[#C8A96B]/50 hover:text-[#C8A96B] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-white/20 disabled:hover:text-white/60"
                  >
                    <Plus size={14} />
                    <span>Nueva<span className="hidden sm:inline"> en blanco</span></span>
                  </button>

                  <Desplegable boton={<MoreHorizontal size={16} aria-hidden />} etiqueta="Más formas de crear una pizarra" ancho={260}>
                    {(cierra) => (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            cierra();
                            createBoard("onces");
                          }}
                          disabled={!listaCargada}
                          title={listaCargada ? "Una pizarra nueva con los dos equipos ya puestos en 4-2-3-1" : "Esperando a que cargue la lista…"}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-white/80 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                        >
                          <Users size={13} aria-hidden />
                          Nueva con los dos onces
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            cierra();
                            createBoard("copia");
                          }}
                          disabled={!listaCargada || !active}
                          title={active ? `Una copia de «${active.nombre}», con todas sus escenas` : "Abre una pizarra para duplicarla"}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-white/80 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                        >
                          <Copy size={13} aria-hidden />
                          Duplicar ésta
                        </button>
                      </>
                    )}
                  </Desplegable>
                </div>

                {/* Bajo los tres botones quedaba un hueco de toda la altura (16/11/2026, fútbol): ahí, los atajos de la presentación. */}
                {/* 17/12/2026 (estilo visual común, análisis): la lista de atajos, al ⓘ. */}
                <div className="mt-4 hidden items-center gap-1 border-t border-white/[0.06] pt-3 xl:flex [@media(pointer:coarse)]:!hidden">
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-white/50">Atajos</p>
                  <InfoTip etiqueta="Atajos de la presentación">
                    <span className="block"><b className="font-mono">→ / AvPág</b> siguiente escena</span>
                    <span className="block"><b className="font-mono">← / RePág</b> escena anterior</span>
                    <span className="block"><b className="font-mono">Espacio</b> reproducir</span>
                    <span className="block"><b className="font-mono">Ctrl+Z</b> deshacer</span>
                    <span className="block"><b className="font-mono">?</b> todos los atajos</span>
                  </InfoTip>
                </div>
              </aside>
              )}

              {/* TABLERO */}

              <div className="min-w-0 rounded-[30px] border border-[#C8A96B]/20 bg-gradient-to-b from-[#151B23] to-[#0E131A] p-2 shadow-[0_35px_90px_rgba(0,0,0,.5)] sm:p-5 [:root[data-theme=light]_&]:shadow-none">
                {active ? (
                  <BoardEditor
                    key={active.id}
                    boardId={active.id}
                    nombre={active.nombre}
                    roster={players}
                    bajas={bajas}
                    rivalSquads={squads}
                    conOnces={conOnces && active.nombre === TABLERO_DE_ONCES}
                    deLaSemana={active.nombre === TABLERO_DE_ONCES}
                    aPantallaCompleta={
                      pantallaNuestra && active.nombre === TABLERO_DE_ONCES
                    }
                    semilla={semillas[active.id]}
                    onDoc={recuerdaDoc}
                  />
                ) : (
                  <div className="flex flex-col items-center px-6 py-24 text-center">
                    <PresentationIcon size={38} className="text-white/20" />

                    <h2 className="mt-5 text-lg font-semibold text-white/80">
                      Crea tu primera pizarra
                    </h2>

                    <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/45">
                      Cada pizarra guarda sus propias escenas, fichas y dibujos.
                    </p>

                    <button
                      type="button"
                      onClick={() => createBoard("blanco")}
                      disabled={!listaCargada}
                      title={listaCargada ? undefined : "Esperando a que cargue la lista…"}
                      className="mt-6 inline-flex items-center gap-2 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-5 py-2.5 text-sm font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/20 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus size={16} />
                      {listaCargada ? "Nueva pizarra" : "Cargando…"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

function BoardEditor({
  boardId,
  nombre,
  roster,
  bajas,
  rivalSquads,
  conOnces = false,
  deLaSemana = false,
  aPantallaCompleta = false,
  semilla,
  onDoc,
}: {
  boardId: string;
  nombre: string;
  roster: ConBaja[];
  /** Las bajas del próximo partido: se marcan desde «Nuestro once». */
  bajas: BajasPartido;
  rivalSquads: RivalSquad[];
  /** Se ha llegado desde la portada: si el campo está vacío, se puebla. */
  conOnces?: boolean;
  /** Es el tablero de los onces: se rellena solo cada semana con los dos onces de verdad. */
  deLaSemana?: boolean;
  /** El campo se abre ocupando la pantalla. Ver `PitchStage`. */
  aPantallaCompleta?: boolean;
  /** Con qué nace: si su documento llega vacío, se guarda esto. */
  semilla?: TacticsDoc;
  /** Cada vez que cambia el documento, para poder duplicarlo desde la lista. */
  onDoc?: (doc: TacticsDoc) => void;
}) {
  const fallback = useMemo(() => emptyDoc(nombre), [nombre]);

  const { value, setValue, status, localOnly, sinGuardar, guardaYa } = useRemoteDoc<TacticsDoc>({
    key: `tactics:board:${boardId}`,
    kind: "tactics-board",
    fallback,
  });

  const doc = useMemo(() => normalizeDoc(value, nombre), [value, nombre]);

  /*
  | EL ONCE ES DE TODA LA APP (30/10/2026)
  |
  | El tablero de los onces no es una pizarra más: de él salen el once de
  | Emotion y el de la pizarra de ABP. Cambiarlo aquí los cambia allí. Para
  | probar otra alineación sin tocar nada, «Probar sin guardar» trabaja sobre
  | una copia que sólo vive en esta pantalla; al terminar se guarda para toda
  | la app o se descarta.
  */
  const [prueba, setPrueba] = useState<TacticsDoc | null>(null);
  /* El bloque de onces, plegado una vez relleno (16/11/2026, análisis): el lienzo sube. */
  const [oncesAbiertos, setOncesAbiertos] = useState(false);

  useEffect(() => {
    onDoc?.(doc);
  }, [doc, onDoc]);

  /*
  | La pizarra recién creada nace con su semilla en cuanto se sabe que su
  | documento está vacío (no antes: pintar sobre el respaldo mientras carga
  | machacaría lo que contestara el servidor).
  */
  const sembrada = useRef(false);

  useEffect(() => {
    if (!semilla || sembrada.current || status === "loading") return;

    sembrada.current = true;

    const vacia = doc.scenes.every((escena) => escena.tokens.length === 0 && escena.shapes.length === 0);

    if (vacia) setValue({ ...semilla, titulo: nombre });
  }, [doc.scenes, nombre, semilla, setValue, status]);

  /*
  |--------------------------------------------------------------------------
  | LOS DOS ONCES, YA PUESTOS
  |--------------------------------------------------------------------------
  |
  | Llegando desde la portada —`?once=1`— la pizarra se abre con los
  | veintidós colocados en 4-2-3-1 en vez de con el campo vacío: colocarlos a
  | mano delante del grupo son dos minutos de nada.
  |
  | **Sólo si la escena está vacía.** Un tablero con trabajo dentro no se toca
  | ni se le pregunta a nadie: quien entra por ese enlace y ya tenía algo
  | pintado se encuentra lo suyo, y para empezar de cero está «Nueva pizarra».
  | Y se hace una sola vez por visita, que si no, borrar una ficha la volvería
  | a poner en el siguiente render.
  */
  const yaSeIntento = useRef(false);

  /*
  |--------------------------------------------------------------------------
  | LOS ONCES DE LA SEMANA (13/10/2026)
  |--------------------------------------------------------------------------
  |
  | El tablero de los onces se rellena solo con nuestro último once
  | (Valoraciones) y el teórico del rival (Duelos → Plantillas → BeSoccer)
  | cada vez que cambia el próximo partido: el documento guarda para qué
  | semana se rellenó (`semanaOnces`). Dentro de la semana no se toca: lo
  | movido o dibujado se queda. «Rellenar otra vez» lo vuelve a poner a mano.
  |
  | Cada relleno, el automático y el de a mano, se puede deshacer (14/10/2026):
  | se guarda el tablero de antes y «Deshacer» lo devuelve. El deshacer de la
  | barra de herramientas no llega aquí, porque el relleno escribe el documento
  | por fuera de su historial.
  */
  const [fuentes, setFuentes] = useState<{ rival: string; nuestra: string; suya: string } | null>(null);
  /* Los de su once en una línea que nunca han jugado en Wyscout (28/12/2026, fútbol: Sgró, central, de delantero). */
  const [revisa, setRevisa] = useState<RevisaSitio[]>([]);
  const [rellenando, setRellenando] = useState(false);
  const [antesDelRelleno, setAntesDelRelleno] = useState<TacticsDoc | null>(null);
  const semanaMirada = useRef(false);
  const docVivo = useRef(doc);
  /* Los puntos de «Cómo le ganamos» del Plan, para precargarlos como escenas al rellenar (17/11/2026). */
  const notasDelPlan = useRef<string[]>([]);

  const rosterVivo = useRef(roster);

  useEffect(() => {
    docVivo.current = doc;
  }, [doc]);

  useEffect(() => {
    rosterVivo.current = roster;
  }, [roster]);

  /*
  | `siCompleta` (29/10/2026): el tablero de esta semana tiene menos de once
  | fichas con nombre en un equipo. Se rellena otra vez SÓLO si el relleno
  | nuevo trae más: si el motor tampoco llega a once (plantilla rival corta),
  | abrir la pizarra no puede borrar cada vez lo movido a mano.
  */
  const rellenaSemana = useCallback(
    async (forzar: boolean, siCompleta = false) => {
      setRellenando(true);

      try {
        const onces = await oncesDeLaSemana(roster);

        if (!onces) {
          if (forzar) toast.error("No encuentro el próximo partido en el calendario.");

          return;
        }

        setFuentes({ rival: onces.rival, nuestra: onces.fuenteNuestra, suya: onces.fuenteSuya });
        setRevisa(onces.revisa ?? []);

        const previo = normalizeDoc(docVivo.current, nombre);
        const conNombre = (tokens: TacticsDoc["scenes"][number]["tokens"] | undefined) => (tokens ?? []).filter((t) => (t.nombre ?? "").trim()).length;
        const mejora = (base: TacticsDoc) => conNombre(onces.tokens) > conNombre(base.scenes[0]?.tokens);
        /* 28/12/2026: la marca lleva detrás la huella de su colocación; aquí sólo cuenta la semana (lo de la colocación lo decide el aviso). */
        const toca = (base: TacticsDoc) => forzar || semanaSinHuella(base.semanaOnces) !== semanaSinHuella(onces.semana) || (siCompleta && mejora(base));

        if (toca(previo)) setAntesDelRelleno(previo);

        setValue((actual) => {
          const base = normalizeDoc(actual, nombre);

          if (!toca(base)) return base;

          return {
            ...base,
            semanaOnces: onces.semana,
            /* La huella en el id: así se sabe después si alguien lo ha tocado (08/11/2026). */
            /*
            | 17/11/2026 (ronda 19, jueces de fútbol): la escena 1 salía con «Qué se
            | cuenta» vacío. Ahora lleva el primer punto de «Cómo le ganamos» del
            | Plan de partido (el duelo que decide, lo suyo que hay que parar) y
            | cada punto más es otra escena con los mismos onces, lista para dibujar.
            */
            /*
            | 14/12/2026 (3.ª vuelta, fútbol): la escena de los onces cuenta cómo
            | salen («Así salen: tres atrás…», sin cifras y sólo con su once); los
            | puntos del Plan van cada uno en su escena detrás.
            */
            scenes: [
              {
                id: idEscenaOnces(onces.tokens),
                nombre: `Onces · ${onces.rival}`,
                tokens: onces.tokens,
                shapes: [],
                ...(onces.asiSalen ? { nota: onces.asiSalen } : notasDelPlan.current[0] ? { nota: notasDelPlan.current[0] } : {}),
              },
              ...notasDelPlan.current.slice(onces.asiSalen ? 0 : 1).map((nota, i) => ({
                id: `onces-plan-${i + 1}-${tacticId("scene")}`,
                nombre: nombreDeEscena(nota),
                tokens: onces.tokens,
                shapes: [],
                nota,
              })),
            ],
          };
        });

        if (forzar) toast.success("Onces de la semana puestos", { description: `${onces.fuenteNuestra} · ${onces.fuenteSuya}` });
      } catch (error) {
        console.error("[pizarra] onces de la semana", error);

        if (forzar) toast.error("No se han podido poner los onces");
      } finally {
        setRellenando(false);
      }
    },
    [nombre, roster, setValue],
  );

  /* El próximo partido, para el pie de la lámina y la portada del vídeo de cualquier pizarra. */
  const [partido, setPartido] = useState<{ rival: string; fecha: string; lado: "casa" | "fuera"; jornada?: number } | undefined>(undefined);
  /* 14/12/2026 (3.ª vuelta): sin partido en el calendario, la pizarra lo dice (estado vacío). */
  const [sinPartido, setSinPartido] = useState(false);

  /*
  | Los puntos de «Cómo le ganamos» que tienen orden y cifra (17/11/2026): el
  | duelo que decide, el segundo que más pesa y lo suyo que hay que parar, con
  | la misma cuenta que el Plan (useDuelosClave, useAmenazaDelRival).
  */
  const duelosDelPlan = useDuelosClave(deLaSemana ? (partido?.rival ?? "") : "");
  /* 14/12/2026 (2.ª vuelta, fútbol): sólo nombra a titulares de su once probable (el mismo de Duelos). */
  const titularesDelPlan = useMemo(() => (duelosDelPlan?.titularesSuyos ?? []).flatMap((j) => [j.nombre, j.wyscout ?? ""]).filter(Boolean), [duelosDelPlan]);
  const amenazaDelPlan = useAmenazaDelRival(deLaSemana ? (partido?.rival ?? "") : "", [], titularesDelPlan);
  useEffect(() => {
    /* El orden de lib/duelos.ts (`duelosPorPeso`) y la cifra del momento de la consigna, la de Duelos y el Plan (05/12/2026). */
    const duelos = duelosPorPeso(duelosDelPlan?.grupos);
    const deDuelo = notaDeDuelo;
    notasDelPlan.current = [
      ...duelos.slice(0, 1).map(deDuelo),
      /* 14/12/2026 (2.ª vuelta, fútbol): frase de vestuario, sin cifras; el dato está en el Plan. */
      /* 14/12/2026 (3.ª vuelta, fútbol): sin su once probable no se nombra a nadie de lo suyo (salía «Cerrar a Víctor García», que no es titular). */
      ...(titularesDelPlan.length ? amenazaDelPlan : []).slice(0, 1).map((a) => `${a.orden.charAt(0).toUpperCase()}${a.orden.slice(1)}.`),
      ...duelos.slice(1, 2).map(deDuelo),
    ].map((t) => t.slice(0, 280));
  }, [duelosDelPlan, amenazaDelPlan, titularesDelPlan]);

  useEffect(() => {
    let vivo = true;

    void semanaActual()
      .then((s) => {
        if (vivo && s) setPartido({ rival: s.rival, fecha: s.fecha, lado: s.lado, jornada: s.jornada || undefined });
        if (vivo && !s) setSinPartido(true);
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
    };
  }, []);

  /*
  | ¿Ha cambiado su once después de rellenar el tablero? (07/11/2026, fútbol):
  | el tablero tenía a Blazic y Yago Cantero y Plantillas/Duelos ya marcaban a
  | Carlos Abad y Miki Bosch. Se mira una vez por semana rellenada; si no
  | coinciden, un aviso con «Actualizar» (que es «Rellenar otra vez»).
  */
  const [suOnceDistinto, setSuOnceDistinto] = useState<string | null>(null);
  const autoActualizado = useRef(false);

  /* Rivales de baja que siguen en el tablero (08/11/2026): nunca se coloca a un lesionado sin decirlo. */
  const [bajasRival, setBajasRival] = useState<Map<string, { nombre: string; baja: string }>>(new Map());

  useEffect(() => {
    if (!deLaSemana || !partido?.rival) return;

    let vivo = true;

    void bajasDelRival(partido.rival)
      .then((m) => {
        if (vivo) setBajasRival(m);
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
    };
  }, [deLaSemana, partido?.rival]);

  const bajasEnTablero = deLaSemana
    ? (doc.scenes[0]?.tokens ?? []).filter((t) => t.kind === "away" && bajasRival.has(t.id)).map((t) => bajasRival.get(t.id)!)
    : [];

  useEffect(() => {
    if (!deLaSemana || !partido?.rival || !doc.semanaOnces || status === "loading") return;

    let vivo = true;
    const semana = doc.semanaOnces;

    void fichasDeSuOnceMarcado(partido.rival)
      .then(async (marcadasONulo) => {
        const tablero = new Set((docVivo.current.scenes[0]?.tokens ?? []).filter((t) => t.kind === "away").map((t) => t.id));

        if (!vivo) return;
        /*
        | 27/12/2026 (jueces): sin once marcado en Plantillas se salía aquí y el
        | tablero rellenado solo no se comparaba nunca con el once probable: el
        | del CE Europa seguía con Tito y Teto Martín mientras Ficha y Duelos
        | daban a Gori Gracia y Mascaró. Sin marcado, se compara con el motor.
        */
        const marcadas = marcadasONulo ?? new Set<string>();

        /*
        | 17/11/2026 (ronda 20, fútbol): con UN solo cambio (Olmedo marcado,
        | Usse Diao en el tablero) no avisaba, porque se pedían dos que faltasen
        | para no saltar con un marcado que no cabe o con lo cambiado en Duelos.
        | Ahora se compara con lo que daría el mismo motor que Duelos y
        | Plantillas: si falta uno solo de ese once, ya es otro once.
        */
        let distinto = [...marcadas].filter((id) => !tablero.has(id)).length >= 2;

        if (!distinto && rosterVivo.current.length > 0) {
          const esperado = await oncesDeLaSemana(rosterVivo.current).catch(() => null);

          if (!vivo) return;
          if (esperado && mismoClub(esperado.rival, partido.rival)) {
            setRevisa(esperado.revisa ?? []);
            distinto = esperado.tokens.some((t) => t.kind === "away" && t.id.startsWith("rival-") && !tablero.has(t.id));
            /*
            | 28/12/2026 (jueces): los mismos once pero en otro sitio (Coto de
            | central y Campeny de carrilero, al revés que la Ficha) también es
            | otro once: la huella de su colocación va en la marca.
            */
            if (!distinto && semanaSinHuella(esperado.semana) === semanaSinHuella(semana)) distinto = esperado.semana !== semana;
          }
        }

        /* Sin tocar desde el relleno: se actualiza solo, una vez por visita (08/11/2026, fútbol). */
        if (distinto && !autoActualizado.current && tableroSinTocar(docVivo.current.scenes)) {
          autoActualizado.current = true;
          void rellenaSemana(true);
          return;
        }

        setSuOnceDistinto(distinto ? semana : null);
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
    };
  }, [deLaSemana, partido?.rival, doc.semanaOnces, status, rellenaSemana, roster.length]);

  /* El tablero de los onces guardado con dos «6»: se arregla una vez al abrirlo (21/10/2026). */
  const numerosMirados = useRef(false);

  useEffect(() => {
    if (!deLaSemana || numerosMirados.current || status === "loading") return;

    numerosMirados.current = true;

    const arregladas = escenasSinNumeroRepetido(doc.scenes);

    if (arregladas) setValue({ ...doc, scenes: arregladas });
  }, [deLaSemana, doc, setValue, status]);

  /*
  | Las escenas del Plan ya guardadas (05/12/2026, jueces): la nota del duelo
  | llevaba la cifra más despegada (−33) y Duelos otra (−21), y los nombres se
  | cortaban («Marcar a M», «Joan»). Se ponen al día una vez al abrir, sólo si
  | nadie las ha tocado: la nota con el formato que escribe la pizarra y el
  | mismo duelo (misma orden y mismo título), y el nombre igual al que se le dio.
  */
  const escenasDelPlanMiradas = useRef(false);

  useEffect(() => {
    if (!deLaSemana || escenasDelPlanMiradas.current || status === "loading" || !duelosDelPlan) return;

    escenasDelPlanMiradas.current = true;

    const todos = [...duelosDelPlan.grupos.vigilar, ...duelosDelPlan.grupos.doble, ...duelosDelPlan.grupos.buscar].filter((d) => d.consigna);
    let cambia = false;
    const escenas = doc.scenes.map((escena) => {
      const nota = escena.nota ?? "";
      if (!nota) return escena;
      let nueva = nota;
      const m = nota.match(/^(.*) \((.+?)(?:, con (?:su|nuestro) balón)?: [+−]?\d+ en Duelos\)\.$/u);
      if (m) {
        const d = todos.find((x) => x.consigna.split(" (")[0] === m[1] && x.titulo === m[2]);
        /* 14/12/2026: sólo se reescribe si nadie la tocó (igual a la generada con cifra); así queda sin cifras. */
        if (d && (nota === notaDeDueloConCifra(d) || nota.startsWith(`${m[1]} (`))) nueva = notaDeDuelo(d).slice(0, 280);
      }
      /* 14/12/2026 (2.ª vuelta, fútbol): la de «lo suyo que hay que parar» con su dato y fuente, sólo la orden (la de ahora, con el titular). */
      else if (/^[^:]{8,}: .*\((?:Wyscout|Opta)[^)]*\)\.$/u.test(nota)) {
        const a = titularesDelPlan.length ? amenazaDelPlan[0] : undefined;
        nueva = a ? `${a.orden.charAt(0).toUpperCase()}${a.orden.slice(1)}.` : `${nota.split(": ")[0]}.`;
      }
      const delPlan = escena.id.startsWith("onces-plan-");
      const nombre =
        delPlan && ((escena.nombre ?? "") === nombreViejoDeEscena(nota) || ((escena.nombre ?? "").endsWith("…") && escena.nombre === nombreConPuntosDeEscena(nota)))
          ? nombreDeEscena(nueva)
          : escena.nombre;
      if (nueva === nota && nombre === escena.nombre) return escena;
      cambia = true;

      return { ...escena, nota: nueva, nombre };
    });

    if (cambia) setValue({ ...doc, scenes: escenas });
  }, [deLaSemana, doc, duelosDelPlan, amenazaDelPlan, titularesDelPlan, setValue, status]);

  useEffect(() => {
    if (!deLaSemana || semanaMirada.current || status === "loading" || localOnly || roster.length === 0) return;

    semanaMirada.current = true;

    void semanaActual().then((s) => {
      if (!s) return;

      if (s.semana !== semanaSinHuella(doc.semanaOnces)) void rellenaSemana(false);
      /* Misma semana pero con menos de once en un equipo: no se da por bueno (29/10/2026). */
      else if (onceIncompleto(doc.scenes[0]?.tokens)) void rellenaSemana(false, true);
    });
  }, [deLaSemana, status, localOnly, roster.length, doc.semanaOnces, doc.scenes, rellenaSemana]);

  useEffect(() => {
    if (deLaSemana || !conOnces || yaSeIntento.current) return;

    /* Esperar a que llegue lo guardado: pintar sobre el respaldo vacío
       machacaría el tablero en cuanto el servidor contestara. Sin servidor
       (07/10/2026), tampoco: lo que hay delante puede ser el vacío de
       partida o una copia vieja, y los onces irían a la cola encima del
       tablero de verdad. Se intenta cuando vuelva. */
    if (status === "loading" || localOnly) return;

    yaSeIntento.current = true;

    const primera = doc.scenes[0];

    if (!primera) return;

    if (primera.tokens.length === 0 && primera.shapes.length === 0) {
      setValue((actual) => {
        const base = normalizeDoc(actual, nombre);

        const [escena, ...resto] = base.scenes;

        return {
          ...base,
          scenes: [{ ...escena, tokens: dosOnces(DIBUJO_DE_PARTIDA) }, ...resto],
        };
      });

      return;
    }

    /*
    | El tablero ya estaba pintado: se le ponen los números.
    |
    | Los primeros onces se colocaron con el puesto dentro de la ficha —«MCD»,
    | «DFC»—, que ni se lee de lejos ni distingue a los dos que lo comparten.
    | Aquí se cambia **sólo el rótulo** de las fichas que puso la propia
    | plataforma (`once-home-…`, `once-away-…`), en todas las escenas: lo que
    | alguien haya movido, dibujado o añadido se queda como está.
    */
    const numeros = numerosDelOnce(DIBUJO_DE_PARTIDA);

    const leToca = (token: { id: string; label: string; nombre?: string }) =>
      numeros[token.id] !== undefined &&
      (numeros[token.id] !== token.label || Boolean(token.nombre));

    if (!doc.scenes.some((escena) => escena.tokens.some(leToca))) return;

    setValue((actual) => {
      const base = normalizeDoc(actual, nombre);

      return {
        ...base,
        scenes: base.scenes.map((escena) => ({
          ...escena,
          tokens: escena.tokens.map((token) =>
            leToca(token)
              ? { ...token, label: numeros[token.id], nombre: undefined }
              : token,
          ),
        })),
      };
    });
  }, [conOnces, deLaSemana, doc, localOnly, nombre, setValue, status]);

  /*
  | A pantalla completa se lleva **el tablero con su título y su estado**, no
  | sólo el campo: quien dibuja delante del grupo quiere saber que lo que hace
  | se está guardando, y a media charla no hay ocasión de salir a comprobarlo.
  */
  const { marco, enPantallaCompleta, disponible, alterna } =
    usePantallaCompleta<HTMLDivElement>();

  /*
  | EL BOTÓN ⋮ NO SE PLANTA EN EL CAMPO (29/10/2026)
  |
  | En el móvil el menú de herramientas flotante (`MenuFlotante`, abajo a la
  | derecha) caía encima del campo, al lado del lateral: se tocaba sin querer
  | al mover una ficha y tapaba al jugador. Mientras el lienzo está a la vista
  | se esconde con una regla `:has` (como se hizo con `.modal-veil`); al bajar
  | o subir fuera del campo vuelve. Sólo en el móvil: en el portátil va en el
  | margen y no estorba. Exportar la pizarra tiene su botón propio.
  */
  const lienzo = useRef<HTMLDivElement | null>(null);
  const [lienzoALaVista, setLienzoALaVista] = useState(false);

  /* El rival del tablero de los onces, para la tira de accesos (16/11/2026, ronda 18). */
  const rivalDelTablero = deLaSemana ? fuentes?.rival || partido?.rival || "" : "";
  /* 14/12/2026 (2.ª vuelta, marketing): el escudo del rival en la cabecera. */
  const escudoDe = useEscudos();
  const escudoRival = rivalDelTablero ? escudoDe(rivalDelTablero) : null;
  /* 14/12/2026 (3.ª vuelta, marketing): el Plan de partido con su `?rival=` (el ID de su jornada), junto al título. */
  const jornadasRivales = useJornadasRivales();
  const planDelRival = rivalDelTablero ? enlacesDelRival(jornadasRivales, rivalDelTablero, partido?.fecha)[0]?.href ?? "" : "";
  const hrefPlan = planDelRival && planDelRival !== "/match-preparation" ? planDelRival : `/match-preparation?equipo=${encodeURIComponent(rivalDelTablero)}`;

  useEffect(() => {
    const nodo = lienzo.current;

    if (!nodo || typeof IntersectionObserver === "undefined") return;

    const vigia = new IntersectionObserver(([entrada]) => setLienzoALaVista(Boolean(entrada?.isIntersecting)), { threshold: 0.2 });

    vigia.observe(nodo);

    return () => vigia.disconnect();
  }, []);

  /* «Onces de la semana», para el panel «Más» del tablero (28/12/2026). */
  const panelOnces = deLaSemana ? (
    <section aria-label="Onces de la semana" className="rounded-2xl border border-[#C8A96B]/20 bg-[#C8A96B]/[0.05] px-3 py-2 text-[12px] text-white/65">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">Onces de la semana</span>
        <span className="text-white/60">De dónde sale cada once, rellenar otra vez y probar sin guardar</span>
      </p>
          <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
            {/* En el móvil, en su propia fila: al lado de los botones se quedaba en una palabra por renglón. */}
            {/* Tres renglones (16/11/2026, ronda 17): nuestro once, el suyo con su etiqueta, y cómo se cambia. */}
            {/*
              Plegado (20/11/2026, jueces de análisis y marketing): de dónde
              sale cada once se lee al abrir; a la vista, cómo se cambia y una
              sola acción principal, «Rellenar otra vez».
            */}
            <span className="min-w-0 sm:flex-1">
              {doc.semanaOnces && <b className="block font-semibold text-white/85">Toca dos veces una ficha para cambiar al jugador.</b>}
              <details className="min-w-0">
                <summary className="cursor-pointer select-none text-white/65 hover:text-white">De dónde sale cada once</summary>
                <span className="mt-1 block space-y-0.5">
              {fuentes ? (
                <>
                  <span className="block"><b className="font-semibold text-white/85">Castilla</b>, hacia la derecha: {fuentes.nuestra}.</span>
                  <span className="block">
                    {/* Su plantilla a un toque, con el rival puesto (16/11/2026, ronda 18). */}
                    <Link
                      href={`/rivals?equipo=${encodeURIComponent(fuentes.rival)}`}
                      title={`La plantilla de ${fuentes.rival}, con su once probable`}
                      className="font-semibold text-white/85 underline decoration-white/30 underline-offset-2 hover:text-white"
                    >
                      {fuentes.rival}
                    </Link>
                    , hacia la izquierda:{" "}
                    {/* Sin «probable once probable» (16/11/2026, ronda 17). */}
                    {/^once probable marcado/i.test(fuentes.suya)
                      ? `su once probable, marcado en Plantillas rivales${fuentes.suya.replace(/^once probable marcado en plantillas rivales/i, "")}`
                      : `${fuentes.suya.charAt(0).toLowerCase()}${fuentes.suya.slice(1)}`}
                    .
                  </span>
                </>
              ) : (
                <span className="block">
                  {doc.semanaOnces
                    ? `Nuestro once y el suyo para el ${diaYLugar(
                        doc.semanaOnces.split("|")[0],
                        rivalSquads.find((s) => mismoClub(s.equipo, doc.semanaOnces!.split("|")[1] ?? ""))?.equipo ?? doc.semanaOnces.split("|")[1],
                        partido,
                      )}.`
                    : "Se rellenan solos cada semana con nuestro último once y el teórico del rival."}
                </span>
              )}
                </span>
              </details>
            </span>
            {/*
              16/11/2026 (marketing): arriba sólo el tablero y las acciones. Las
              leyendas y el «quién lo lee» van tras el icono de ayuda; «Probar sin
              guardar», en «Más»; y un único botón primario, «Rellenar otra vez».
            */}
            <span className="flex flex-wrap items-center gap-2">
            <details className="relative">
              <summary
                className="inline-flex cursor-pointer list-none items-center rounded-full border border-white/15 p-1.5 text-white/70 transition hover:bg-white/[0.06] hover:text-white [&::-webkit-details-marker]:hidden"
                title="Qué es cada ficha y quién usa este once"
                aria-label="Ayuda del tablero"
              >
                <CircleHelp size={14} />
              </summary>
              <div className="absolute right-0 z-30 mt-2 w-72 space-y-2 rounded-xl border border-white/10 bg-[#11161C] p-3 text-[12px] leading-snug text-white/75 shadow-xl">
                <p className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full border-2" style={{ background: "#F8FAFC", borderColor: "#0B0F14" }} aria-hidden /> Ficha blanca: Castilla
                </p>
                <p className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full border-2" style={{ background: "#1E293B", borderColor: "#F87171" }} aria-hidden /> Ficha oscura con borde rojo: rival
                </p>
                <p>Este once lo leen también Emocional, Duelos, Plan de partido, el once de Data análisis y el balón parado (pizarra y marcas del córner): lo que cambies aquí se guarda y les llega.</p>
                <p>En el móvil, cada ficha lleva el dorsal; bajo el campo va la lista «dorsal → nombre» de los dos onces, y al tocar una ficha sale su nombre.</p>
                <p>Los que salen sin número no tienen dorsal publicado en la plantilla del Castilla (juveniles y licencias de otro equipo).</p>
              </div>
            </details>
            <button
              type="button"
              onClick={async () => {
                /* Con aviso propio antes de pisar lo movido (16/11/2026, jueces); se puede deshacer igual. */
                if (
                  !tableroSinTocar(doc.scenes) &&
                  !(await confirmar({
                    titulo: "¿Rellenar otra vez los dos onces?",
                    texto: "Lo que hayas movido en el tablero se sustituye por nuestro último once y el del rival. Luego se puede deshacer en «Más».",
                    aceptar: "Rellenar",
                    cancelar: "Dejarlo como está",
                  }))
                )
                  return;
                void rellenaSemana(true);
              }}
              disabled={rellenando}
              title="Vuelve a poner solos nuestro último once y el del rival. Se puede deshacer."
              className="inline-flex items-center gap-1.5 rounded-full bg-[#C8A96B] px-3.5 py-1.5 font-bold text-[#0B0F14] transition hover:brightness-110 disabled:opacity-50"
            >
              {rellenando ? <Loader2 size={12} className="animate-spin" /> : <Wand2 size={12} />}
              Rellenar otra vez
            </button>
            {(!prueba || antesDelRelleno) && (
              <details className="relative">
                <summary
                  className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 font-semibold text-white/70 transition hover:bg-white/[0.06] hover:text-white [&::-webkit-details-marker]:hidden"
                  title="Más acciones del once"
                >
                  <MoreHorizontal size={14} />
                  Más
                </summary>
                <div className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-white/10 bg-[#11161C] p-2 shadow-xl">
                  {/* «Deshacer» del relleno, en el mismo menú (16/11/2026, marketing): un solo botón a la vista. */}
                  {antesDelRelleno && (
                    <button
                      type="button"
                      onClick={(e) => {
                        (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");
                        setValue(antesDelRelleno);
                        setAntesDelRelleno(null);
                        toast.success("Tablero como estaba antes del relleno");
                      }}
                      className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] text-white/80 transition hover:bg-white/[0.06]"
                    >
                      <Undo2 size={14} className="mt-0.5 shrink-0" />
                      <span>
                        <b className="block font-semibold">Deshacer el relleno</b>
                        <span className="text-white/55">El tablero vuelve a como estaba.</span>
                      </span>
                    </button>
                  )}
                  {!prueba && (
                  <button
                    type="button"
                    onClick={(e) => {
                      (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");
                      setPrueba(doc);
                      setOncesAbiertos(true);
                    }}
                    title="Cambia el once sólo en esta pantalla; al terminar decides si se guarda"
                    className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] text-white/80 transition hover:bg-white/[0.06]"
                  >
                    <FlaskConical size={14} className="mt-0.5 shrink-0 text-amber-300" />
                    <span>
                      <b className="block font-semibold">Probar sin guardar</b>
                      <span className="text-white/55">Cambia el once sólo aquí; al terminar decides si se guarda.</span>
                    </span>
                  </button>
                  )}
                </div>
              </details>
            )}
            </span>
          </div>
    </section>
  ) : null;

  return (
    <div
      ref={marco}
      className={cn(
        "space-y-4",
        /* En grande el elemento es la pantalla entera: sin fondo propio se
           vería el negro del navegador por los lados. */
        enPantallaCompleta &&
          "h-full overflow-auto bg-[#0E131A] p-4 sm:p-8",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* El partido en la cabecera (11/11/2026, marketing): no sólo «Once 4-2-3-1». */}
        <h2 className="flex min-w-0 flex-wrap items-center gap-x-2 text-lg font-semibold">
          {escudoRival && !enPantallaCompleta && (
            // eslint-disable-next-line @next/next/no-img-element -- escudo pequeño por el proxy propio
            <img src={escudoRival} alt="" className="h-7 w-7 shrink-0 object-contain" />
          )}
          {nombre}
          {deLaSemana && partido?.rival && partido.fecha && (
            <span className="ml-2 text-sm font-normal text-white/55">
              · {partido.jornada ? `J${partido.jornada} · ` : ""}{diaYLugar(partido.fecha, rivalSquads.find((s) => mismoClub(s.equipo, partido.rival))?.equipo ?? partido.rival, partido, true)}
            </span>
          )}
        </h2>

        {/*
          17/12/2026 (estilo visual común, jueces): un botón oro (Pantalla completa),
          el Plan al lado y el resto de enlaces del rival en «Ir a ▾»; el aviso de
          «su once no es el de Plantillas», pastilla ámbar con «Actualizar» aquí.
        */}
        <div className="flex flex-wrap items-center gap-2">
        {deLaSemana && suOnceDistinto && suOnceDistinto === doc.semanaOnces && !rellenando && (
          <span className="inline-flex items-center gap-1">
            <Pastilla color={ESTADO.medio} titulo="Su once del tablero, o dónde juega cada uno, no es el de la Ficha y Duelos">Su once no es el de la Ficha</Pastilla>
            <InfoTip etiqueta="Por qué sale este aviso">Su once del tablero no es el de la Ficha del rival y Duelos: faltan titulares o alguno está en otro sitio (la colocación del campograma de /rivals). Actualízalo para que la charla enseñe el mismo.</InfoTip>
            <button
              type="button"
              onClick={() => {
                setSuOnceDistinto(null);
                void rellenaSemana(true);
              }}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-white/15 px-2.5 text-[12px] font-semibold text-white/85 transition hover:bg-white/[0.07] hover:text-white"
            >
              <Wand2 size={12} />
              Actualizar
            </button>
          </span>
        )}
        {/*
          28/12/2026 (fútbol): un titular suyo en una línea que nunca ha jugado
          (Marcel Sgró, central en Wyscout, de delantero). La escena de los
          onces no lo da por hecho; aquí se pide revisarlo en la Ficha.
        */}
        {deLaSemana && rivalDelTablero && revisa.length > 0 && !enPantallaCompleta && (
          <span className="inline-flex max-w-full flex-wrap items-center gap-1">
            <Pastilla color={ESTADO.medio} titulo="Colocado donde Wyscout no lo ha visto jugar nunca">
              Revisa a {revisa.map((r) => r.nombre).join(" y ")}
            </Pastilla>
            <InfoTip etiqueta="Por qué hay que revisarlo">
              {revisa.map((r) => `${r.nombre} sale ${r.donde} en su once probable y en Wyscout sólo ha jugado de ${r.jugo} (${r.posiciones}).`).join(" ")}{" "}
              Por eso la escena de los onces no dice «Así salen…». Colócalo en la Ficha del rival (o cambia la ficha aquí, tocándola dos veces) y pulsa «Actualizar» o «Rellenar otra vez».
            </InfoTip>
            <Link
              href={`/rivals?equipo=${encodeURIComponent(rivalDelTablero)}`}
              title={`El once probable de ${rivalDelTablero} en la Ficha del rival`}
              className="inline-flex min-h-[30px] items-center rounded-full border border-white/15 px-2.5 text-[12px] font-semibold text-white/85 transition hover:bg-white/[0.07] hover:text-white"
            >
              Ficha ›
            </Link>
          </span>
        )}
        {/* El plan del mismo partido, al lado (05/12/2026, marketing): las notas de las escenas salen de su «Cómo le ganamos». */}
        {rivalDelTablero && !enPantallaCompleta && (
          <Link
            href={hrefPlan}
            title={`El Plan de partido contra ${rivalDelTablero}`}
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-white/15 px-3 text-[12px] font-semibold text-white/85 transition hover:bg-white/[0.07] hover:text-white"
          >
            Plan de partido
          </Link>
        )}
        {/* Los duelos de estos dos onces (17/11/2026, ronda 20) y la tira de accesos del rival (20/11/2026), en un solo menú. */}
        {rivalDelTablero && !enPantallaCompleta && (
          <Desplegable boton={<>Ir a <ChevronDown size={13} aria-hidden /></>} etiqueta={`Ir a otra pantalla de ${rivalDelTablero}`} ancho={340}>
            {(cierra) => (
              <div className="space-y-2 p-1">
                <Link
                  href={`/duelos?equipo=${encodeURIComponent(rivalDelTablero)}`}
                  onClick={cierra}
                  role="menuitem"
                  title={`Nuestro once contra el de ${rivalDelTablero}, duelo a duelo`}
                  className="block rounded-lg px-2.5 py-2 text-white/85 hover:bg-white/[0.06] hover:text-white"
                >
                  Ver duelos de este once
                </Link>
                <AccesosDelRival equipo={rivalDelTablero} aqui="/pizarra-tactica" />
              </div>
            )}
          </Desplegable>
        )}
        {disponible && (
          <button
            type="button"
            onClick={() => alterna()}
            title={
              enPantallaCompleta
                ? "Volver al tamaño normal (o pulsa Escape)"
                : "Ver la pizarra a pantalla completa"
            }
            className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-[#C8A96B] px-3 text-[12px] font-semibold text-[#0B0F14] transition hover:bg-[#d6ba80]"
          >
            {enPantallaCompleta ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {enPantallaCompleta ? "Salir" : "Pantalla completa"}
          </button>
        )}

        {/* El estado del guardado: botón para guardar o reintentar cuando hay algo pendiente. */}
        <EstadoGuardado
          status={status}
          localOnly={localOnly}
          sinGuardar={sinGuardar}
          onGuardar={() => void guardaYa()}
          ocultoSiGuardado
        />
        </div>
      </div>

      {/*
        La tira de accesos del rival bajo la cabecera, como en el resto de
        pantallas del rival (20/11/2026, jueces de análisis y marketing): Sus
        goles en vídeo, Cómo le marcan, Plan, Plantilla, ABP… con el rival puesto.
      */}
      {/* 17/12/2026: la tira va ahora dentro de «Ir a ▾», en la cabecera. */}

      {!deLaSemana && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/60" aria-label="Leyenda de colores">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border-2" style={{ background: "#F8FAFC", borderColor: "#0B0F14" }} aria-hidden /> Ficha blanca: Castilla
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border-2" style={{ background: "#1E293B", borderColor: "#F87171" }} aria-hidden /> Ficha oscura con borde rojo: rival
          </span>
        </p>
      )}

      {/*
        14/12/2026 (3.ª vuelta, análisis): plegado tras su rótulo.
        28/12/2026 (jueces de análisis, fútbol y marketing): «Onces de la
        semana» va dentro de «Más», en la barra del tablero (`panelOnces`): el
        campo tiene que verse entero sin bajar en un portátil.
      */}

      {deLaSemana && prueba && (
          <div className="flex flex-col gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/[0.08] px-3 py-2.5 text-[12px] sm:flex-row sm:items-center">
            <span className="min-w-0 flex-1 text-white/80">
              <b className="mr-1 font-semibold text-amber-300">Modo prueba.</b>
              Lo que cambies no se guarda ni afecta al resto de la app.
            </span>
            <span className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setValue(prueba);
                  setPrueba(null);
                  toast.success("Once guardado: Emocional, Duelos, Plan de partido, Data análisis y el balón parado ya lo usan");
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#C8A96B] px-3.5 py-1.5 text-[11px] font-bold text-[#0B0F14] transition hover:brightness-110"
              >
                <Check size={13} />
                Guardar para toda la app
              </button>
              <button
                type="button"
                onClick={() => {
                  setPrueba(null);
                  toast("Prueba descartada: el once vuelve a ser el guardado");
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3.5 py-1.5 text-[11px] font-semibold text-white/75 transition hover:bg-white/[0.06] hover:text-white"
              >
                <Undo2 size={13} />
                Descartar
              </button>
            </span>
          </div>
      )}



      {/* 14/12/2026 (2.ª vuelta, análisis): la pizarra vacía dice qué hacer, no se queda en un campo en blanco. */}
      {!enPantallaCompleta && !deLaSemana && (doc.scenes ?? []).every((s) => !(s.tokens ?? []).length && !(s.shapes ?? []).length) && (
        <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[13px] leading-snug text-white/70">
          <b className="text-white/85">Pizarra en blanco.</b> Pon fichas con «Propio», «Rival» y «Balón» en la barra de encima del campo, o abre la pizarra «Once 4-2-3-1» de la lista: se rellena sola cada semana con nuestro último once y el probable del rival.
        </p>
      )}

      {/*
        14/12/2026 (3.ª vuelta, análisis): el tablero de los onces sin once o
        sin rival dice por qué y qué hacer, en vez de enseñar un campo a medias.
      */}
      {!enPantallaCompleta && deLaSemana && !rellenando && status !== "loading" && (() => {
        const fichas = (prueba ?? doc).scenes[0]?.tokens ?? [];
        const conNombre = (kind: "home" | "away") => fichas.filter((t) => t.kind === kind && (t.nombre ?? "").trim()).length;
        const sinNuestro = conNombre("home") === 0;
        const sinSuyo = conNombre("away") === 0;
        if (!sinNuestro && !sinSuyo) return null;
        return (
          <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-[13px] leading-snug text-white/70">
            <b className="text-white/85">{sinNuestro && sinSuyo ? "Aún no hay onces en el tablero." : sinNuestro ? "Falta nuestro once." : "Falta el once del rival."}</b>{" "}
            {sinPartido
              ? "No hay próximo partido en el calendario: sin rival no se puede proponer su once. Pon fichas con «Propio» y «Rival» en la barra de encima del campo."
              : sinSuyo && !sinNuestro
                ? `Su once sale del once probable de Ficha del rival${rivalDelTablero ? ` (${rivalDelTablero})` : ""}: márcalo allí o pulsa «Rellenar otra vez» en «Más › Onces de la semana», encima del campo.`
                : "Nuestro once sale del último partido en Valoraciones y el suyo, de Ficha del rival. Pulsa «Rellenar otra vez» en «Más › Onces de la semana», encima del campo, para ponerlos."}
          </p>
        );
      })()}

      <div ref={lienzo} data-lienzo-pizarra={lienzoALaVista ? "a-la-vista" : undefined}>
        <TacticsBoard
          doc={prueba ?? doc}
          onChange={prueba ? setPrueba : setValue}
          aPantallaCompleta={aPantallaCompleta}
          roster={roster}
          rivalSquads={rivalSquads}
          partido={partido}
          sentidoAtaque={deLaSemana ? "derecha" : undefined}
          barraEnDosNiveles
          extraEnMas={panelOnces}
          hint="Para animar: duplica la escena, mueve las fichas en la copia y pulsa ▶. Para presentar: pantalla completa y → (o el mando) avanza la jugada escena a escena."
        />
      </div>

      {/*
        En el móvil las fichas sólo llevan el dorsal (17/11/2026, ronda 20,
        fútbol): debajo del campo, la leyenda «dorsal → nombre» de los dos
        onces, para enseñarlo en la charla sin tocar ficha por ficha.
      */}
      {deLaSemana && (() => {
        const fichas = (prueba ?? doc).scenes[0]?.tokens ?? [];
        const lado = (kind: "home" | "away") =>
          fichas
            .filter((t) => t.kind === kind && (t.nombre ?? "").trim())
            .sort((a, b) => (Number(a.label) || 99) - (Number(b.label) || 99));
        const nuestro = lado("home");
        const suyo = lado("away");

        if (!nuestro.length && !suyo.length) return null;

        return (
          /* 17/12/2026 (estilo visual común, fútbol): plegado en el móvil; abierto, lo de antes. */
          <details className="px-1 text-[12px] leading-snug text-white/70 sm:hidden" aria-label="Dorsal y nombre de cada ficha">
            <summary className="cursor-pointer select-none font-semibold text-white/80">
              Dorsales y nombres <span className="font-mono tabular-nums text-white/50">{nuestro.length + suyo.length}</span>
            </summary>
            <div className="mt-1 space-y-1">
            {nuestro.length > 0 && <p><b className="font-semibold text-white/85">Castilla:</b> {nuestro.map((t) => `${t.label} ${sinMayusculas(t.nombre ?? "")}`).join(" · ")}</p>}
            {suyo.length > 0 && (
              <p>
                <b className="font-semibold text-white/85">{rivalDelTablero || "Rival"}:</b>{" "}
                {/* Cada rival, a su ficha con el jugador ya elegido (27/11/2026, ronda 9). */}
                {suyo.map((t, i) => (
                  <span key={t.id}>
                    {i > 0 && " · "}
                    {rivalDelTablero ? (
                      <Link
                        href={`/scout-rival-individual?equipo=${encodeURIComponent(rivalDelTablero)}&jugador=${encodeURIComponent(t.nombre ?? "")}`}
                        className="underline decoration-white/25 underline-offset-2 hover:text-white"
                      >
                        {t.label} {sinMayusculas(t.nombre ?? "")}
                      </Link>
                    ) : (
                      `${t.label} ${sinMayusculas(t.nombre ?? "")}`
                    )}
                  </span>
                ))}
              </p>
            )}
            </div>
          </details>
        );
      })()}


      {/* Cambiar el once en uno o dos toques, y la propuesta para el próximo partido (01/11/2026).
          27/11/2026 (jueces, ronda 9): debajo del campo; en el móvil el tablero salía tras 600 px de texto.
          Plegado (16/11/2026, análisis): relleno, se abre a mano; en modo prueba, abierto. */}
      {deLaSemana && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02]">
          <button
            type="button"
            onClick={() => setOncesAbiertos((v) => !v)}
            aria-expanded={oncesAbiertos || Boolean(prueba)}
            className="flex w-full items-center justify-between gap-2 py-2 pl-3 pr-16 text-left text-[12px] font-semibold text-white/75 sm:pr-3"
          >
            <span>Nuestro once, para entrar y no disponibles</span>
            <ChevronDown size={14} className={cn("shrink-0 transition", (oncesAbiertos || prueba) && "rotate-180")} aria-hidden />
          </button>
          {(oncesAbiertos || prueba || !doc.semanaOnces) && (
            <div className="px-1 pb-1">
              <OnceTitular
                key={prueba ? "prueba" : "guardado"}
                doc={prueba ?? doc}
                onChange={prueba ? setPrueba : setValue}
                roster={roster}
                bajas={bajas}
                rival={partido?.rival}
              />
            </div>
          )}
        </div>
      )}

      {/*
        Los avisos del once rival, como pie del tablero y no encima (08/11/2026,
        jueces): arriba empujaban el campo hacia abajo.
      */}
      {deLaSemana && bajasEnTablero.length > 0 && (
        <div className="flex flex-col gap-1.5 px-1 text-[12px] text-white/70">
          {bajasEnTablero.length > 0 && (
            <p className="min-w-0">
              {/* 17/12/2026 (estilo visual común): el estado en pastilla, el texto en tinta. */}
              <Pastilla color={ESTADO.mal}>De baja y en el tablero</Pastilla>{" "}
              {bajasEnTablero.map((b) => `${b.nombre} (${b.baja})`).join(", ")}. Toca dos veces su ficha para cambiarlo.
            </p>
          )}
        {/* El aviso de «su once no es el de Plantillas» sube a la cabecera, en pastilla (17/12/2026). */}
        </div>
      )}

      <style>{`@media (max-width: 639px) { body:has([data-lienzo-pizarra="a-la-vista"]) [data-menu-flotante] { opacity: 0; pointer-events: none; transform: translateY(16px); transition: opacity .2s, transform .2s; } }`}</style>
    </div>
  );
}

/*
| «USSE DIAO» → «Usse Diao» (20/11/2026, jueces de fútbol): la hoja de los
| rivales viene en mayúsculas; en el campo ya se escribía como en el resto de
| la app y al pie, no. La misma regla que la ficha del campo.
*/
function sinMayusculas(nombre: string) {
  const limpio = nombre.trim().replace(/\s+/g, " ");

  return limpio && limpio === limpio.toUpperCase() && /\p{Lu}{2}/u.test(limpio)
    ? limpio.toLowerCase().replace(/(^|[\s.'-])(\p{L})/gu, (_, antes: string, letra: string) => antes + letra.toUpperCase())
    : limpio;
}

const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

/** «domingo 25 en Algeciras» o «domingo 25 contra el Algeciras CF», como lo diría el cuerpo técnico. */
/** «domingo 25»: como lo dice el cuerpo técnico. */
function diaCorto(fecha: string) {
  const dia = new Date(`${fecha}T12:00:00`);

  if (Number.isNaN(dia.getTime())) return "";

  return dia.toLocaleDateString("es-ES", { weekday: "long", day: "numeric" }).replace(",", "");
}

/* `conMes` (14/12/2026, 3.ª vuelta, marketing): en la cabecera, «domingo 20/12», con la jornada delante. */
function diaYLugar(fecha: string, rival: string, partido?: { rival: string; fecha: string; lado: "casa" | "fuera" }, conMes = false) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const nombre = anio && mes && dia ? `${DIAS_SEMANA[new Date(anio, mes - 1, dia, 12).getDay()]} ${dia}${conMes ? `/${String(mes).padStart(2, "0")}` : ""}` : fecha;
  const lado = partido && partido.fecha === fecha ? partido.lado : undefined;

  if (lado === "casa") return `${nombre} en casa contra el ${rival}`;
  if (lado === "fuera") return `${nombre} en el campo del ${rival}`;

  return `${nombre} contra el ${rival}`;
}

/*
| UNA CIFRA, LA DE DUELOS (05/12/2026, jueces de análisis y fútbol): la nota de
| la escena 1 decía «−33 en Duelos» (la cifra más despegada) y Duelos enseña
| −21 (la del momento de la consigna, `sentidoDeLaConsigna`). Ahora la nota
| lleva la misma cifra que Duelos y el Plan, y dice de qué momento sale.
*/
function firmaDuelo(v: number | null) {
  return v == null ? "" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v))}`;
}

/*
| 14/12/2026 (2.ª vuelta, fútbol): la nota de la escena es una frase de vestuario,
| sin cifras («Mario Rivas: no esperar parado a Juárez; tomar distancia antes de
| que arranque»). La cifra y su base siguen en Duelos y en el Plan.
*/
function notaDeDuelo(d: DueloClave) {
  return `${d.consigna.split(" (")[0].replace(/\.$/, "")}.`;
}

/** La nota de antes, con la cifra entre paréntesis: para reconocer las escenas ya escritas así. */
function notaDeDueloConCifra(d: DueloClave) {
  const sentido = sentidoDeLaConsigna(d);
  const v = sentido === "sin" ? d.sinBalon : d.conBalon;

  return `${d.consigna.split(" (")[0]} (${d.titulo}, ${sentido === "sin" ? "con su balón" : "con nuestro balón"}: ${firmaDuelo(v)} en Duelos).`;
}

/*
| El nombre de una escena sacada del Plan (05/12/2026, fútbol y marketing): se
| cortaba en el primer punto o dos puntos («Marcar a M», «Joan»). Ahora es la
| orden entera: la del duelo hasta su paréntesis («Joan: sacar el balón…») y la
| de lo suyo hasta los dos puntos que abren el dato, con un tope de 60 letras
| cortado por palabra.
*/
function nombreDeEscena(nota: string) {
  const delDuelo = /en Duelos\)\.$/.test(nota);
  /* Las notas nuevas no llevan cifra: la orden entera (sin el punto final). */
  const sinCifra = !delDuelo && !/\d/.test(nota);
  const orden = (delDuelo || sinCifra ? nota.split(" (")[0] : nota.split(" (")[0].split(": ")[0]).replace(/\.$/, "").trim();
  if (orden.length <= 60) return orden;

  /*
  | 28/12/2026 (marketing): los títulos de la tira salían cortados con «…». Se
  | corta en una pausa natural (coma, «para», «cuando», «y»…) que deje una orden
  | entera; la frase completa sigue en «Qué se cuenta».
  */
  const corte = orden.slice(0, 61);
  const pausas = [", ", " para ", " cuando ", " porque ", " sin ", " con ", " y ", " que "];
  const enPausa = Math.max(...pausas.map((p) => corte.lastIndexOf(p)));

  if (enPausa >= 20) return orden.slice(0, enPausa).trim();

  const espacio = corte.lastIndexOf(" ");

  return (espacio > 30 ? corte.slice(0, espacio) : corte.slice(0, 60)).trim();
}

/** El nombre de antes del 28/12/2026 (cortado con «…»), para ponerlo al día si nadie lo ha cambiado. */
function nombreConPuntosDeEscena(nota: string) {
  const delDuelo = /en Duelos\)\.$/.test(nota);
  const sinCifra = !delDuelo && !/\d/.test(nota);
  const orden = (delDuelo || sinCifra ? nota.split(" (")[0] : nota.split(" (")[0].split(": ")[0]).replace(/\.$/, "").trim();
  if (orden.length <= 60) return orden;
  const corte = orden.slice(0, 60);
  const espacio = corte.lastIndexOf(" ");

  return `${espacio > 30 ? corte.slice(0, espacio) : corte}…`;
}

/** El nombre que daba la versión anterior a una escena del Plan, para saber si nadie lo ha cambiado. */
function nombreViejoDeEscena(nota: string) {
  return nota.split(/[:.(]/)[0].slice(0, 40);
}

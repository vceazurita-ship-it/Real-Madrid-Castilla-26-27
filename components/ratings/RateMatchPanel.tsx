"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { nombrePuesto } from "@/lib/posiciones";
import {
  CalendarPlus,
  Check,
  ChevronDown,
  Eraser,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Pencil,
  EyeOff,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { formatRating, ratingColor, ratingColorAlpha } from "@/lib/ratings/compute";
import { formatMatchDate, matchId, matchLabel } from "@/lib/ratings/matches";
import { lineaDe } from "@/lib/ratings/pitch";
import {
  AREA_KEYS,
  AREA_LABELS,
  AreaKey,
  MatchMeta,
  PlayerRating,
  RatingsSeason,
  clampRating,
  emptyRating,
  hasContent,
  isResolved,
  marcadorDe,
} from "@/lib/ratings/types";
import { huecosDelUltimoOnce } from "@/lib/tactics/ultimoOnce";
import { Player } from "@/types/player";

import { RatingSlider } from "./RatingSlider";
import {
  EmptyState,
  Field,
  GhostButton,
  GoldButton,
  Panel,
  RatingBadge,
  SegmentedControl,
  inputClass,
} from "./ui";
import { confirmar } from "@/lib/avisos";

type Draft = Record<string, PlayerRating>;

const LINES: { key: string; label: string }[] = [
  { key: "por", label: "Porteros" },
  { key: "def", label: "Defensas" },
  { key: "med", label: "Centrocampistas" },
  { key: "del", label: "Ataque" },
];

/* 19/10/2026: misma lectura que el campograma. Con la lista cerrada que había,
   un portero escrito «1» en la hoja se valoraba entre los centrocampistas. */
const lineOf = (position: string) => lineaDe(position);

function normalize(value: string) {
  return (value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function draftFromSeason(season: RatingsSeason, id: string): Draft {
  const stored = season.matches[id];

  if (!stored) return {};

  /* Copia profunda: el borrador se edita sin tocar el histórico cargado. */
  return Object.fromEntries(
    Object.entries(stored.players).map(([playerId, entry]) => [
      playerId,
      { ...entry, areas: { ...entry.areas } },
    ])
  );
}

/**
 * El borrador de partida de un partido que aún no tiene valoraciones
 * guardadas (24/10/2026): titulares = el once de la pizarra (el mismo reparto
 * de `huecosDelUltimoOnce`) con 90 minutos, y los jugadores que no son del
 * Castilla, «sin valorar». Todo se puede cambiar a mano.
 */
/* ---------- copia en el aparato de lo no guardado (16/11/2026) ---------- */

const claveCopia = (id: string) => `valoraciones:sin-guardar:${id}`;
const oyentesCopia = new Set<() => void>();
const avisaCopia = () => oyentesCopia.forEach((fn) => fn());

function suscribeCopia(fn: () => void) {
  oyentesCopia.add(fn);
  window.addEventListener("storage", fn);

  return () => {
    oyentesCopia.delete(fn);
    window.removeEventListener("storage", fn);
  };
}

/** La copia sin guardar de un partido, si la hay en este navegador. */
function useCopiaSinGuardar(id: string): { en: string; draft: Draft } | null {
  const crudo = useSyncExternalStore(
    suscribeCopia,
    () => {
      try {
        return id ? localStorage.getItem(claveCopia(id)) : null;
      } catch {
        return null;
      }
    },
    () => null,
  );

  return useMemo(() => {
    if (!crudo) return null;

    try {
      const v = JSON.parse(crudo) as { en?: string; draft?: Draft };

      return v.en && v.draft && Object.keys(v.draft).length ? { en: v.en, draft: v.draft } : null;
    } catch {
      return null;
    }
  }, [crudo]);
}

function borradorPorDefecto(season: RatingsSeason, players: Player[]): Draft {
  if (players.length === 0) return {};

  const draft: Draft = {};
  const { huecos } = huecosDelUltimoOnce(season, players);

  for (const id of Object.values(huecos)) {
    if (id) draft[id] = { ...emptyRating(id), starter: true, minutes: 90 };
  }

  for (const player of players) {
    if (player.esCastilla !== false || draft[player.id]) continue;

    draft[player.id] = { ...emptyRating(player.id), unrated: true };
  }

  return draft;
}

export function RateMatchPanel({
  players,
  season,
  matches,
  saving,
  onSave,
  onDelete,
  onEditMatch,
  onHideMatch,
  hiddenMatches = [],
  onCreateMatch,
  initialMatchId,
  onSucio,
}: {
  players: Player[];
  season: RatingsSeason;
  matches: MatchMeta[];
  saving: boolean;
  onSave: (match: MatchMeta, draft: Draft) => Promise<boolean>;
  onDelete: (matchId: string) => Promise<boolean>;
  /** Corregir fecha, rival, competición o resultado de un partido guardado. */
  onEditMatch?: (matchId: string, cambios: Partial<MatchMeta>) => Promise<boolean>;
  /** Quitar de la lista un partido del calendario, o volver a ponerlo. */
  onHideMatch?: (matchId: string, oculto: boolean) => Promise<boolean>;
  hiddenMatches?: MatchMeta[];
  onCreateMatch: (match: MatchMeta) => void;
  initialMatchId?: string | null;
  /**
   * Avisa a la página de si hay valoraciones sin guardar.
   *
   * Aquí dentro ya se avisaba al recargar y al cambiar de partido, pero no al
   * cambiar de pestaña ni al irse por el menú, que desmontan el panel entero
   * con el borrador dentro.
   */
  onSucio?: (sucio: boolean) => void;
}) {
  /* Partido más reciente por defecto: es el que casi siempre se va a valorar. */
  const ordered = useMemo(() => [...matches].reverse(), [matches]);

  const [pickedId, setPickedId] = useState(initialMatchId ?? "");

  const [search, setSearch] = useState("");
  const [line, setLine] = useState("todas");
  const [status, setStatus] = useState<"todos" | "hechos" | "pendientes">(
    "todos"
  );
  const [statusStamp, setStatusStamp] = useState(0);
  const [expanded, setExpanded] = useState<string | null>(null);

  const pickStatus = (next: typeof status) => {
    setStatus(next);

    /* Volver a pulsar el filtro rehace la foto fija de abajo. */
    setStatusStamp((value) => value + 1);
  };

  const [showNewMatch, setShowNewMatch] = useState(false);
  const [editandoPartido, setEditandoPartido] = useState(false);

  /* Sin elección explícita se valora el último partido del calendario. */
  const selectedId = pickedId || ordered[0]?.id || "";

  const selected = useMemo(
    () => matches.find((match) => match.id === selectedId) ?? null,
    [matches, selectedId]
  );

  /*
  | El borrador se sincroniza durante el render, no en un efecto: se rehace
  | al cambiar de partido y cuando llega un histórico nuevo del servidor,
  | pero nunca pisa lo que se está escribiendo.
  */
  const semilla = useMemo(
    () => (season.matches[selectedId] ? null : borradorPorDefecto(season, players)),
    [season, selectedId, players],
  );

  /* Cambia cuando llega la plantilla o el histórico: rehace el de partida. */
  const semillaKey = semilla ? Object.keys(semilla).length : -1;

  const nuevoBorrador = (): Draft =>
    season.matches[selectedId] ? draftFromSeason(season, selectedId) : (semilla ?? {});

  const [state, setState] = useState<{
    matchId: string;
    season: RatingsSeason;
    draft: Draft;
    dirty: boolean;
    semillaKey: number;
  }>({ matchId: selectedId, season, draft: nuevoBorrador(), dirty: false, semillaKey });

  if (
    state.matchId !== selectedId ||
    ((state.season !== season || state.semillaKey !== semillaKey) && !state.dirty)
  ) {
    setState({
      matchId: selectedId,
      season,
      draft: nuevoBorrador(),
      dirty: false,
      semillaKey,
    });
  }

  const draft = state.draft;
  const dirty = state.dirty;

  const patchDraft = (mutate: (draft: Draft) => Draft) => {
    setState((previous) => ({
      ...previous,
      draft: mutate(previous.draft),
      dirty: true,
    }));
  };

  const update = (playerId: string, patch: Partial<PlayerRating>) => {
    patchDraft((previous) => {
      const base = previous[playerId] ?? emptyRating(playerId);

      return { ...previous, [playerId]: { ...base, ...patch } };
    });
  };

  /*
  | «Sin valorar» y la nota son excluyentes: marcarlo borra la nota que hubiera
  | y poner una nota lo desmarca. Si no, quedaría un registro que dice a la vez
  | «vale 7» y «no se le valora», y cada pantalla elegiría una de las dos.
  */
  const setUnrated = (playerId: string, unrated: boolean) =>
    update(
      playerId,
      unrated ? { unrated: true, rating: 0 } : { unrated: false },
    );

  const setRating = (playerId: string, rating: number) =>
    update(playerId, rating > 0 ? { rating, unrated: false } : { rating });

  const updateArea = (playerId: string, key: AreaKey, value: number) => {
    patchDraft((previous) => {
      const base = previous[playerId] ?? emptyRating(playerId);

      return {
        ...previous,
        [playerId]: {
          ...base,
          areas: { ...base.areas, [key]: clampRating(value) },
        },
      };
    });
  };

  /* Marcar titular sin minutos casi siempre significa noventa: se rellena solo. */
  const toggleStarter = (playerId: string) => {
    patchDraft((previous) => {
      const base = previous[playerId] ?? emptyRating(playerId);
      const starter = !base.starter;

      return {
        ...previous,
        [playerId]: {
          ...base,
          starter,
          minutes: starter && !base.minutes ? 90 : base.minutes,
        },
      };
    });
  };

  const clearPlayer = (playerId: string) => {
    patchDraft((previous) => {
      const next = { ...previous };

      delete next[playerId];

      return next;
    });
  };

  /* Cambiar de partido tira el borrador: se avisa antes de perderlo. */
  const changeMatch = async (nextId: string) => {
    if (
      dirty &&
      !(await confirmar(
        "Hay valoraciones sin guardar en este partido. Si cambias de partido se perderán. ¿Continuar?"
      ))
    ) {
      return;
    }

    setPickedId(nextId);
  };

  const discard = async () => {
    if (!(await confirmar("¿Descartar los cambios y volver a lo guardado?"))) return;

    setState({
      matchId: selectedId,
      season,
      draft: nuevoBorrador(),
      dirty: false,
      semillaKey,
    });
  };

  /*
  | COPIA EN EL APARATO (16/11/2026). Las notas del Nàstic se escribieron y el
  | guardado falló; al recargar se perdían. Mientras haya cambios sin guardar
  | se copian en el navegador; al guardar bien se borran, y si al abrir el
  | partido queda una copia, un aviso deja recuperarla.
  */
  useEffect(() => {
    if (!dirty || !selectedId) return;

    try {
      localStorage.setItem(claveCopia(selectedId), JSON.stringify({ en: new Date().toISOString(), draft }));
      avisaCopia();
    } catch {
      /* sin almacenamiento en este aparato: queda el aviso al salir */
    }
  }, [dirty, draft, selectedId]);

  const copia = useCopiaSinGuardar(selectedId);
  /*
  | Se ofrece si trae algo que lo guardado no tiene (nota, «sin valorar»,
  | comentario o áreas distintos), no por fechas: Opta (antes BeSoccer) reescribe cada
  | noche la fecha del partido y escondía la copia de un guardado fallido.
  */
  const guardados = season.matches[selectedId]?.players ?? {};
  const evaluacion = (p?: Partial<PlayerRating>) =>
    JSON.stringify([Number(p?.rating) || 0, Boolean(p?.unrated), String(p?.note ?? "").trim(), p?.areas ?? {}]);
  const copiaVigente =
    copia && !dirty && Object.entries(copia.draft).some(([id, p]) => evaluacion(p) !== evaluacion(guardados[id])) ? copia : null;

  const recuperaCopia = () => {
    if (!copiaVigente) return;

    setState((previous) => ({ ...previous, draft: copiaVigente.draft, dirty: true }));
    toast.success("Valoraciones sin guardar recuperadas: revisa y pulsa Guardar");
  };

  const olvidaCopia = () => {
    try {
      localStorage.removeItem(claveCopia(selectedId));
      avisaCopia();
    } catch {
      /* nada */
    }
  };

  useEffect(() => {
    if (!dirty) return;

    const warn = (event: BeforeUnloadEvent) => event.preventDefault();

    window.addEventListener("beforeunload", warn);

    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    onSucio?.(dirty);

    return () => onSucio?.(false);
  }, [dirty, onSucio]);

  /*
  | El filtro por estado se congela al activarlo: si mirase el borrador vivo,
  | poner la nota haría desaparecer la fila que estás rellenando. Se refresca
  | al cambiar de partido o al volver a pulsar el filtro.
  */
  const [frozen, setFrozen] = useState<{ key: string; ids: Set<string> } | null>(
    null
  );

  const freezeKey = `${selectedId}|${status}|${players.length}|${statusStamp}`;

  if (status !== "todos" && frozen?.key !== freezeKey) {
    setFrozen({
      key: freezeKey,
      ids: new Set(
        players
          .filter((player) => {
            /* «Sin valorar» cuenta como hecho: es una decisión tomada, no algo
               que quede pendiente de rellenar. */
            const done = isResolved(draft[player.id]);

            return status === "hechos" ? done : !done;
          })
          .map((player) => player.id)
      ),
    });
  }

  /*
  | Los de otros equipos (RMC, juvenil…) quedan ocultos, «sin valorar», salvo
  | que se desplieguen o que ya tengan algún dato en este partido (minutos,
  | nota, titular…): ése nunca se esconde.
  */
  const [showOthers, setShowOthers] = useState(false);

  const isOculto = (player: Player) => {
    if (player.esCastilla !== false) return false;

    const entry = draft[player.id];

    return !entry || !hasContent({ ...entry, unrated: false });
  };

  const hiddenCount = useMemo(
    () => players.filter(isOculto).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [players, draft],
  );

  const visible = useMemo(() => {
    const query = normalize(search);

    return players.filter((player) => {
      if (!showOthers && isOculto(player)) return false;

      if (line !== "todas" && lineOf(player.posicion) !== line) return false;

      if (status !== "todos" && !frozen?.ids.has(player.id)) return false;

      if (!query) return true;

      return (
        normalize(player.nombre).includes(query) ||
        normalize(player.apodo ?? "").includes(query) ||
        normalize(player.posicion).includes(query)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, search, line, status, frozen, showOthers, draft]);

  const grouped = useMemo(() => {
    return LINES.map((group) => {
      const list = visible.filter(
        (player) => lineOf(player.posicion) === group.key
      );

      return {
        ...group,
        players: list,
        rated: list.filter((player) => isResolved(draft[player.id])).length,
      };
    }).filter((group) => group.players.length > 0);
  }, [visible, draft]);

  const filled = useMemo(
    () => Object.values(draft).filter((entry) => entry.rating > 0),
    [draft]
  );

  const average = filled.length
    ? filled.reduce((total, entry) => total + entry.rating, 0) / filled.length
    : 0;

  /*
  | El avance se mide contra la convocatoria, no contra los 40 y pico de la
  | plantilla: cuenta el que tiene algún dato del partido (minutos, titular…).
  */
  const contados = useMemo(() => {
    const ajenos = new Set(
      players.filter((p) => p.esCastilla === false).map((p) => p.id),
    );

    /* Un «sin valorar» de otro equipo sin más datos no es convocado. */
    return Object.values(draft).filter(
      (entry) =>
        !(ajenos.has(entry.playerId) && !hasContent({ ...entry, unrated: false })),
    );
  }, [draft, players]);

  const called = useMemo(() => contados.filter(hasContent).length, [contados]);

  /*
  | Resueltos = con nota + marcados «sin valorar». Es lo que mide el avance:
  | contando sólo las notas, un partido con cinco revulsivos de tres minutos no
  | llegaría nunca al 100 % y la barra dejaría de servir para nada.
  */
  const resolved = useMemo(
    () => contados.filter(isResolved).length,
    [contados]
  );

  const unratedCount = useMemo(
    () => contados.filter((entry) => entry.unrated).length,
    [contados]
  );

  const progress = called ? Math.round((resolved / called) * 100) : 0;

  const handleSave = async () => {
    if (!selected) return;

    try {
      await onSave(selected, draft);

      /* El histórico nuevo llega por props y vuelve a sembrar el borrador. */
      setState((previous) => ({ ...previous, dirty: false }));
      olvidaCopia();

      toast.success(
        `Valoraciones guardadas · ${matchLabel(selected)} (${filled.length} jugadores)`
      );
    } catch (error) {
      console.error(error);

      toast.error("No se han podido guardar las valoraciones");
    }
  };

  const handleDelete = async () => {
    if (!selected) return;

    if (
      !(await confirmar(
        `Se borrarán todas las valoraciones guardadas de ${matchLabel(selected)}. Esto no se puede deshacer. ¿Seguro?`
      ))
    ) {
      return;
    }

    try {
      await onDelete(selected.id);

      setState((previous) => ({ ...previous, draft: {}, dirty: false }));

      toast.success("Valoraciones del partido borradas");
    } catch (error) {
      console.error(error);

      toast.error("No se han podido borrar las valoraciones");
    }
  };

  return (
    <div className="min-w-0 space-y-4 pb-24">
      {/* SELECTOR DE PARTIDO */}

      <Panel
        title="Partido"
        subtitle="Elige la jornada que vas a valorar"
        icon={CalendarPlus}
        action={
          <GhostButton
            icon={CalendarPlus}
            onClick={() => setShowNewMatch((value) => !value)}
            active={showNewMatch}
          >
            Añadir partido
          </GhostButton>
        }
      >
        <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
          <select
            value={selectedId}
            onChange={(event) => changeMatch(event.target.value)}
            className={inputClass}
          >
            {ordered.length === 0 && <option value="">Sin partidos</option>}

            {ordered.map((match) => {
              const stored = season.matches[match.id];

              const rated = stored
                ? Object.values(stored.players).filter((e) => e.rating > 0).length
                : 0;

              return (
                <option key={match.id} value={match.id}>
                  {formatMatchDate(match)} · {matchLabel(match)}
                  {match.result ? ` (${match.result})` : ""}
                  {rated ? ` · ${rated} valorados` : ""}
                </option>
              );
            })}
          </select>

          {selected && (
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#0B0F14] px-3 py-2">
              <span className="text-[11px] uppercase tracking-[0.18em] text-white/35">
                Media
              </span>

              <RatingBadge value={average} />

              <span className="text-[11px] text-white/35">
                {filled.length} jug.
                {unratedCount > 0 && ` · ${unratedCount} S/V`}
              </span>
            </div>
          )}
        </div>

        {selected && (season.matches[selected.id] || selected.source === "csv") && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {season.matches[selected.id] && onEditMatch && (
              <GhostButton
                icon={Pencil}
                active={editandoPartido}
                onClick={() => {
                  setEditandoPartido((valor) => !valor);
                  setShowNewMatch(false);
                }}
              >
                Editar partido
              </GhostButton>
            )}

            {/* Un partido del calendario sin notas se puede quitar de la
                lista: con notas, antes hay que borrarlas. */}
            {selected.source === "csv" && !season.matches[selected.id] && onHideMatch && (
              <GhostButton
                icon={EyeOff}
                disabled={saving}
                onClick={async () => {
                  if (!(await confirmar(`¿Quitar ${matchLabel(selected)} de Valoraciones? Se puede volver a mostrar.`))) return;

                  try {
                    await onHideMatch(selected.id, true);
                    setPickedId("");
                    toast.success("Partido quitado de la lista");
                  } catch (error) {
                    console.error(error);
                    toast.error("No se ha podido quitar el partido");
                  }
                }}
              >
                Quitar de la lista
              </GhostButton>
            )}
          </div>
        )}

        {editandoPartido && selected && season.matches[selected.id] && onEditMatch && (
          <NewMatchForm
            key={selected.id}
            inicial={selected}
            boton="Guardar cambios"
            onCreate={async (cambios) => {
              try {
                await onEditMatch(selected.id, {
                  date: cambios.date,
                  opponent: cambios.opponent,
                  competition: cambios.competition,
                  isHome: cambios.isHome,
                  result: cambios.result,
                });
                setEditandoPartido(false);
                toast.success("Partido actualizado");
              } catch (error) {
                console.error(error);
                toast.error(error instanceof Error ? error.message : "No se ha podido guardar el partido");
              }
            }}
          />
        )}

        {hiddenMatches.length > 0 && onHideMatch && (
          <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-white/40">
            Quitados de la lista:
            {hiddenMatches.map((match) => (
              <button
                key={match.id}
                type="button"
                disabled={saving}
                onClick={async () => {
                  try {
                    await onHideMatch(match.id, false);
                    toast.success(`${matchLabel(match)} vuelve a la lista`);
                  } catch (error) {
                    console.error(error);
                    toast.error("No se ha podido volver a mostrar");
                  }
                }}
                className="rounded-md px-1.5 py-0.5 text-white/60 underline decoration-dotted underline-offset-2 hover:text-white"
                title="Volver a mostrarlo"
              >
                {matchLabel(match)} ({formatMatchDate(match)}) · volver a mostrar
              </button>
            ))}
          </p>
        )}

        {showNewMatch && (
          <NewMatchForm
            onCreate={(match) => {
              onCreateMatch(match);

              setShowNewMatch(false);
              setPickedId(match.id);

              /* Se persiste al guardar: hasta entonces vive sólo en memoria. */
              toast.info("Partido creado. Se guardará con las valoraciones.");
            }}
          />
        )}
      </Panel>

      {!selected ? (
        <EmptyState
          icon={Users}
          title="No hay partidos en el calendario"
          description="Añade un partido a mano para empezar a valorar."
        />
      ) : (
        <>
          {/* FILTROS */}

          <div className="sticky top-[var(--alto-cabecera,0px)] z-20 -mx-1 flex flex-wrap items-center gap-2 rounded-2xl bg-[#0B0F14]/90 px-1 py-2 backdrop-blur">
            <div className="relative min-w-[180px] flex-1">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/30"
              />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar jugador…"
                className={`${inputClass} pl-9`}
              />
            </div>

            <SegmentedControl
              options={[
                { key: "todas", label: "Todas" },
                ...LINES.map((group) => ({
                  key: group.key,
                  label: group.label,
                })),
              ]}
              value={line}
              onChange={setLine}
            />

            <SegmentedControl
              options={[
                { key: "todos" as const, label: "Todos" },
                { key: "pendientes" as const, label: "Sin resolver" },
                {
                  key: "hechos" as const,
                  label: `Resueltos (${resolved})`,
                },
              ]}
              value={status}
              onChange={pickStatus}
            />

            {(hiddenCount > 0 || showOthers) && (
              <button
                type="button"
                onClick={() => setShowOthers((value) => !value)}
                aria-pressed={showOthers}
                className="rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-white/60 transition-colors hover:text-white"
              >
                {showOthers
                  ? "Ocultar jugadores de otros equipos"
                  : `Mostrar ${hiddenCount} ${hiddenCount === 1 ? "jugador" : "jugadores"} de otros equipos`}
              </button>
            )}

            {status !== "todos" && (
              <span className="w-full text-[11px] text-white/25 sm:w-auto">
                Lista fija mientras rellenas · vuelve a pulsar el filtro para
                refrescarla
              </span>
            )}
          </div>

          {/* JUGADORES */}

          {grouped.map((group) => (
            <Panel
              key={group.key}
              title={group.label}
              subtitle={`${group.rated} de ${group.players.length} resueltos`}
              bodyClassName="divide-y divide-white/5"
            >
              {group.players.map((player) => {
                const entry = draft[player.id] ?? emptyRating(player.id);
                const open = expanded === player.id;
                const rated = entry.rating > 0;
                const unrated = Boolean(entry.unrated);

                return (
                  <div
                    key={player.id}
                    className={`min-w-0 border-l-2 px-4 py-3 transition-colors sm:px-5 ${
                      rated
                        ? "bg-white/[0.02]"
                        : unrated
                          ? "border-l-white/20 bg-white/[0.01]"
                          : "border-l-transparent"
                    }`}
                    style={
                      rated
                        ? { borderLeftColor: ratingColor(entry.rating) }
                        : undefined
                    }
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-3">
                      {/* IDENTIDAD */}

                      <div className="flex min-w-[150px] flex-1 items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={player.foto}
                          alt={player.nombre}
                          className="h-9 w-9 shrink-0 rounded-lg border border-white/10 object-cover object-top"
                          style={{
                            borderColor:
                              entry.rating > 0
                                ? ratingColorAlpha(entry.rating, 53)
                                : undefined,
                          }}
                        />

                        <div className="min-w-0">
                          <p className="flex min-w-0 items-center gap-1.5 truncate text-sm font-medium text-white">
                            {player.nombre}

                            {rated && (
                              <Check
                                size={12}
                                className="shrink-0"
                                style={{ color: ratingColor(entry.rating) }}
                              />
                            )}

                            {unrated && (
                              <span
                                className="shrink-0 rounded bg-[#C8A96B]/15 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C8A96B]"
                                title="Sin valorar: no entra en ninguna media"
                              >
                                S/V
                              </span>
                            )}
                          </p>

                          <p className="truncate text-[11px] uppercase tracking-[0.16em] text-white/30">
                            {player.dorsal ? `${player.dorsal} · ` : ""}
                            {nombrePuesto(player.posicion)}
                          </p>
                        </div>
                      </div>

                      {/* NOTA */}

                      <div className="w-full min-w-0 sm:w-[240px]">
                        <RatingSlider
                          value={entry.rating}
                          onChange={(value) => setRating(player.id, value)}
                          unrated={unrated}
                          onUnrated={(next) => setUnrated(player.id, next)}
                        />
                      </div>

                      {/* MINUTOS */}

                      <div className="flex shrink-0 items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={130}
                          value={entry.minutes || ""}
                          onChange={(event) =>
                            update(player.id, {
                              minutes: Math.max(
                                0,
                                Math.min(130, Number(event.target.value) || 0)
                              ),
                            })
                          }
                          placeholder="0"
                          aria-label="Minutos"
                          className="w-16 rounded-lg border border-white/10 bg-[#0B0F14] px-2 py-1.5 text-center text-sm tabular-nums text-white outline-none focus:border-[#C8A96B]/60"
                        />

                        <span className="text-[11px] text-white/30">min</span>
                      </div>

                      {/* TITULAR */}

                      <button
                        type="button"
                        onClick={() => toggleStarter(player.id)}
                        title="Titular (pone 90′ si aún no hay minutos)"
                        className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] transition ${
                          entry.starter
                            ? "border-[#C8A96B]/50 bg-[#C8A96B]/15 text-[#C8A96B]"
                            : "border-white/10 text-white/30 hover:text-white/60"
                        }`}
                      >
                        Titular
                      </button>

                      {/* DETALLE */}

                      <button
                        type="button"
                        onClick={() => setExpanded(open ? null : player.id)}
                        aria-label="Más detalle"
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 text-white/40 transition hover:text-white ${
                          open ? "rotate-180 text-[#C8A96B]" : ""
                        }`}
                      >
                        <ChevronDown size={15} />
                      </button>
                    </div>

                    {open && (
                      <div className="mt-4 grid min-w-0 gap-4 rounded-xl border border-white/10 bg-[#0B0F14] p-4 lg:grid-cols-2">
                        {/* ÁREAS */}

                        <div className="min-w-0 space-y-3">
                          <p className="text-[11px] uppercase tracking-[0.2em] text-[#C8A96B]">
                            Notas por área
                          </p>

                          {AREA_KEYS.map((key) => (
                            <RatingSlider
                              key={key}
                              compact
                              label={AREA_LABELS[key]}
                              value={entry.areas?.[key] ?? 0}
                              onChange={(value) =>
                                updateArea(player.id, key, value)
                              }
                            />
                          ))}
                        </div>

                        {/* NÚMEROS Y COMENTARIO */}

                        <div className="min-w-0 space-y-3">
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <Field label="Goles">
                              <input
                                type="number"
                                min={0}
                                max={20}
                                value={entry.goals || ""}
                                onChange={(event) =>
                                  update(player.id, {
                                    goals: Math.max(
                                      0,
                                      Number(event.target.value) || 0
                                    ),
                                  })
                                }
                                placeholder="0"
                                className={inputClass}
                              />
                            </Field>

                            <Field label="Asist.">
                              <input
                                type="number"
                                min={0}
                                max={20}
                                value={entry.assists || ""}
                                onChange={(event) =>
                                  update(player.id, {
                                    assists: Math.max(
                                      0,
                                      Number(event.target.value) || 0
                                    ),
                                  })
                                }
                                placeholder="0"
                                className={inputClass}
                              />
                            </Field>

                            <Field label="Amarillas">
                              <select
                                value={entry.yellow}
                                onChange={(event) =>
                                  update(player.id, {
                                    yellow: Number(event.target.value),
                                  })
                                }
                                className={inputClass}
                              >
                                <option value={0}>0</option>
                                <option value={1}>1</option>
                                <option value={2}>2</option>
                              </select>
                            </Field>

                            <Field label="Roja">
                              <button
                                type="button"
                                onClick={() =>
                                  update(player.id, { red: !entry.red })
                                }
                                className={`w-full rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                                  entry.red
                                    ? "border-rose-400/40 bg-rose-400/15 text-rose-300"
                                    : "border-white/10 text-white/35 hover:text-white/70"
                                }`}
                              >
                                {entry.red ? "Sí" : "No"}
                              </button>
                            </Field>
                          </div>

                          <Field label="Comentario del partido">
                            <textarea
                              value={entry.note}
                              onChange={(event) =>
                                update(player.id, { note: event.target.value })
                              }
                              rows={4}
                              placeholder="Qué hizo bien, qué corregir…"
                              className={`${inputClass} resize-y`}
                            />
                          </Field>

                          {hasContent(entry) && (
                            <GhostButton
                              icon={Eraser}
                              onClick={() => clearPlayer(player.id)}
                            >
                              Vaciar este jugador
                            </GhostButton>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </Panel>
          ))}

          {grouped.length === 0 && (
            <EmptyState
              icon={Search}
              title="Ningún jugador coincide con el filtro"
              description={
                status === "hechos"
                  ? "Todavía no has puesto ninguna nota en este partido."
                  : "Prueba a quitar la búsqueda o el filtro de línea."
              }
              action={
                <GhostButton
                  icon={RotateCcw}
                  onClick={() => {
                    setSearch("");
                    setLine("todas");
                    pickStatus("todos");
                  }}
                >
                  Quitar filtros
                </GhostButton>
              }
            />
          )}

          {/* BARRA DE GUARDADO */}

          <div
            data-export-hide
            className={`fixed bottom-4 left-4 right-4 z-30 overflow-hidden rounded-2xl border bg-[#11161D]/95 shadow-2xl backdrop-blur transition-colors md:left-auto md:right-8 md:w-auto ${
              dirty ? "border-[#C8A96B]/45" : "border-white/10"
            }`}
          >
            {/* AVANCE DE LA CONVOCATORIA */}

            <div className="h-0.5 w-full bg-white/5">
              <div
                className="h-full bg-[#C8A96B] transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-[11px] text-white/45">
                  {matchLabel(selected)} · {formatMatchDate(selected)}
                </span>

                <span className="text-[11px] text-white/30">
                  {filled.length}
                  {called > filled.length ? `/${called}` : ""} con nota · media{" "}
                  {formatRating(average)}
                </span>

                {dirty && (
                  <span className="flex items-center gap-1.5 text-[11px] font-medium text-[#C8A96B]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#C8A96B]" />
                    Sin guardar
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {season.matches[selected.id] && (
                  <GhostButton
                    icon={Trash2}
                    onClick={handleDelete}
                    disabled={saving}
                  >
                    Borrar
                  </GhostButton>
                )}

                {dirty && (
                  <GhostButton icon={RotateCcw} onClick={discard} disabled={saving}>
                    Descartar
                  </GhostButton>
                )}

                <GoldButton
                  icon={dirty ? Save : Check}
                  onClick={handleSave}
                  disabled={saving || !dirty}
                >
                  {saving ? "Guardando…" : dirty ? "Guardar" : "Guardado"}
                </GoldButton>
              </div>
            </div>
          </div>

          {copiaVigente && (
            <div
              role="status"
              className="fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-2xl border border-[#C8A96B]/50 bg-[#111827] px-4 py-3 text-[13px] text-white shadow-[0_12px_40px_rgba(0,0,0,.35)]"
            >
              <span className="min-w-0 flex-1">
                En este aparato hay valoraciones de este partido sin guardar ({Object.keys(copiaVigente.draft).length} jugadores, de las{" "}
                {new Date(copiaVigente.en).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}).
              </span>
              <GoldButton icon={RotateCcw} onClick={recuperaCopia}>
                Recuperarlas
              </GoldButton>
              <GhostButton icon={Trash2} onClick={olvidaCopia}>
                Tirarlas
              </GhostButton>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * El formulario de un partido: para crearlo y, con `inicial`, para corregir
 * uno ya guardado.
 */
function NewMatchForm({
  onCreate,
  inicial,
  boton = "Crear",
}: {
  onCreate: (match: MatchMeta) => void;
  inicial?: MatchMeta;
  boton?: string;
}) {
  const [date, setDate] = useState(inicial?.date ?? "");
  const [opponent, setOpponent] = useState(inicial?.opponent ?? "");
  const [competition, setCompetition] = useState(inicial?.competition ?? "");
  const [isHome, setIsHome] = useState(inicial?.isHome ?? true);
  const [result, setResult] = useState(inicial?.result ?? "");

  const submit = () => {
    if (!opponent.trim()) {
      toast.error("Escribe el rival");
      return;
    }

    const { gf, ga } = marcadorDe(result, isHome);

    onCreate({
      id: matchId(date, opponent.trim(), "manual"),
      date,
      opponent: opponent.trim(),
      competition: competition.trim() || "Amistoso",
      isHome,
      result: result.trim(),
      gf,
      ga,
      source: "manual",
    });

    if (inicial) return;

    setDate("");
    setOpponent("");
    setCompetition("");
    setResult("");
  };

  return (
    <div className="mt-4 grid min-w-0 gap-3 rounded-xl border border-white/10 bg-[#0B0F14] p-4 sm:grid-cols-2 lg:grid-cols-5">
      <Field label="Fecha">
        <input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className={inputClass}
        />
      </Field>

      <Field label="Rival">
        <input
          value={opponent}
          onChange={(event) => setOpponent(event.target.value)}
          placeholder="Nombre del rival"
          className={inputClass}
        />
      </Field>

      <Field label="Competición">
        <input
          value={competition}
          onChange={(event) => setCompetition(event.target.value)}
          placeholder="Amistoso, Copa…"
          className={inputClass}
        />
      </Field>

      <Field label="Resultado" hint="Castilla primero si jugáis en casa">
        <input
          value={result}
          onChange={(event) => setResult(event.target.value)}
          placeholder="2-1"
          className={inputClass}
        />
      </Field>

      <div className="flex items-end gap-2">
        <button
          type="button"
          onClick={() => setIsHome((value) => !value)}
          className="rounded-xl border border-white/10 px-3 py-2 text-xs font-medium text-white/60 transition hover:text-white"
        >
          {isHome ? "Local" : "Visitante"}
        </button>

        <GoldButton onClick={submit}>{boton}</GoldButton>
      </div>
    </div>
  );
}

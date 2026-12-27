"use client";

import { nombrePuesto } from "@/lib/posiciones";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ClipboardCheck,
  GitCompareArrows,
  History,
  LayoutGrid,
  Loader2,
  RotateCcw,
  Star,
  Users,
  X,
} from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useBodyScrollLock } from "@/components/season/useBodyScrollLock";

import { ComparePanel } from "@/components/ratings/ComparePanel";
import { HistoryPanel } from "@/components/ratings/HistoryPanel";
import { PitchPanel } from "@/components/ratings/PitchPanel";
import { PlayerRatingsTab } from "@/components/ratings/PlayerRatingsTab";
import { RateMatchPanel } from "@/components/ratings/RateMatchPanel";
import { TeamPanel, type RankedPlayer } from "@/components/ratings/TeamPanel";
import { GhostButton } from "@/components/ratings/ui";

import { usePlayers } from "@/hooks/usePlayers";
import { useRatings } from "@/hooks/useRatings";
import { summarize, summarizeAll, summarizeMatches, temporadaQueCuenta } from "@/lib/ratings/compute";
import { compareMatches } from "@/lib/ratings/matches";
import { MatchMeta, RATINGS_SEASON } from "@/lib/ratings/types";
import { confirmar } from "@/lib/avisos";
import { EnlacesJugador } from "@/components/individual/EnlacesJugador";
import { idVigente, mismoJugador } from "@/lib/fichajes";
import { jugadorPedido } from "@/lib/jugador-url";
import { FilaConFundido, InfoTip, Segmentos } from "@/components/ui/kit";

type TabKey = "registrar" | "equipo" | "campo" | "comparar" | "historico";

const TABS: { key: TabKey; label: string; icon: typeof Star }[] = [
  { key: "registrar", label: "Registrar", icon: ClipboardCheck },
  { key: "equipo", label: "Equipo", icon: Users },
  { key: "campo", label: "Campograma", icon: LayoutGrid },
  { key: "comparar", label: "Comparar", icon: GitCompareArrows },
  { key: "historico", label: "Histórico", icon: History },
];

const TAB_KEYS = TABS.map((item) => item.key);

const DEFAULT_TAB: TabKey = "equipo";

/* La pestaña vive en el hash: refrescar o compartir el enlace te devuelve a ella. */

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);

  return () => window.removeEventListener("hashchange", onChange);
}

/* 16/11/2026: ?player=JUG-XX o ?jugador=NOMBRE abren sus notas al entrar. */
const nadaQueOir = () => () => {};
const buscaDeLaUrl = () => window.location.search;

function tabOf(hash: string): TabKey {
  const key = hash.replace("#", "") as TabKey;

  return TAB_KEYS.includes(key) ? key : DEFAULT_TAB;
}

export default function RatingsPage() {
  const { players, loading: loadingPlayers } = usePlayers();

  const {
    season,
    matches,
    status,
    error,
    saving,
    reload,
    saveMatch,
    deleteMatch,
    editMatch,
    setMatchHidden,
    hiddenMatches,
  } = useRatings();

  const hash = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash,
    () => ""
  );

  const tab = tabOf(hash);

  /* Lo dice el panel de valorar: cambiar de pestaña lo desmonta entero. */
  const [valoracionesSucias, setValoracionesSucias] = useState(false);

  const goToTab = useCallback(
    async (key: TabKey) => {
      if (
        valoracionesSucias &&
        !(await confirmar(
          "Hay valoraciones sin guardar. Si cambias de pestaña se perderán. ¿Continuar?",
        ))
      ) {
        return;
      }

      window.location.hash = key;
    },
    [valoracionesSucias],
  );

  const [elegido, setOpenPlayer] = useState<string | null>(null);

  /* El jugador de la dirección se abre una vez; al cerrarlo, se olvida. */
  const busqueda = useSyncExternalStore(nadaQueOir, buscaDeLaUrl, () => "");
  const [urlCerrada, setUrlCerrada] = useState(false);
  const deLaUrl = useMemo(() => {
    if (!busqueda) return null;
    /* 01/12/2026: cualquiera de las tres llaves (lib/jugador-url.ts). */
    const { id, nombre } = jugadorPedido(busqueda);
    if (id) return players.find((p) => p.id === idVigente(id))?.id ?? null;
    if (nombre) return players.find((p) => mismoJugador(p.nombre, nombre))?.id ?? null;
    return null;
  }, [busqueda, players]);
  const openPlayer = elegido ?? (urlCerrada ? null : deLaUrl);
  const cierraJugador = useCallback(() => {
    setOpenPlayer(null);
    setUrlCerrada(true);
  }, []);
  const [pendingMatch, setPendingMatch] = useState<MatchMeta | null>(null);
  const [editMatchId, setEditMatchId] = useState<string | null>(null);

  useBodyScrollLock(Boolean(openPlayer));

  /* Un partido creado a mano vive aquí hasta que se guarda con sus notas. */
  const allMatches = useMemo(() => {
    if (!pendingMatch || matches.some((m) => m.id === pendingMatch.id)) {
      return matches;
    }

    return [...matches, pendingMatch].sort(compareMatches);
  }, [matches, pendingMatch]);

  /* 07/12/2026 (jueces): la misma temporada que la ficha individual (sin ocultos y por el ID vigente): las medias casan. */
  const summaries = useMemo(() => summarizeAll(temporadaQueCuenta(season)), [season]);

  const matchSummaries = useMemo(() => summarizeMatches(season), [season]);

  const ranked = useMemo<RankedPlayer[]>(
    () =>
      players.map((player) => ({
        player,
        summary: summaries.get(player.id) ?? summarize(player.id, []),
      })),
    [players, summaries]
  );

  const selectPlayer = useCallback((playerId: string) => {
    setOpenPlayer(playerId);
  }, []);

  const selectedPlayer = useMemo(
    () => players.find((player) => player.id === openPlayer) ?? null,
    [players, openPlayer]
  );

  useEffect(() => {
    if (!openPlayer) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") cierraJugador();
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [openPlayer, cierraJugador]);

  /* El último partido con notas: «06/12, vs Real Jaén». */
  const ultimoValorado = useMemo(() => {
    const ultimo = [...matchSummaries].reverse().find((item) => item.rated > 0);
    if (!ultimo) return "";
    const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(ultimo.match.date ?? "");
    const rival = String(ultimo.match.opponent ?? "").trim();
    return [d ? `${d[3]}/${d[2]}` : "", rival ? `contra ${rival}` : ""].filter(Boolean).join(", ");
  }, [matchSummaries]);

  /* 27/12/2026 (fútbol y marketing): partidos ya jugados (con marcador) que no tienen nada guardado
     (ni nota ni «sin valorar»), desde el primer partido con nota: lo que falta por registrar. */
  const porValorar = useMemo(() => {
    const primero = matchSummaries.find((item) => item.rated > 0)?.match.date ?? "";
    if (!primero) return [];
    return allMatches
      .filter((m) => m.date && m.date >= primero && String(m.result ?? "").trim() && !season.matches[m.id])
      .map((m) => {
        const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(m.date);
        return { id: m.id, rival: String(m.opponent ?? "").trim(), fecha: d ? `${d[3]}/${d[2]}` : "" };
      });
  }, [allMatches, matchSummaries, season]);

  const loading = status === "loading" || loadingPlayers;

  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />

      <main className="min-w-0 flex-1 max-sm:pb-20">
        <Topbar />

        <div className="mx-auto min-w-0 max-w-[1500px] px-4 py-6 md:px-8 md:py-8">
          {/* CABECERA */}

          <header className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-[11px] uppercase tracking-[0.3em] text-[#C8A96B]">
                Rendimiento · {RATINGS_SEASON.replace("-", " / ")}
              </p>

              <div className="hidden h-px min-w-0 flex-1 bg-gradient-to-r from-[#C8A96B]/30 via-white/10 to-transparent md:block" />

              <GhostButton icon={RotateCcw} onClick={reload} disabled={loading}>
                Actualizar
              </GhostButton>
            </div>

            {/* 17/12/2026 (estilo visual común): la explicación y las fuentes, al ⓘ junto al título. */}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
                Valoraciones de partido
              </h1>
              <InfoTip etiqueta="De dónde salen las valoraciones">
                La nota de cada jugador en cada partido, guardada para siempre. Alimenta la ficha individual, el ranking de la plantilla y el campograma de rendimiento.
                {!loading && ultimoValorado && (
                  <>
                    {" "}Minutos, goles, asistencias y tarjetas: Opta, hasta el último partido volcado ({ultimoValorado}). La nota, del cuerpo técnico.
                  </>
                )}
              </InfoTip>
            </div>
          </header>

          {error && (
            <div className="mt-5 flex min-w-0 items-center gap-2 rounded-2xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-xs text-amber-200">
              <AlertTriangle size={15} className="shrink-0" />
              <span className="min-w-0 flex-1">{error}</span>
            </div>
          )}

          {/* PESTAÑAS */}

          {/* 17/12/2026 (estilo visual común): pestañas con Segmentos del kit, en una fila que se desliza con fundido (móvil). */}
          <nav className="mt-6 min-w-0">
            <FilaConFundido etiqueta="Pestañas de valoraciones">
              <div className="shrink-0">
                <Segmentos
                  etiqueta="Pestaña"
                  valor={tab}
                  onCambia={(k) => void goToTab(k)}
                  opciones={TABS.map((item) => {
                    const Icon = item.icon;
                    return { k: item.key, t: (<><Icon size={14} aria-hidden />{item.label}</>) };
                  })}
                />
              </div>
            </FilaConFundido>
          </nav>

          {/* CONTENIDO */}

          <div className="mt-5 min-w-0">
            {loading ? (
              <div className="flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#11161D] py-20 text-sm text-white/40">
                <Loader2 size={18} className="animate-spin text-[#C8A96B]" />
                Cargando valoraciones…
              </div>
            ) : (
              <>
                {tab === "registrar" && (
                  <RateMatchPanel
                    key={editMatchId ?? "registrar"}
                    players={players}
                    season={season}
                    matches={allMatches}
                    saving={saving}
                    onSave={saveMatch}
                    onDelete={deleteMatch}
                    onEditMatch={editMatch}
                    onHideMatch={setMatchHidden}
                    hiddenMatches={hiddenMatches}
                    onCreateMatch={setPendingMatch}
                    initialMatchId={editMatchId}
                    onSucio={setValoracionesSucias}
                  />
                )}

                {tab === "equipo" && (
                  <TeamPanel
                    ranked={ranked}
                    matchSummaries={matchSummaries}
                    onSelectPlayer={selectPlayer}
                    porValorar={porValorar}
                    onValorar={(matchId) => {
                      setEditMatchId(matchId);
                      void goToTab("registrar");
                    }}
                  />
                )}

                {tab === "campo" && (
                  <PitchPanel ranked={ranked} onSelectPlayer={selectPlayer} />
                )}

                {tab === "comparar" && (
                  <ComparePanel season={season} ranked={ranked} />
                )}

                {tab === "historico" && (
                  <HistoryPanel
                    season={season}
                    matchSummaries={matchSummaries}
                    players={players}
                    onSelectPlayer={selectPlayer}
                    onEditMatch={(matchId) => {
                      setEditMatchId(matchId);
                      goToTab("registrar");
                    }}
                  />
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {/* FICHA DEL JUGADOR */}

      {selectedPlayer &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="modal-veil fixed inset-0 z-[60] flex items-center justify-center p-3 backdrop-blur-sm"
            onClick={cierraJugador}
          >
            <div
              onClick={(event) => event.stopPropagation()}
              className="flex h-[92dvh] w-full min-w-0 max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#0B0F14] shadow-2xl"
            >
              <header className="flex min-w-0 shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedPlayer.foto}
                    alt={selectedPlayer.nombre}
                    className="h-11 w-11 shrink-0 rounded-xl border border-white/10 object-cover object-top"
                  />

                  <div className="min-w-0">
                    <p className="truncate text-[11px] uppercase tracking-[0.25em] text-[#C8A96B]">
                      {nombrePuesto(selectedPlayer.posicion)}
                    </p>

                    <h2 className="truncate text-lg font-semibold sm:text-xl">
                      {selectedPlayer.nombre}
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={cierraJugador}
                  aria-label="Cerrar"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
                >
                  <X size={16} />
                </button>
              </header>

              {/* 16/11/2026: de sus notas a lo que las completa, con él elegido. */}
              <div className="shrink-0 border-b border-white/10 px-4 py-2.5 sm:px-5">
                <EnlacesJugador
                  jugador={{ id: selectedPlayer.id, nombre: selectedPlayer.nombre }}
                  destinos={["ficha", "seguimiento", "registrar", "data", "videos", "comparativa"]}
                />
              </div>

              <div className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-5">
                <PlayerRatingsTab season={season} playerId={selectedPlayer.id} />
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

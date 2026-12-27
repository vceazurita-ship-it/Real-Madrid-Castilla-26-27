"use client";
import { Antetitulo } from "@/components/ui/Migas";
import { traeCsv } from "@/lib/hojaCsv";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Papa from "papaparse";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { nombreEquipo } from "@/lib/equipos";
import { frenteAEquipoMedio } from "@/lib/equipo-medio";
import { EscudoEquipo } from "@/components/rivals/EscudoEquipo";
import { useEscudos } from "@/hooks/useEscudos";
import { useEscudoDe } from "@/components/data/visual/EtiquetaEquipo";
import { cn } from "@/lib/utils";
import { useAhora, useCalendario } from "@/hooks/useCalendario";
import { proximoPartido, type PartidoCastilla } from "@/lib/castilla/calendario";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { DOC_GOLES, GOLES_VACIO, type GolesDoc } from "@/lib/goles/analisis";
import { SelloDeFechas } from "@/components/data/SelloJornada";
import { AccesosVideo } from "@/components/video-partido/AccesosVideo";
import { useOrdenadorPrincipal } from "@/hooks/useOrdenadorPrincipal";
import { enlacesDelDia } from "@/lib/video-partido/enlaces";
import { ConmutadorVista, useVistaAnalisis } from "@/components/ui/VistaVisual";
import { Bloque, Delta, Desplegable, ESTADO, Heroe, Pastilla, Segmentos, type PuntoMini } from "@/components/ui/kit";
import { useEtiquetadoEnVideo, type Etiquetado } from "@/hooks/useEtiquetadoEnVideo";
import { enlaceConPartido, urlPostDelPartido } from "@/lib/post-partido";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import Link from "next/link";

import {
  ArrowUpDown,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Goal,
  House,
  LoaderCircle,
  MoreHorizontal,
  Plane,
  Play,
  RotateCcw,
  Search,
  Target,
  Video,
  VideoOff,
  X,
  XCircle,
} from "lucide-react";

const CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vS3_1ScOV6sTyEpZSgLgCf2dKbwkLzb3zUEYM-7ZOoMbcFUTp7nvu1pBfGOP7EzppXXQYQhLeVa_SPr/pub?gid=953333469&single=true&output=csv";

type MatchRow = {
  microciclo: string;
  fecha: string;
  resultado: string;
  partido: string;
  enlace: string;
};

type Outcome = "W" | "D" | "L";

type Match = {
  id: string;
  microciclo: string;
  fecha: string;
  partido: string;
  resultado: string;
  home: string;
  away: string;
  /** true cuando el Castilla juega en casa */
  isHome: boolean;
  opponent: string;
  homeGoals: number | null;
  awayGoals: number | null;
  /** goles a favor / en contra del Castilla */
  gf: number | null;
  ga: number | null;
  outcome: Outcome | null;
  date: Date | null;
  link: string;
  embed: string;
  /** Partido de liga: los amistosos de pretemporada no entran en los indicadores. */
  esLiga: boolean;
  /** Sin enlace propio en la hoja, pero con su lista de vídeos en /coding. */
  enCoding: boolean;
};

type Metrics = {
  total: number;
  played: number;
  withVideo: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  diff: number;
  winPct: number;
  drawPct: number;
  lossPct: number;
  avgFor: string;
  avgAgainst: string;
  lastFive: Match[];
  /** 08/11/2026: todos los de liga con resultado, del más antiguo al más reciente. */
  todos: Match[];
};

/* ------------------------------------------------------------------ */
/* Parsers                                                             */
/* ------------------------------------------------------------------ */

/**
 * Separa "Local - Visitante" y detecta de qué lado juega el Castilla.
 * Los nombres pueden contener guiones, así que sólo partimos por " - ".
 */
function splitSides(partido: string) {
  const raw = (partido ?? "").trim();
  const parts = raw.split(/\s+-\s+/);

  if (parts.length < 2) {
    return { home: raw, away: "", isHome: true, opponent: raw };
  }

  const home = parts[0].trim();
  const away = parts.slice(1).join(" - ").trim();

  const homeIsRM = /castilla/i.test(home);
  const awayIsRM = /castilla/i.test(away);

  // Si ningún lado dice "Castilla", asumimos local (formato habitual del CSV).
  const isHome = homeIsRM || !awayIsRM;

  return { home, away, isHome, opponent: isHome ? away : home };
}

function parseScore(resultado: string) {
  const m = (resultado ?? "").match(/(\d+)\s*[-–:]\s*(\d+)/);
  if (!m) return null;

  return { home: Number(m[1]), away: Number(m[2]) };
}

/** dd/mm/yyyy (admite también - o . como separador y años de 2 dígitos) */
function parseDate(fecha: string) {
  const m = (fecha ?? "")
    .trim()
    .match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);

  if (!m) return null;

  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);

  const d = new Date(year, month - 1, day);
  return Number.isNaN(d.getTime()) ? null : d;
}

const dateFormatter = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

/**
 * El marcador con el nuestro primero (16/11/2026), la convención de Histórico
 * y de Análisis de datos. La hoja y el calendario lo traen con el local
 * primero; de ahí salen también el color y los puntos (`outcome`).
 */
function marcadorNuestro(match: Match) {
  return match.gf !== null && match.ga !== null ? `${match.gf}-${match.ga}` : match.resultado;
}

const diaMes = new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "2-digit" });

/** «sáb, 3 ene · 12:00» (la hora sólo si BeSoccer ya la da; 00:00 es «sin hora»). */
function fechaProximo(cuando: string) {
  const d = new Date(`${cuando.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  const dia = d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
  const hora = cuando.slice(11, 16);
  return hora && hora !== "00:00" ? `${dia} · ${hora}` : dia;
}

function formatDate(match: Match) {
  return match.date
    ? dateFormatter.format(match.date)
    : match.fecha || "Fecha por confirmar";
}

/** Convierte enlaces de Drive / YouTube / Docs en URLs incrustables. */
function toEmbedUrl(url: string) {
  if (!url) return "";

  const driveFile = url.match(/drive\.google\.com\/file\/d\/([^/?#]+)/);
  if (driveFile) return `https://drive.google.com/file/d/${driveFile[1]}/preview`;

  const driveOpen = url.match(/drive\.google\.com\/open\?id=([^&#]+)/);
  if (driveOpen) return `https://drive.google.com/file/d/${driveOpen[1]}/preview`;

  const youtube = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/
  );
  if (youtube) return `https://www.youtube.com/embed/${youtube[1]}`;

  const gdoc = url.match(
    /docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([^/?#]+)/
  );
  if (gdoc) return `https://docs.google.com/${gdoc[1]}/d/${gdoc[2]}/preview`;

  return url;
}

function toMatch(row: MatchRow, index: number): Match {
  const sides = splitSides(row.partido);

  /* Un solo nombre por equipo en toda la plataforma (lib/equipos.ts). */
  sides.home = nombreEquipo(sides.home);
  sides.away = nombreEquipo(sides.away);
  sides.opponent = nombreEquipo(sides.opponent);

  const score = parseScore(row.resultado);

  const gf = score ? (sides.isHome ? score.home : score.away) : null;
  const ga = score ? (sides.isHome ? score.away : score.home) : null;

  const outcome: Outcome | null =
    gf === null || ga === null ? null : gf > ga ? "W" : gf < ga ? "L" : "D";

  const link = (row.enlace ?? "").trim();

  return {
    id: `${index}-${row.partido}-${row.fecha}`,
    microciclo: (row.microciclo ?? "").trim() || "Sin microciclo",
    fecha: (row.fecha ?? "").trim(),
    partido: sides.away ? `${sides.home} - ${sides.away}` : (row.partido ?? "").trim(),
    resultado: (row.resultado ?? "").trim(),
    ...sides,
    homeGoals: score?.home ?? null,
    awayGoals: score?.away ?? null,
    gf,
    ga,
    outcome,
    date: parseDate(row.fecha),
    link,
    embed: toEmbedUrl(link),
    esLiga: true,
    enCoding: false,
  };
}

function diaClave(fecha: Date) {
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");

  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

/**
 * La hoja de vídeos y el calendario de BeSoccer, en una sola lista.
 *
 * La hoja sólo tiene lo que se ha subido (hoy, un amistoso), así que los
 * partidos de liga ya jugados se completan con el calendario; cada uno enlaza
 * a su lista de vídeos de /coding. Lo que la hoja trae de antes de la primera
 * jornada es pretemporada y no cuenta en los indicadores.
 */
function unePartidos(deLaHoja: Match[], calendario: PartidoCastilla[]) {
  const deLiga = calendario.filter((p) => p.jornada > 0 && p.cuando);

  if (deLiga.length === 0) return deLaHoja;

  const dias = new Set(deLiga.map((p) => p.cuando.slice(0, 10)));
  const primero = deLiga.map((p) => p.cuando.slice(0, 10)).sort()[0];

  const hoja = deLaHoja.map((m) => {
    const dia = m.date ? diaClave(m.date) : "";

    const esLiga = dias.has(dia) || (dia !== "" && dia >= primero);

    return { ...m, esLiga, enCoding: esLiga && !m.link };
  });

  const cubiertos = new Set(hoja.map((m) => (m.date ? diaClave(m.date) : "")));

  const extra = deLiga
    .filter((p) => p.golesLocal !== null && p.golesVisitante !== null)
    .filter((p) => !cubiertos.has(p.cuando.slice(0, 10)))
    .map((p, i) => {
      const [anio, mes, dia] = p.cuando.slice(0, 10).split("-");

      const fila = toMatch(
        {
          microciclo: `Jornada ${p.jornada}`,
          fecha: `${dia}/${mes}/${anio}`,
          resultado: `${p.golesLocal}-${p.golesVisitante}`,
          partido: `${p.local} - ${p.visitante}`,
          enlace: "",
        },
        10000 + i
      );

      return { ...fila, enCoding: true };
    });

  return [...hoja, ...extra];
}

/* ------------------------------------------------------------------ */
/* Tokens de resultado                                                 */
/* ------------------------------------------------------------------ */

const OUTCOME = {
  W: {
    /* 27/12/2026 (jueces, fútbol): las mismas letras que Clasificación: G-E-P. */
    short: "G",
    label: "Victoria",
    /* 17/12/2026 (estilo común): el color va en el punto de la Pastilla; el texto, en tinta. */
    color: "#1B9E77",
    chip: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
    stripe: "bg-emerald-400/70",
  },
  D: {
    short: "E",
    label: "Empate",
    color: "#E5B23A",
    chip: "border-amber-400/25 bg-amber-400/10 text-amber-300",
    stripe: "bg-amber-400/70",
  },
  L: {
    short: "P",
    label: "Derrota",
    color: "#D9534F",
    chip: "border-rose-400/25 bg-rose-400/10 text-rose-300",
    stripe: "bg-rose-400/70",
  },
} as const;

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

export default function Page() {
  const [hojaMatches, setMatches] = useState<Match[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const { partidos: calendario } = useCalendario();

  /* La media de goles por equipo y partido de toda la liga, para tener con qué comparar los nuestros. */
  const golesLiga = useRemoteDoc<GolesDoc>({ key: DOC_GOLES, kind: "goles", fallback: GOLES_VACIO });
  const ligaPP = useMemo(() => {
    const ps = golesLiga.value.partidos ?? [];

    return ps.length > 0 ? ps.reduce((s, p) => s + p.gl + p.gv, 0) / (ps.length * 2) : null;
  }, [golesLiga.value.partidos]);

  /* 17/11/2026 (ronda 19, análisis): los puntos por partido de un equipo medio de la liga (3 con ganador, 2 si empatan, entre dos), para la raya de la curva. */
  const ligaPuntosPP = useMemo(() => {
    const ps = golesLiga.value.partidos ?? [];

    return ps.length > 0 ? ps.reduce((s, p) => s + (p.gl === p.gv ? 2 : 3), 0) / (ps.length * 2) : null;
  }, [golesLiga.value.partidos]);

  /* 17/11/2026 (ronda 19, marketing): el próximo rival, para su plan a un toque junto al título. */
  const relojPlanes = useAhora();
  /* 21/11/2026: el próximo con la regla de la portada (`proximoPartido`, hora de Madrid y 2,5 h de gracia), no «el primero sin marcador». */
  const proximoRival = useMemo(
    () => proximoPartido(calendario as PartidoCastilla[], relojPlanes),
    [calendario, relojPlanes],
  );

  /* 30/10/2026: la base de esa media (cuántos equipos y jornadas), para escribirla una vez bajo las tarjetas. */
  const ligaBase = useMemo(() => {
    const ps = golesLiga.value.partidos ?? [];

    if (!ps.length) return null;

    return {
      equipos: new Set(ps.flatMap((p) => [p.local, p.visitante])).size,
      jornadas: Math.max(...ps.map((p) => p.jornada)),
    };
  }, [golesLiga.value.partidos]);

  const matches = useMemo(
    () => unePartidos(hojaMatches, calendario as PartidoCastilla[]),
    [hojaMatches, calendario]
  );

  const [search, setSearch] = useState("");
  const [selectedMicro, setSelectedMicro] = useState("ALL");
  const [outcomeFilter, setOutcomeFilter] = useState<"ALL" | Outcome>("ALL");
  /* Por defecto sólo los partidos que tienen vídeo: el lunes se viene a verlo. */
  const [onlyWithVideo, setOnlyWithVideo] = useState(true);
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  /* Los escudos de los rivales, para el marcador de cada tarjeta. */
  const escudoRival = useEscudos();
  /* 27/12/2026 (jueces, marketing): CD Teruel y Juventud de Torremolinos salían sin escudo; si las estadísticas de rivales no lo traen, el buscador de Análisis de goles (lista de escudos de la categoría). */
  const escudoCategoria = useEscudoDe();
  const escudoDe = useCallback((equipo: string) => escudoRival(equipo) ?? escudoCategoria(equipo) ?? undefined, [escudoRival, escudoCategoria]);

  useEffect(() => {
    let cancelado = false;

    traeCsv(CSV_URL, { forzar: reloadKey > 0 })
      .then((csv) => {
        if (cancelado) return;

        const parsed = Papa.parse<MatchRow>(csv, {
          header: true,
          skipEmptyLines: true,
        });

        setMatches(
          parsed.data
            .filter((row) => (row?.partido ?? "").trim().length > 0)
            .map(toMatch)
        );

        setStatus("ready");
      })
      .catch((error) => {
        if (cancelado) return;

        console.error(error);
        setStatus("error");
      });

    return () => {
      cancelado = true;
    };
  }, [reloadKey]);

  const retry = () => {
    setStatus("loading");
    setReloadKey((k) => k + 1);
  };

  const micros = useMemo(() => {
    const byMicro = new Map<string, Match[]>();

    matches.forEach((m) => {
      byMicro.set(m.microciclo, [...(byMicro.get(m.microciclo) ?? []), m]);
    });

    const list = Array.from(byMicro.entries())
      .sort((a, b) => a[0].localeCompare(b[0], "es", { numeric: true }))
      .map(([value, items]) => ({
        value,
        label:
          items.length === 1
            ? `${value} · ${items[0].opponent}`
            : `${value} · ${items.length} partidos`,
        esLiga: items.some((m) => m.esLiga),
      }));

    /* 16/11/2026 (análisis): «Todos (12 de liga + 1 de pretemporada…)» no se
       entendía; la pretemporada va en su propio grupo del selector. */
    return {
      /* 16/11/2026 (expertos, ronda 18): sin número en el selector; el
         recuento, uno solo, va en la línea de los filtros (con la pretemporada aparte). */
      /* 17/11/2026 (ronda 19, fútbol): el selector dice qué entra en «todos». */
      todos: (() => {
        const deLiga = matches.filter((m) => m.esLiga).length;
        const pre = matches.length - deLiga;
        return pre > 0 ? `Todos (${deLiga} de liga + ${pre} de pretemporada)` : "Todos los partidos";
      })(),
      liga: list.filter((m) => m.esLiga),
      pretemporada: list.filter((m) => !m.esLiga),
    };
  }, [matches]);

  /* 16/11/2026 (fútbol): «Solo con vídeo» sólo sale si de verdad deja alguno fuera. */
  /* 27/12/2026: el último partido de liga con marcador, de todos (no del filtro), para la fila de arriba. */
  const ultimoJugado = useMemo(
    () => matches.filter((m) => m.outcome !== null && m.esLiga).sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0))[0] ?? null,
    [matches],
  );
  const algunoSinVideo = useMemo(() => matches.some((m) => !m.link && !m.enCoding), [matches]);
  const soloConVideo = onlyWithVideo && algunoSinVideo;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    const list = matches.filter((m) => {
      if (selectedMicro !== "ALL" && m.microciclo !== selectedMicro) return false;
      if (outcomeFilter !== "ALL" && m.outcome !== outcomeFilter) return false;
      if (soloConVideo && !m.link && !m.enCoding) return false;

      if (!q) return true;

      return (
        m.partido.toLowerCase().includes(q) ||
        m.opponent.toLowerCase().includes(q) ||
        m.microciclo.toLowerCase().includes(q) ||
        m.fecha.toLowerCase().includes(q)
      );
    });

    // Los partidos sin fecha válida van al final.
    return list.sort((a, b) => {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;

      const diff = a.date.getTime() - b.date.getTime();
      return sortDir === "desc" ? -diff : diff;
    });
  }, [matches, search, selectedMicro, outcomeFilter, soloConVideo, sortDir]);

  /* 05/12/2026 (jueces, análisis): el último partido de liga jugado, destacado en la parrilla. */
  const idUltimoJugado = useMemo(
    () => matches.filter((m) => m.esLiga && m.outcome !== null && m.date).sort((x, y) => (y.date as Date).getTime() - (x.date as Date).getTime())[0]?.id ?? null,
    [matches]
  );

  /* 30/10/2026: las fechas de los partidos de liga con resultado, para el sello «Datos hasta la J·». */
  const fechasJugadas = useMemo(
    () => matches.filter((m) => m.esLiga && m.outcome !== null && m.date).map((m) => diaClave(m.date as Date)),
    [matches]
  );

  const metrics = useMemo<Metrics>(() => {
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let goalsFor = 0;
    let goalsAgainst = 0;
    let played = 0;
    let withVideo = 0;

    filtered.forEach((m) => {
      if (m.link || m.enCoding) withVideo++;
      /* La pretemporada se ve, pero no cuenta en victorias ni en goles. */
      if (!m.esLiga) return;
      if (m.outcome === null || m.gf === null || m.ga === null) return;

      played++;
      goalsFor += m.gf;
      goalsAgainst += m.ga;

      if (m.outcome === "W") wins++;
      else if (m.outcome === "L") losses++;
      else draws++;
    });

    // La racha siempre se lee del más reciente al más antiguo.
    const lastFive = [...filtered]
      .filter((m) => m.outcome !== null && m.esLiga)
      .sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0))
      .slice(0, 5);
    const todos = [...filtered]
      .filter((m) => m.outcome !== null && m.esLiga)
      .sort((a, b) => (a.date?.getTime() ?? 0) - (b.date?.getTime() ?? 0));

    const pct = (n: number) => (played > 0 ? Math.round((n / played) * 100) : 0);

    return {
      total: filtered.length,
      played,
      withVideo,
      wins,
      draws,
      losses,
      goalsFor,
      goalsAgainst,
      diff: goalsFor - goalsAgainst,
      winPct: pct(wins),
      drawPct: pct(draws),
      /* El tercero se calcula por resta: tres porcentajes redondeados sumaban 101 %. */
      lossPct: played > 0 ? Math.max(0, 100 - pct(wins) - pct(draws)) : 0,
      avgFor: played > 0 ? (goalsFor / played).toFixed(1).replace(".", ",") : "0,0",
      avgAgainst: played > 0 ? (goalsAgainst / played).toFixed(1).replace(".", ",") : "0,0",
      lastFive,
      todos,
    };
  }, [filtered]);

  const hasFilters =
    search.trim().length > 0 ||
    selectedMicro !== "ALL" ||
    outcomeFilter !== "ALL" ||
    soloConVideo;

  const resetFilters = () => {
    setSearch("");
    setSelectedMicro("ALL");
    setOutcomeFilter("ALL");
    setOnlyWithVideo(false);
  };

  const selected = openIndex !== null ? filtered[openIndex] ?? null : null;
  /* 16/11/2026 (expertos, ronda 18): robos, pérdidas y faltas, sólo si ese partido está etiquetado. */
  const etiquetado = useEtiquetadoEnVideo();

  const goTo = useCallback(
    (delta: number) => {
      setOpenIndex((current) => {
        if (current === null) return current;

        const next = current + delta;
        return next < 0 || next > filtered.length - 1 ? current : next;
      });
    },
    [filtered.length]
  );

  // Esc para cerrar, flechas para navegar y bloqueo del scroll de fondo.
  useEffect(() => {
    if (openIndex === null) return;

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenIndex(null);
      else if (e.key === "ArrowRight") goTo(1);
      else if (e.key === "ArrowLeft") goTo(-1);
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [openIndex, goTo]);

  return (
    <>
      <div className="flex min-h-screen bg-[#0B0F14] text-white">
        <Sidebar />

        <main className="min-w-0 flex-1">
          <Topbar />

          <div className="px-4 pb-16 pt-6 sm:px-8 sm:pt-10">
            {/* HEADER */}
            <header className="mb-8">
              <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]">
                {/* 16/11/2026 (fútbol): el área del menú, no «Metodología»; 01/12/2026, sacada del menú. */}
                <Antetitulo />
              </p>

              <div className="mt-4 flex items-center gap-5">
                {/* 07/11/2026: el mismo nombre que en el menú. */}
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                  Vídeos de partidos
                </h1>

                <div className="h-px flex-1 bg-gradient-to-r from-[#C8A96B]/30 via-white/10 to-transparent" />
              </div>

              {/*
              | 17/12/2026 (estilo visual común, jueces): la racha de los últimos
              | cinco como Heroe con su micrográfico (un punto por partido: 3, 1
              | o 0) y el cambio frente a un equipo medio en los mismos partidos;
              | «tendencia» es una Pastilla gris y el subtítulo pasa al ⓘ. El
              | plan del próximo partido es el único botón oro de la pantalla, y
              | el sello de fechas va en la misma fila.
              */}
              {/* 27/12/2026 (jueces, fútbol): en escritorio la fila deja de tener un hueco: el Heroe, el último partido (marcador, post y goles) y el próximo (rival, fecha y plan). */}
              <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)_minmax(0,1fr)]">
                {metrics.played > 0 ? (
                  (() => {
                    const ptsDe = (m: Match) => (m.outcome === "W" ? 3 : m.outcome === "D" ? 1 : 0);
                    const pts = metrics.todos.reduce((s, m) => s + ptsDe(m), 0);
                    const n5 = metrics.lastFive.length;
                    const ult = metrics.lastFive.reduce((s, m) => s + ptsDe(m), 0);
                    const conRacha = n5 >= 3;
                    const serie: PuntoMini[] = [...metrics.lastFive].reverse().map((m) => ({
                      v: ptsDe(m),
                      color: OUTCOME[m.outcome as Outcome].color,
                      titulo: `${m.microciclo} · ${m.opponent} ${marcadorNuestro(m)} · ${ptsDe(m)} pt`,
                    }));
                    const medio = ligaPuntosPP !== null && conRacha ? ligaPuntosPP * n5 : null;
                    return (
                      <Heroe
                        etiqueta={conRacha ? `Puntos · últimos ${n5} de liga` : "Puntos en liga"}
                        valor={conRacha ? ult : pts}
                        unidad={`de ${(conRacha ? n5 : metrics.played) * 3}`}
                        serie={conRacha ? serie : undefined}
                        media={conRacha ? (ligaPuntosPP ?? null) : null}
                        delta={
                          <>
                            {medio !== null ? <Delta puntos={Math.round((ult - medio) * 10) / 10} sentido="mas" sufijo=" frente a un equipo medio" /> : null}
                            {conRacha ? <Pastilla color={ESTADO.neutro} titulo={`Muestra de ${n5} partidos`}>tendencia</Pastilla> : null}
                          </>
                        }
                        info={
                          <>
                            El vídeo de análisis de cada partido ya jugado, microciclo a microciclo. {conRacha ? `La cifra: puntos de los ${n5} últimos partidos de liga (${pts} de ${metrics.played * 3} en la temporada). Cada barra es un partido, del más antiguo al más reciente, del color de su resultado; la raya, lo que suma por partido un equipo medio de la liga. Con ${n5} partidos es una tendencia, no una conclusión.` : ""}
                          </>
                        }
                      />
                    );
                  })()
                ) : null}
                {ultimoJugado ? (
                  (() => {
                    const m = ultimoJugado;
                    const d = m.date ? diaClave(m.date) : "";
                    const tok = m.outcome ? OUTCOME[m.outcome] : null;
                    return (
                      <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Último partido · {m.microciclo}</span>
                        <span className="flex min-w-0 items-center gap-2">
                          <EscudoEquipo nombre={m.opponent} escudo={escudoDe(m.opponent)} lado={22} />
                          <span className="min-w-0 truncate text-sm font-semibold text-white">{m.home} {m.homeGoals ?? ""}-{m.awayGoals ?? ""} {m.away}</span>
                        </span>
                        <span className="flex flex-wrap items-center gap-1.5">
                          {tok ? <Pastilla color={tok.color}>{tok.label}</Pastilla> : null}
                          <span className="font-mono text-xs tabular-nums text-white/55">{formatDate(m)}</span>
                        </span>
                        {d ? (
                          <span className="mt-auto flex flex-wrap gap-1.5 text-[13px] font-semibold">
                            <Link href={urlPostDelPartido(d, m.opponent)} className={`${BOTON_TARJETA} border-[#C8A96B]/50 text-white`}>
                              Post del partido
                            </Link>
                            {(m.homeGoals ?? 0) + (m.awayGoals ?? 0) > 0 ? (
                              <BotonGolesEnVideo equipo={m.opponent} fecha={d} className={BOTON_TARJETA} title="Los goles de este partido en vídeo, de los dos equipos">
                                ▶ Goles
                              </BotonGolesEnVideo>
                            ) : null}
                          </span>
                        ) : null}
                      </div>
                    );
                  })()
                ) : null}
                <div className="flex min-w-0 flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4">
                  {proximoRival ? (
                    <>
                      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Próximo partido · J{proximoRival.jornada}</span>
                      <span className="flex min-w-0 items-center gap-2">
                        <EscudoEquipo nombre={proximoRival.rival} escudo={escudoDe(proximoRival.rival)} lado={22} />
                        <span className="min-w-0 truncate text-sm font-semibold text-white">{proximoRival.rival}</span>
                      </span>
                      <span className="font-mono text-xs tabular-nums text-white/55">
                        {proximoRival.lado === "casa" ? "En casa" : "Fuera"}
                        {proximoRival.cuando ? ` · ${fechaProximo(proximoRival.cuando)}` : ""}
                      </span>
                      <Link
                        href={conRivalEnUrl("/match-preparation", { equipo: proximoRival.rival })}
                        className="mt-auto inline-flex min-h-11 max-w-full items-center gap-2 self-start rounded-full bg-[#C8A96B] px-4 text-sm font-semibold text-black transition hover:brightness-110 sm:min-h-9"
                      >
                        <span className="truncate">Plan del próximo partido</span>
                        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
                      </Link>
                    </>
                  ) : null}

                  {/* 16/11/2026 (marketing): sin «Jornada completa», que repetía «Datos hasta la J·». */}
                  <SelloDeFechas fuente="Calendario" fechas={fechasJugadas} queEs="partidos" sinCompleta />
                </div>
              </div>
            </header>

            {/* MÉTRICAS */}
            {metrics.played > 0 ? <MetricsPanel metrics={metrics} ligaPP={ligaPP} ligaPuntosPP={ligaPuntosPP} ligaBase={ligaBase} escudoDe={escudoDe} /> : null}

            {/* FILTROS */}
            <div className="sticky top-20 z-20 -mx-4 mt-8 border-y border-white/[0.08] bg-[#0B0F14]/90 px-4 py-4 backdrop-blur-xl sm:-mx-8 sm:px-8 md:top-24">
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative min-w-0 flex-1 sm:min-w-[240px]">
                  <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />

                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar rival, partido, microciclo o fecha…"
                    aria-label="Buscar partido"
                    className="w-full rounded-xl border border-white/10 bg-white/[0.03] py-3 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-[#C8A96B]/50 focus:bg-white/[0.05]"
                  />
                </div>

                <div className="relative">
                  <select
                    value={selectedMicro}
                    onChange={(e) => setSelectedMicro(e.target.value)}
                    aria-label="Filtrar por microciclo"
                    className="w-full appearance-none rounded-xl border border-white/10 bg-white/[0.03] py-3 pl-4 pr-10 text-sm text-white outline-none transition focus:border-[#C8A96B]/50 sm:w-[300px] [&>option]:bg-[#11161C]"
                  >
                    <option value="ALL">{micros.todos}</option>
                    {micros.pretemporada.length > 0 ? (
                      <>
                        <optgroup label="Liga">
                          {micros.liga.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </optgroup>
                        <optgroup label="Pretemporada (no cuenta en las cifras)">
                          {micros.pretemporada.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </optgroup>
                      </>
                    ) : (
                      micros.liga.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))
                    )}
                  </select>

                  <ChevronRight
                    aria-hidden
                    className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 rotate-90 text-white/35"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
                  title="Cambiar el orden por fecha"
                  className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/80 transition hover:border-white/25 hover:text-white"
                >
                  <ArrowUpDown className="h-4 w-4" />
                  {sortDir === "desc" ? "Más recientes" : "Más antiguos"}
                </button>
              </div>

              {/* 17/12/2026 (estilo común): resultado y «con vídeo» con Segmentos del kit, en una fila; «Limpiar» sólo con filtro activo. */}
              <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
                <Segmentos
                  etiqueta="Filtrar por resultado"
                  valor={outcomeFilter}
                  onCambia={setOutcomeFilter}
                  pequeño
                  opciones={[
                    { k: "ALL", t: "Todos" },
                    { k: "W", t: "Victorias" },
                    { k: "D", t: "Empates" },
                    { k: "L", t: "Derrotas" },
                  ]}
                />

                {algunoSinVideo ? (
                  <Segmentos
                    etiqueta="Con vídeo o todos"
                    valor={onlyWithVideo ? "video" : "todos"}
                    onCambia={(v) => setOnlyWithVideo(v === "video")}
                    pequeño
                    opciones={[
                      { k: "video", t: <><Video className="h-3.5 w-3.5" aria-hidden />Solo con vídeo</> },
                      { k: "todos", t: "Con y sin vídeo" },
                    ]}
                  />
                ) : null}

                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="flex min-h-[30px] items-center gap-1.5 rounded-full border border-white/10 px-3 text-xs text-white/60 transition hover:border-white/25 hover:text-white"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Limpiar
                  </button>
                )}

                <span className="ml-auto text-xs text-white/60">
                  <span className="font-mono font-semibold tabular-nums text-white">
                    {filtered.length}
                  </span>{" "}
                  {filtered.length === 1 ? "partido" : "partidos"}
                  {filtered.length > metrics.played && metrics.played > 0 ? ` (${metrics.played} de liga y ${filtered.length - metrics.played} sin contar en las cifras)` : ""} ·{" "}
                  {metrics.withVideo} con vídeo
                </span>
              </div>
            </div>

            {/* LISTADO */}
            <div className="mt-8">
              {status === "loading" && <SkeletonGrid />}

              {status === "error" && (
                <EmptyState
                  icon={<XCircle className="h-6 w-6" />}
                  title="No se han podido cargar los partidos"
                  description="Revisa la conexión o el acceso a la hoja de cálculo e inténtalo de nuevo."
                  action={
                    <button
                      type="button"
                      onClick={retry}
                      className="rounded-xl bg-[#C8A96B] px-4 py-2.5 text-sm font-medium text-black transition hover:opacity-90"
                    >
                      Reintentar
                    </button>
                  }
                />
              )}

              {status === "ready" && filtered.length === 0 && (
                <EmptyState
                  icon={<Search className="h-6 w-6" />}
                  title={
                    matches.length === 0
                      ? "Todavía no hay partidos publicados"
                      : "Ningún partido coincide con los filtros"
                  }
                  description={
                    matches.length === 0
                      ? "Los vídeos de análisis aparecerán aquí en cuanto se añadan a la hoja de la temporada."
                      : "Prueba a ampliar la búsqueda o restablece los filtros activos."
                  }
                  action={
                    hasFilters ? (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-2.5 text-sm text-white transition hover:border-[#C8A96B]/50"
                      >
                        <RotateCcw className="h-4 w-4" />
                        Limpiar filtros
                      </button>
                    ) : null
                  }
                />
              )}

              {status === "ready" && filtered.length > 0 && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((match, index) => (
                    <MatchCard
                      key={match.id}
                      ultimo={match.id === idUltimoJugado}
                      match={match}
                      escudoDe={escudoDe}
                      etiquetado={etiquetado}
                      onOpen={() => setOpenIndex(index)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      {selected && (
        <MatchModal
          match={selected}
          position={{ index: openIndex ?? 0, total: filtered.length }}
          onClose={() => setOpenIndex(null)}
          onPrev={() => goTo(-1)}
          onNext={() => goTo(1)}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Métricas                                                            */
/* ------------------------------------------------------------------ */

function MetricsPanel({
  metrics,
  ligaPP,
  ligaPuntosPP,
  ligaBase,
  escudoDe,
}: {
  metrics: Metrics;
  ligaPP: number | null;
  ligaPuntosPP: number | null;
  ligaBase: { equipos: number; jornadas: number } | null;
  escudoDe: (team: string) => string | undefined;
}) {
  /* 08/11/2026: frente a la liga con el sentido en palabras («igual»,
     «0,2 mejor»), para no comparar cifras a ojo. */
  /* 11/11/2026 (expertos, ronda 2): el juicio frente a la liga, con flecha y
     color (verde mejor, naranja peor), y la misma base en las dos tarjetas. */
  const frenteLiga = (goles: number, mejorAlto: boolean): Juicio | undefined => {
    if (ligaPP === null || metrics.played === 0) return undefined;
    const coma = (n: number) => n.toFixed(1).replace(".", ",");
    /* 16/11/2026 (análisis): la diferencia en goles, con signo y su base
       («16 en 12 frente a 15,6»), en vez de «igual que la liga 1,3»: lo que
       habría marcado un equipo medio de la liga en los mismos partidos. */
    /* 16/11/2026 (expertos, ronda 18): una sola unidad, por partido; el total va en la cifra grande. */
    const porPartido = goles / metrics.played;
    const d = Math.round((porPartido - ligaPP) * 10) / 10;

    if (Math.abs(d) < 0.05) return { texto: "Como la liga", mejor: null };

    const mejor = (d > 0) === mejorAlto;

    return { texto: `${d > 0 ? "▲ +" : "▼ −"}${coma(Math.abs(d))} por partido: ${mejor ? "mejor" : "peor"} que la liga`, mejor };
  };
  const coma1 = (n: number) => n.toFixed(1).replace(".", ",");
  const [vista, setVista] = useVistaAnalisis("match-plans");
  const puntos = metrics.todos.reduce<number[]>((acc, m) => [...acc, (acc.length ? acc[acc.length - 1] : 0) + (m.outcome === "W" ? 3 : m.outcome === "D" ? 1 : 0)], []);
  const totalPuntos = puntos.length ? puntos[puntos.length - 1] : 0;
  const baseLiga = ligaBase && ligaPP !== null
    ? ` · liga ${coma1(ligaPP)} por partido (media de los ${ligaBase.equipos} equipos, J1–J${ligaBase.jornadas})`
    : "";

  return (
    /*
    | 17/12/2026 (estilo visual común, jueces): un Bloque del kit. El titular es
    | una línea con la conclusión; la base (por partido, qué es la media, hasta
    | qué jornada, «tendencia») y la leyenda del gráfico van al ⓘ.
    */
    (() => {
      const medio = ligaPuntosPP !== null ? ligaPuntosPP * metrics.played : null;
      const vde = `${metrics.todos.filter((m) => m.outcome === "W").length}V ${metrics.todos.filter((m) => m.outcome === "D").length}E ${metrics.todos.filter((m) => m.outcome === "L").length}D`;
      let frase: string;
      let base: string;
      if (medio === null) {
        frase = `${totalPuntos} de ${metrics.played * 3} puntos (${Math.round((totalPuntos / Math.max(1, metrics.played * 3)) * 100)} %) · ${vde}`;
        base = `Calendario de BeSoccer · ${metrics.played} de liga`;
      } else {
        /* 14/12/2026 (jueces): la misma cuenta y el mismo redondeo que la Clasificación (lib/equipo-medio): 21,8 − 21 = 0,8. */
        const fm = frenteAEquipoMedio(totalPuntos, ligaPuntosPP ?? 0, metrics.played);
        const d = fm.dif;
        const coma2 = (n: number) => n.toFixed(2).replace(".", ",");
        const pp = `${coma2(totalPuntos / Math.max(1, metrics.played))} por partido frente a ${coma2(medio / Math.max(1, metrics.played))}`;
        base = `${totalPuntos} puntos (${pp}) · un equipo medio: ${coma1(fm.medio)}, la media de los ${ligaBase?.equipos ?? 20} equipos${ligaBase ? ` tras la J${ligaBase.jornadas}` : ""}${metrics.played < 20 ? ` · ${metrics.played} ${metrics.played === 1 ? "partido" : "partidos"}, tendencia` : ""} · calendario de BeSoccer`;
        frase = `${Math.abs(d) < 0.5 ? "Como un equipo medio" : `${coma1(Math.abs(d))} ${Math.abs(d) === 1 ? "punto" : "puntos"} ${d > 0 ? "por encima" : "por debajo"} de un equipo medio`} · ${vde}`;
      }
      return (
    <Bloque
      titulo="¿Cómo va la temporada?"
      frase={frase}
      accion={<ConmutadorVista vista={vista} onCambia={setVista} />}
      info={
        <>
          <span className="block">{base}.</span>
          <span className="mt-1.5 block">Línea oro: puntos acumulados del Castilla tras cada partido de liga. Raya discontinua: un equipo medio (media de los {ligaBase?.equipos || 20} equipos{ligaBase ? ` tras la J${ligaBase.jornadas}` : ""}). Cada punto lleva la letra (V, E, D) y el color del resultado; toca uno para ir a su tarjeta.</span>
          <span className="mt-1.5 block">«Detalle» añade la tira partido a partido y los goles a favor, en contra y la diferencia frente a la liga.</span>
        </>
      }
    >
      {vista === "visual" && puntos.length >= 2 ? <CurvaPuntos puntos={puntos} partidos={metrics.todos} ligaPuntosPP={ligaPuntosPP} equipos={ligaBase?.equipos ?? 0} jornadas={ligaBase?.jornadas ?? 0} /> : null}
      {/* 17/11/2026 (ronda 19, fútbol y marketing): en Visual la tira repetía la curva y las tarjetas; queda en Detalle. */}
      {vista === "detalle" ? (
      <div className="grid grid-cols-1 gap-3">

        {/* 08/11/2026: «4 de 10» salía en el titular y otra vez en tres
            tarjetas: queda una barra con los partidos en orden y el reparto. */}
        <div id="partido-a-partido" className="scroll-mt-28 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
          {/* 10/11/2026: una sola tira (antes había otra de «Últimos 5» en
              el orden contrario): del más antiguo al más reciente, con la
              jornada debajo y los cinco últimos marcados. */}
          <p className="text-[11px] uppercase tracking-[0.18em] text-white/45">Partido a partido</p>
          {/* 16/11/2026 (ronda 18): en el móvil, una sola fila que se desliza (la tira ocupaba casi dos pantallas). */}
          <div className="mt-3 flex items-start gap-1.5 max-sm:-mx-1 max-sm:overflow-x-auto max-sm:px-1 max-sm:pb-1 sm:flex-wrap">
            {metrics.todos.map((m, i) => {
              const token = OUTCOME[m.outcome as Outcome];
              const reciente = i >= metrics.todos.length - metrics.lastFive.length;
              /* 11/11/2026: era /(d+)/ (la barra se perdió) y salía «Jd». */
              const jornada = m.microciclo.match(/(\d+)/)?.[1];
              const marcador = marcadorNuestro(m);
              const texto = `${jornada ? `J${jornada}` : m.microciclo} · ${m.opponent} · ${marcador} (${m.isHome ? "en casa" : "fuera"}) · ${token.label} · ${formatDate(m)}`;

              return (
                <a key={m.id} href={`#partido-${m.id}`} title={`${texto}: ir a su tarjeta`} className="flex w-[3.4rem] shrink-0 flex-col items-center gap-0.5 rounded-md transition hover:bg-white/[0.05]">
                  {/* 16/11/2026 (marketing): el rival (escudo) y la fecha en cada recuadro. */}
                  <EscudoEquipo nombre={m.opponent} escudo={escudoDe(m.opponent)} lado={18} />
                  <span
                    aria-label={texto}
                    role="img"
                    className={cn(
                      "flex h-7 min-w-9 items-center justify-center rounded-md border px-1 text-[11px] font-semibold tabular-nums",
                      token.chip,
                      reciente && "ring-1 ring-[#C8A96B]/60",
                    )}
                  >
                    {/* 16/11/2026 (fútbol): el nuestro primero, como en Histórico. */}
                    {marcador && marcador.length <= 5 ? marcador : token.short}
                  </span>
                  {jornada ? (
                    <span className="text-[11px] tabular-nums text-white/60">
                      J{jornada}
                      <span className="text-white/55"> · {m.isHome ? "C" : "F"}</span>
                    </span>
                  ) : null}
                  {m.date ? <span className="text-[11px] tabular-nums text-white/60">{diaMes.format(m.date)}</span> : null}
                </a>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-white/55">
            Del más antiguo al más reciente; con borde dorado, los {metrics.lastFive.length} últimos. Encima, el escudo del rival; debajo, la jornada, C en casa o F fuera, y la fecha · el marcador, el nuestro primero: verde, victoria; ámbar, empate; rojo, derrota. Cada uno lleva a su tarjeta.
          </p>
        </div>
      </div>
      ) : null}

      {vista === "detalle" ? (
      <>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat
          title="Goles a favor"
          value={metrics.goalsFor}
          hint={`${metrics.avgFor} por partido (${metrics.goalsFor} en ${metrics.played})${baseLiga} · más es mejor`}
          juicio={frenteLiga(metrics.goalsFor, true)}
          icon={<Goal className="h-4 w-4" />}
        />

        <Stat
          title="Goles en contra"
          value={metrics.goalsAgainst}
          hint={`${metrics.avgAgainst} por partido (${metrics.goalsAgainst} en ${metrics.played})${baseLiga} · menos es mejor`}
          juicio={frenteLiga(metrics.goalsAgainst, false)}
          icon={<Target className="h-4 w-4" />}
        />

        <Stat
          title="Diferencia"
          value={`${metrics.diff > 0 ? "+" : ""}${metrics.diff}`}
          hint="Saldo goleador"
          accent={
            metrics.diff > 0
              ? "text-emerald-400"
              : metrics.diff < 0
              ? "text-rose-400"
              : undefined
          }
        />

        {/* 10/11/2026: la tarjeta «Últimos 5» se quita: la racha va en el titular
            como tendencia reciente y los cinco, marcados en la tira de arriba. */}
      </div>

      {/* 30/10/2026: la barra «3 de 9 victorias · 3 V 3 E 3 D» repetía las tres
          tarjetas de arriba; queda una sola vista (marketing). En su sitio, la
          base de la media de la liga, escrita una vez (análisis). */}
      </>
      ) : null}
    </Bloque>
      );
    })()
  );
}

/**
 * 16/11/2026 (ronda 18): los puntos acumulados partido a partido, con cada
 * punto del color del resultado. Sin referencia inventada: sólo la nuestra.
 */
function CurvaPuntos({ puntos, partidos, ligaPuntosPP, equipos, jornadas }: { puntos: number[]; partidos: Match[]; ligaPuntosPP: number | null; equipos: number; jornadas: number }) {
  /*
  | 17/12/2026 (estilo común, fútbol): el SVG se dibuja al ancho real de la
  | caja (antes 640 escalado: en el móvil los ejes salían a 6 px). En el móvil,
  | 200 px de alto; las etiquetas, siempre a 11 px de verdad.
  */
  const caja = useRef<HTMLElement>(null);
  const [ancho, setAncho] = useState(640);
  useEffect(() => {
    const el = caja.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      if (w > 0) setAncho((a) => (a === w ? a : w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const alto = ancho < 520 ? 200 : 170;
  const m = { izq: 28, der: 12, arr: 10, abj: 22 };
  /* 17/11/2026 (ronda 19, análisis): la raya de un equipo medio de la liga, como en Histórico. */
  const liga = ligaPuntosPP !== null ? puntos.map((_, i) => ligaPuntosPP * (i + 1)) : null;
  /* 20/11/2026 (ronda 4, análisis): la misma escala que Histórico de la
     Competición (hasta el máximo real, en pasos de 3 o 6), no hasta los
     puntos posibles: 36 aquí y 24 allí con la misma serie. */
  const maximo = Math.max(3, ...puntos, ...(liga ?? []));
  const paso = maximo > 12 ? 6 : 3;
  const max = Math.ceil(maximo / paso) * paso;
  const marcas = Array.from({ length: max / paso + 1 }, (_, k) => k * paso);
  const x = (i: number) => m.izq + (i / Math.max(1, puntos.length - 1)) * (ancho - m.izq - m.der);
  const y = (v: number) => alto - m.abj - (v / max) * (alto - m.arr - m.abj);
  const color = (o: Outcome | null) => (o === "W" ? "#34D399" : o === "D" ? "#FDE68A" : "#FB7185");
  return (
    <figure ref={caja} id="partido-a-partido" className="mb-3 min-w-0 scroll-mt-28 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
      <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} className="block h-auto w-full" role="img" aria-label={`Puntos acumulados: ${puntos[puntos.length - 1]} en ${puntos.length} partidos`}>
        {marcas.map((v) => (
          <g key={v}>
            <line x1={m.izq} x2={ancho - m.der} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={0.12} />
            <text x={m.izq - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill="currentColor" fillOpacity={0.6}>
              {v}
            </text>
          </g>
        ))}
        {liga ? <polyline points={liga.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="currentColor" strokeOpacity={0.5} strokeWidth={1.5} strokeDasharray="5 4" /> : null}
        <polyline points={puntos.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="#C8A96B" strokeWidth={2.5} strokeLinejoin="round" />
        {/* 14/12/2026 (jueces, segunda vuelta): la diferencia de la última jornada, sobre la propia línea («21 frente a 21,8»). */}
        {liga && puntos.length ? (
          <text
            x={x(puntos.length - 1) - 12}
            y={Math.min(y(puntos[puntos.length - 1]), y(liga[liga.length - 1])) - 10}
            textAnchor="end"
            fontSize={12}
            fontWeight={700}
            fill="currentColor"
            stroke="var(--rmcf-surface, #11161C)"
            strokeWidth={3}
            paintOrder="stroke"
            strokeLinejoin="round"
          >
            {`${puntos[puntos.length - 1]} frente a ${frenteAEquipoMedio(puntos[puntos.length - 1], ligaPuntosPP ?? 0, puntos.length).medio.toFixed(1).replace(".", ",")}`}
          </text>
        ) : null}
        {puntos.map((v, i) => {
          const p = partidos[i];
          const j = p?.microciclo.match(/(\d+)/)?.[1];
          return (
            <g key={p?.id ?? i}>
              {/* 17/11/2026 (ronda 19): cada punto lleva a la tarjeta de su partido. */}
              <a href={p ? `#partido-${p.id}` : undefined}>
                <circle cx={x(i)} cy={y(v)} r={12} fill="transparent" />
                {/* 27/11/2026 (ronda 9, fútbol): el empate, en el ámbar claro de la chapa «Empate» con su borde ámbar (de día salía marrón y se confundía con la derrota), y la letra V/E/D dentro del punto, como en la racha del Histórico. */}
                <circle
                  cx={x(i)}
                  cy={y(v)}
                  r={7.5}
                  fill={color(p?.outcome ?? null)}
                  stroke={p?.outcome === "D" ? "#B45309" : "#0B0F14"}
                  strokeWidth={p?.outcome === "D" ? 1.5 : 1}
                >
                  <title>{`${j ? `J${j} · ` : ""}${p?.opponent ?? ""} ${p ? marcadorNuestro(p) : ""} · ${v} puntos. Ir a su tarjeta`}</title>
                </circle>
                {p ? (
                  <text x={x(i)} y={y(v) + 3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#0B0F14" style={{ pointerEvents: "none" }}>
                    {OUTCOME[p.outcome as Outcome]?.short ?? ""}
                  </text>
                ) : null}
              </a>
              {j && (i % Math.ceil(puntos.length / Math.max(4, Math.floor(ancho / 52))) === 0 || i === puntos.length - 1) ? (
                <text x={x(i)} y={alto - 6} textAnchor="middle" fontSize={11} fill="currentColor" fillOpacity={0.6}>
                  J{j}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      {/* 17/12/2026 (estilo común): la leyenda y el pie, al ⓘ del Bloque; aquí, sólo las dos cifras en una línea. */}
      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[12px] tabular-nums text-white/75">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-[3px] w-5 rounded" style={{ background: "#C8A96B" }} aria-hidden /> Castilla {puntos[puntos.length - 1]}
        </span>
        {liga ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-5 border-t-2 border-dashed" style={{ borderColor: "rgb(var(--rmcf-ink-rgb) / .5)" }} aria-hidden />
            Equipo medio {liga[liga.length - 1].toFixed(1).replace(".", ",")}
          </span>
        ) : null}
        <span className="sr-only">Equipo medio: media de los {equipos || 20} equipos{jornadas ? ` tras la J${jornadas}` : ""}.</span>
      </p>
    </figure>
  );
}

/** Frente a la liga: el texto («▲ 0,2 mejor que la liga 1,4») y si es mejor (`null`: igual). */
type Juicio = { texto: string; mejor: boolean | null };

function Stat({
  title,
  value,
  hint,
  icon,
  accent,
  juicio,
}: {
  title: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  accent?: string;
  juicio?: Juicio;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 transition hover:border-white/20">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] uppercase tracking-[0.18em] text-white/45">
          {title}
        </p>

        {icon && (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#C8A96B]/10 text-[#C8A96B]">
            {icon}
          </span>
        )}
      </div>

      <p
        className={cn(
          "mt-3 text-3xl font-semibold tabular-nums sm:text-4xl",
          accent
        )}
      >
        {value}
      </p>

      {juicio ? (
        <p
          className="mt-1 text-[12px] font-semibold"
          style={{ color: juicio.mejor === null ? "rgb(var(--rmcf-ink-rgb) / .6)" : juicio.mejor ? "var(--rmcf-dif-mejor)" : "var(--rmcf-dif-peor)" }}
        >
          {juicio.texto}
        </p>
      ) : null}
      {hint && <p className="mt-1 text-[11px] text-white/55">{hint}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tarjeta de partido                                                  */
/* ------------------------------------------------------------------ */

const BOTON_TARJETA =
  "inline-flex min-h-11 items-center rounded-xl border border-white/15 bg-white/[0.03] px-3 text-white/80 transition hover:border-[#C8A96B]/50 hover:text-white sm:min-h-9";

function MatchCard({
  match,
  ultimo = false,
  escudoDe,
  etiquetado,
  onOpen,
}: {
  match: Match;
  /** 05/12/2026 (jueces, análisis): la última jornada jugada se destaca en la parrilla. */
  ultimo?: boolean;
  escudoDe: (team: string) => string | undefined;
  etiquetado: Etiquetado | null;
  onOpen: () => void;
}) {
  const token = match.outcome ? OUTCOME[match.outcome] : null;
  const hasVideo = Boolean(match.link);

  const homeWins =
    match.homeGoals !== null &&
    match.awayGoals !== null &&
    match.homeGoals > match.awayGoals;

  const awayWins =
    match.homeGoals !== null &&
    match.awayGoals !== null &&
    match.awayGoals > match.homeGoals;

  // Toda la tarjeta es clicable cuando hay vídeo; si no, es informativa.
  const Wrapper = hasVideo ? "button" : "div";

  /* 31/10/2026: Hudl, la grabación táctica y el resumen de la RFEF van debajo,
     fuera del botón de la tarjeta (un enlace no puede ir dentro de un botón). */
  const dia = match.date ? diaClave(match.date) : "";

  /*
  | 27/11/2026 (jueces, ronda 10): en un partido jugado, a la vista sólo «Post
  | del partido» y «Goles»; Coding, Hudl, la grabación táctica y el resumen
  | pasan a «Análisis (n)» con robos, pérdidas y faltas. Se cuentan con la
  | misma regla con la que AccesosVideo decide qué pinta.
  */
  const principal = useOrdenadorPrincipal();
  const conFila = Boolean(dia) && match.outcome !== null;
  const enlacesVideo = dia ? enlacesDelDia(dia) : null;
  const videoPartido = enlacesVideo?.hudl
    ? { url: enlacesVideo.hudl.url, titulo: `El partido en Hudl: ${enlacesVideo.partido}` }
    : enlacesVideo?.resumen
      ? { url: enlacesVideo.resumen.url, titulo: `Resumen en YouTube · ${enlacesVideo.resumen.canal}` }
      : null;
  const deVideo = conFila
    ? (match.enCoding ? 1 : 0) +
      (enlacesVideo?.hudl || (match.esLiga && match.outcome !== null) ? 1 : 0) +
      (principal && enlacesVideo?.tactica ? 1 : 0) +
      (enlacesVideo?.resumen ? 1 : 0)
    : 0;

  return (
    <div
      id={`partido-${match.id}`}
      className={cn(
        "group relative flex h-full scroll-mt-40 flex-col rounded-2xl border border-white/[0.08] bg-white/[0.03] transition",
        ultimo && "border-[#C8A96B]/55 ring-1 ring-[#C8A96B]/40",
        hasVideo && "hover:border-[#C8A96B]/40 hover:bg-white/[0.06]"
      )}
    >
      <span
        aria-hidden
        className={cn(
          /* 17/12/2026: sin overflow-hidden en la tarjeta (el menú «⋯» saldría recortado); la franja lleva su propio redondeo. */
          "absolute inset-y-0 left-0 w-[3px] rounded-l-2xl",
          token ? token.stripe : "bg-white/15"
        )}
      />

      <Wrapper
        {...(hasVideo ? { type: "button" as const, onClick: onOpen } : {})}
        className={cn(
          "relative block w-full text-left",
          /* El anillo va por dentro (ring-inset). */
          hasVideo &&
            "rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C8A96B]/60"
        )}
      >
      <span className="block p-5 pl-6">
        <span className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-[#C8A96B]/12 px-3 py-1 text-[11px] font-medium text-[#C8A96B] [overflow-wrap:anywhere]">
              {match.microciclo}
            </span>
            {ultimo ? (
              <span className="rounded-full bg-[#C8A96B] px-2.5 py-1 text-[11px] font-semibold text-black">Último jugado</span>
            ) : null}
          </span>

          <span
            className="flex shrink-0 items-center gap-1.5 text-[11px] text-white/45"
            title={match.isHome ? "Partido en casa" : "Partido fuera"}
          >
            {match.isHome ? (
              <House className="h-3.5 w-3.5" />
            ) : (
              <Plane className="h-3.5 w-3.5" />
            )}
            {match.isHome ? "Casa" : "Fuera"}
          </span>
        </span>

        {/* Marcador */}
        <span className="mt-4 block space-y-1.5">
          <TeamRow
            name={match.home}
            goals={match.homeGoals}
            isRM={match.isHome}
            isWinner={homeWins}
            escudo={escudoDe(match.home)}
          />

          <TeamRow
            name={match.away}
            goals={match.awayGoals}
            isRM={!match.isHome}
            isWinner={awayWins}
            escudo={escudoDe(match.away)}
          />
        </span>

        <span className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-4">
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-white/65">
            <CalendarDays className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-mono tabular-nums">{formatDate(match)}</span>
          </span>

          {/* Sin resultado, el chip no sale (07/11/2026). 17/12/2026 (estilo común): Pastilla del kit, el color en el punto y el texto en tinta. */}
          {token && (
            <span className="shrink-0">
              <Pastilla color={token.color}>{token.label}</Pastilla>
            </span>
          )}
        </span>

        {hasVideo ? (
          /* 17/12/2026 (estilo común): un solo botón oro por pantalla (el plan del próximo); aquí, neutro con el icono en oro. */
          <span className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#C8A96B]/45 bg-[#C8A96B]/10 px-4 py-2.5 text-sm font-semibold text-white transition group-hover:bg-[#C8A96B]/20">
            <Play className="h-4 w-4 text-[#C8A96B]" />
            Ver vídeo análisis
          </span>
        ) : null}
      </span>
      </Wrapper>

      {/* 16/11/2026 (análisis, fútbol): «Cortes en Coding» deja de ser el
          botón dorado (no se sabe desde aquí si tiene cortes) y va en la
          fila de accesos, con Hudl y el resumen, con iconos y etiqueta corta. */}
      {/* 16/11/2026 (expertos, ronda 18): los accesos abajo del todo, para que
          las tarjetas de una fila queden alineadas aunque a una le falte un botón. */}
      <div className="mt-auto">
      {conFila ? null : dia ? (
        <AccesosVideo
          dia={dia}
          jugado={match.esLiga && match.outcome !== null}
          coding={match.enCoding ? "/coding?ambito=partido" : undefined}
          className="-mt-2 px-5 pb-3 pl-6"
        />
      ) : match.enCoding ? (
        <AccesosVideo dia="" jugado={false} coding="/coding?ambito=partido" className="-mt-2 px-5 pb-3 pl-6" />
      ) : null}
      {/* El análisis del partido a un toque, con el partido ya elegido. Robos,
          pérdidas y faltas sólo si ese partido está etiquetado. */}
      {dia && match.outcome !== null ? (
        /* 17/11/2026 (ronda 19, marketing y análisis): botones táctiles (44 px en
           el móvil) en vez de enlaces de letra pequeña, y los goles de ese
           partido (análisis de goles con el Castilla) además de su post. */
        <nav aria-label={`Análisis del partido contra ${match.opponent}`} className="flex flex-wrap items-center gap-1.5 px-5 pb-5 pl-6 text-[13px] font-semibold">
          {/* 20/11/2026 (ronda 4, los tres jueces): siempre la misma fila —el post
              del partido y sus goles— y lo etiquetado (robos, pérdidas, faltas)
              plegado en «Análisis», en el mismo orden en todas las tarjetas. */}
          {/*
          | 17/12/2026 (estilo visual común, los tres jueces): una fila por
          | tarjeta. A la vista, «Post del partido» y «▶ Goles» (abre un pop-up
          | y no puede ir dentro del menú); Coding, robos, pérdidas, faltas, el
          | vídeo y el rival, en el «⋯» del kit, en el mismo orden de siempre.
          */}
          {/* 27/12/2026 (jueces, fútbol y marketing): la pantalla es «Vídeos de partidos»: «▶ Partido» primero, con el primer vídeo que haya (Hudl y, sin él, el resumen de la RFEF); el resto sigue en «⋯». */}
          {videoPartido ? (
            <a href={videoPartido.url} target="_blank" rel="noopener noreferrer" className={BOTON_TARJETA} title={videoPartido.titulo}>
              ▶ Partido
            </a>
          ) : null}
          <Link href={urlPostDelPartido(dia, match.opponent)} className={`${BOTON_TARJETA} border-[#C8A96B]/50 text-white`} title={`El post del partido contra ${match.opponent} en Análisis de datos, con el partido ya elegido`}>
            Post del partido
          </Link>
          {/* 18/11/2026: los goles de ESE partido (los dos equipos), en el pop-up de la portada. */}
          {/* 27/12/2026 (jueces, fútbol): en un 0-0 no hay goles que ver; el botón sólo sale con algún gol. */}
          {(match.homeGoals ?? 0) + (match.awayGoals ?? 0) > 0 ? (
            <BotonGolesEnVideo equipo={match.opponent} fecha={dia} className={BOTON_TARJETA} title="Los goles de este partido en vídeo, de los dos equipos">
              ▶ Goles
            </BotonGolesEnVideo>
          ) : null}
          {(() => {
            const del = { fecha: dia, rival: match.opponent };
            const analisis = [
              { href: `/coding?ambito=partido&dia=${encodeURIComponent(dia)}`, texto: "Coding", titulo: "Los cortes de este partido en Coding, con el día ya elegido" },
              { href: enlaceConPartido("/laboratorio/transiciones", del), texto: "Robos", titulo: `Robos del partido contra ${match.opponent}${etiquetado?.robos(del) ? "" : " (de Opta mientras no esté etiquetado)"}` },
              { href: enlaceConPartido("/laboratorio/perdidas", del), texto: "Pérdidas", titulo: `Pérdidas del partido contra ${match.opponent}${etiquetado?.perdidas(del) ? "" : " (de Opta mientras no esté etiquetado)"}` },
              { href: enlaceConPartido("/laboratorio/faltas", del), texto: "Faltas", titulo: `Faltas del partido contra ${match.opponent}${etiquetado?.faltas(del) ? "" : " (de Opta mientras no esté etiquetado)"}` },
            ];
            const rival = [
              /* 05/12/2026 (jueces, marketing): del partido al rival, ya elegido. */
              { href: `/rivals?equipo=${encodeURIComponent(match.opponent)}`, texto: "Ficha del rival", titulo: undefined },
              { href: `/scout-rival-abp?equipo=${encodeURIComponent(match.opponent)}`, texto: "Su ABP", titulo: undefined },
              /* 10/12/2026 (jueces, análisis): y sus goles, con el rival ya elegido. */
              { href: urlGolesDelEquipo(match.opponent), texto: "Sus goles", titulo: undefined },
            ];
            const item = "flex min-h-10 items-center rounded-lg px-2.5 text-sm text-white/85 hover:bg-white/[0.06] hover:text-white";
            const rotulo = "px-2.5 pb-1 pt-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45";
            return (
              <Desplegable
                etiqueta={`Más del partido contra ${match.opponent}: análisis${deVideo ? `, ${deVideo} de vídeo` : ""} y rival`}
                boton={<MoreHorizontal className="h-4 w-4" aria-hidden />}
                ancho={300}
                className="min-h-11 sm:min-h-9"
              >
                {(cierra) => (
                  <>
                    <p className={rotulo}>Análisis del partido</p>
                    {analisis.map((a) => (
                      <Link key={a.texto} href={a.href} title={a.titulo} className={item} onClick={cierra}>
                        {a.texto}
                      </Link>
                    ))}
                    {deVideo > 0 ? (
                      <>
                        <p className={rotulo}>Vídeo ({deVideo})</p>
                        <AccesosVideo
                          dia={dia}
                          jugado={match.esLiga && match.outcome !== null}
                          coding={match.enCoding ? "/coding?ambito=partido" : undefined}
                          completos
                          className="px-1.5 pb-1"
                        />
                      </>
                    ) : null}
                    <p className={rotulo}>{match.opponent}</p>
                    {rival.map((a) => (
                      <Link key={a.texto} href={a.href} className={item} onClick={cierra}>
                        {a.texto}
                      </Link>
                    ))}
                  </>
                )}
              </Desplegable>
            );
          })()}
        </nav>
      ) : (
        <div className="pb-2" />
      )}
      </div>
    </div>
  );
}

function TeamRow({
  name,
  goals,
  isRM,
  isWinner,
  escudo,
}: {
  name: string;
  goals: number | null;
  isRM: boolean;
  isWinner: boolean;
  /** El del rival, cuando se conoce; el nuestro es el del propio menú. */
  escudo?: string;
}) {
  return (
    <span className="flex items-center gap-2.5">
      {/* El escudo hace de marca de quién es quién: antes era un punto dorado
          en nuestra línea, y con dos nombres largos costaba leer el marcador. */}
      <EscudoEquipo
        nombre={name}
        escudo={isRM ? "/logo.png" : escudo}
        lado={22}
        className={isRM ? "border-[#C8A96B]/35" : ""}
      />

      <span
        title={name}
        className={cn(
          "min-w-0 flex-1 truncate text-[15px]",
          isWinner
            ? "font-semibold text-white"
            : isRM
            ? "text-white/80"
            : "text-white/60"
        )}
      >
        {name || "—"}
      </span>

      <span
        className={cn(
          "shrink-0 font-mono text-lg font-bold tabular-nums",
          isWinner ? "text-[#C8A96B]" : "text-white/50"
        )}
      >
        {goals ?? "–"}
      </span>
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Modal                                                               */
/* ------------------------------------------------------------------ */

function MatchModal({
  match,
  position,
  onClose,
  onPrev,
  onNext,
}: {
  match: Match;
  position: { index: number; total: number };
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const token = match.outcome ? OUTCOME[match.outcome] : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Vídeo análisis: ${match.partido}`}
      className="modal-veil fixed inset-0 z-[99999] flex flex-col p-3 backdrop-blur-sm sm:p-6 lg:p-10"
    >
      {/* Clic fuera para cerrar */}
      <button
        type="button"
        tabIndex={-1}
        aria-label="Cerrar"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#11161C] shadow-2xl">
        <div className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-white/10 p-4 sm:p-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#C8A96B]/12 px-3 py-1 text-[11px] font-medium text-[#C8A96B]">
                {match.microciclo}
              </span>

              <span className="flex items-center gap-1.5 text-[11px] text-white/45">
                {match.isHome ? (
                  <House className="h-3.5 w-3.5" />
                ) : (
                  <Plane className="h-3.5 w-3.5" />
                )}
                {match.isHome ? "Casa" : "Fuera"}
              </span>

              {token && (
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-[11px] font-medium",
                    token.chip
                  )}
                >
                  {token.label}
                </span>
              )}
            </div>

            <h2 className="mt-2.5 truncate text-xl font-semibold sm:text-2xl">
              {match.partido}
            </h2>

            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-white/50">
              {/* Sin resultado escrito no se nombra (07/11/2026). */}
              {match.resultado && (
                <>
                  <span className="font-semibold text-[#C8A96B]">
                    {match.resultado}
                  </span>
                  <span aria-hidden>·</span>
                </>
              )}
              <span>{formatDate(match)}</span>
            </p>

            {match.date && (
              <AccesosVideo
                dia={diaClave(match.date)}
                jugado={match.esLiga && match.outcome !== null}
                className="mt-3 max-w-xl"
              />
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="hidden text-xs tabular-nums text-white/40 sm:block">
              {position.index + 1} / {position.total}
            </span>

            <IconButton
              label="Partido anterior"
              onClick={onPrev}
              disabled={position.index === 0}
            >
              <ChevronLeft className="h-4 w-4" />
            </IconButton>

            <IconButton
              label="Partido siguiente"
              onClick={onNext}
              disabled={position.index >= position.total - 1}
            >
              <ChevronRight className="h-4 w-4" />
            </IconButton>

            {match.link && (
              <a
                href={match.link}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir en una pestaña nueva"
                className="flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-xs text-white/70 transition hover:border-[#C8A96B]/50 hover:text-white"
              >
                <ExternalLink className="h-4 w-4" />
                <span className="hidden sm:inline">Abrir</span>
              </a>
            )}

            <IconButton label="Cerrar" onClick={onClose}>
              <X className="h-4 w-4" />
            </IconButton>
          </div>
        </div>

        <div className="min-h-0 flex-1 bg-black/30">
          {match.embed ? (
            <iframe
              key={match.embed}
              src={match.embed}
              title={`Vídeo análisis: ${match.partido}`}
              className="h-full w-full"
              allow="autoplay; fullscreen"
              allowFullScreen
            />
          ) : (
            <div className="flex h-full items-center justify-center p-8 text-center">
              <div>
                <VideoOff className="mx-auto h-8 w-8 text-white/25" />

                <p className="mt-3 font-medium text-white/70">
                  Sin vídeo asociado
                </p>

                <p className="mt-1 text-sm text-white/40">
                  Este partido aún no tiene el enlace del vídeo de análisis en la hoja de la
                  temporada (columna del enlace). Pégalo allí y vuelve a abrirlo.
                </p>
              </div>
            </div>
          )}
        </div>

        <p className="shrink-0 border-t border-white/10 px-4 py-2.5 text-[11px] text-white/30 sm:px-6">
          Usa ← → para cambiar de partido · Esc para cerrar
        </p>
      </div>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-white/70 transition hover:border-[#C8A96B]/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:border-white/10 disabled:hover:text-white/70"
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Estados                                                             */
/* ------------------------------------------------------------------ */

function SkeletonGrid() {
  return (
    <>
      <div className="mb-6 flex items-center gap-2 text-sm text-white/40">
        <LoaderCircle className="h-4 w-4 animate-spin" />
        Cargando partidos…
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-[248px] animate-pulse rounded-2xl border border-white/[0.08] bg-white/[0.03]"
          />
        ))}
      </div>
    </>
  );
}

function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/[0.04] text-white/40">
        {icon}
      </div>

      <h3 className="mt-4 text-lg font-semibold">{title}</h3>

      <p className="mt-2 max-w-sm text-sm text-white/45">{description}</p>

      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

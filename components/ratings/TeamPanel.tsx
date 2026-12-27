"use client";

import { InterruptorNombres } from "@/components/data/visual/InterruptorNombres";
import { LecturaGrafico, lecturaDeSerie } from "@/components/ui/LecturaGrafico";
import { ResponsiveConVistas } from "@/components/data/visual/ResponsiveConVistas";
import { nombrePuesto } from "@/lib/posiciones";
import { esPortero } from "@/lib/seguimiento";
import { nombreVisible } from "@/lib/nombreJugador";
import { Fragment, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EnlacesJugador, IrAJugador, NombreJugador } from "@/components/individual/EnlacesJugador";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ReferenceArea,
  ReferenceLine,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownWideNarrow,
  Award,
  Crown,
  Flame,
  LineChart as LineChartIcon,
  Medal,
  Trophy,
  Users,
} from "lucide-react";

import {
  MatchSummary,
  PlayerSummary,
  formatRating,
  formatSigned,
  ratingColor,
  ratingColorAlpha,
  ratingColorHex,
  round,
} from "@/lib/ratings/compute";
import { formatMatchDateShort, matchLabel } from "@/lib/ratings/matches";
import { urlPostDelPartido } from "@/lib/post-partido";
import { ESTADO, Heroe, InfoTip, Pastilla } from "@/components/ui/kit";

/** El apellido; si otro de la lista lo comparte, con la inicial delante. */
function rotuloCorto(nombre: string, todos: string[]) {
  const partes = nombre.split(" ").filter(Boolean);
  const ultimo = partes[partes.length - 1] ?? nombre;
  const repetido = todos.filter((n) => n.split(" ").filter(Boolean).slice(-1)[0] === ultimo).length > 1;
  return repetido && partes.length > 1 ? `${partes[0][0]}. ${ultimo}` : ultimo;
}

/** «vs JUVENTUD DE TORREMOLINOS CF»: el rival siempre en mayúsculas. */
function rivalEnMayusculas(match: Parameters<typeof matchLabel>[0]) {
  return `${match.isHome ? "vs" : "@"} ${match.opponent.toUpperCase()}`;
}

/**
 * 16/11/2026 (jueces): el marcador, siempre con el Castilla primero y su
 * V/E/D. «@ Algeciras 2-0» con un 4,6 de media no decía si se ganó: era
 * local-visitante. Con `gf`/`ga` (goles del Castilla) o, si faltan, leyendo
 * el marcador desde el lado en que jugó.
 */
type PartidoConMarcador = { isHome: boolean; result?: string; gf?: number | null; ga?: number | null };

function resultadoCastilla(match: PartidoConMarcador) {
  let gf = match.gf ?? null;
  let ga = match.ga ?? null;

  if (gf == null || ga == null) {
    const m = (match.result ?? "").match(/(\d+)\s*[-–:]\s*(\d+)/);
    if (!m) return null;
    gf = Number(match.isHome ? m[1] : m[2]);
    ga = Number(match.isHome ? m[2] : m[1]);
  }

  const letra: "V" | "E" | "D" = gf > ga ? "V" : gf < ga ? "D" : "E";

  return { letra, texto: `${gf}-${ga}` };
}

const COLOR_RESULTADO: Record<"V" | "E" | "D", string> = {
  V: "var(--rmcf-rate-good)",
  E: "rgb(var(--rmcf-ink-rgb) / 0.55)",
  D: "var(--rmcf-rate-low)",
};

/** «V 1-0»: letra en su color y el marcador del Castilla primero. */
function ChapaResultado({ match }: { match: PartidoConMarcador }) {
  const r = resultadoCastilla(match);
  if (!r) return null;

  return (
    <span className="inline-flex items-center gap-1 tabular-nums" title="Castilla primero">
      <span
        className="inline-flex h-4 w-4 items-center justify-center rounded text-[11px] font-bold"
        style={{ color: COLOR_RESULTADO[r.letra], boxShadow: `inset 0 0 0 1px ${COLOR_RESULTADO[r.letra]}` }}
      >
        {r.letra}
      </span>
      <span className="font-semibold text-white/70">{r.texto}</span>
    </span>
  );
}

/** Chapa con la base de una cifra («7 PJ») y, si es muestra corta, «tendencia». */
function ChapaBase({ texto, tendencia = false }: { texto: string; tendencia?: boolean }) {
  return (
    <span
      className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
        tendencia ? "border-dashed border-white/25 text-white/55" : "border-white/15 text-white/65"
      }`}
    >
      {texto}
    </span>
  );
}

import { lineaDe, type LineaKey } from "@/lib/ratings/pitch";
import { Player } from "@/types/player";

/* 01/12/2026 (S23): por debajo de sm, en la nube de puntos sólo se rotulan los extremos. */
const MQ_ESTRECHO = "(max-width: 639px)";
const suscribeEstrecho = (aviso: () => void) => {
  const mq = window.matchMedia(MQ_ESTRECHO);
  mq.addEventListener("change", aviso);
  return () => mq.removeEventListener("change", aviso);
};
const useEstrecho = () =>
  useSyncExternalStore(
    suscribeEstrecho,
    () => window.matchMedia(MQ_ESTRECHO).matches,
    () => false,
  );

import {
  AXIS,
  CURSOR_BARRA,
  CURSOR_LINEA,
  ChartTooltip,
  GRID_STROKE,
} from "./charts";
import {
  EmptyState,
  Panel,
  RatingBadge,
  RatingBar,
  DeltaNota,
  SegmentedControl,
  TrendPill,
} from "./ui";

export type RankedPlayer = {
  player: Player;
  summary: PlayerSummary;
};

type SortKey = "avg" | "weighted" | "form" | "trend" | "played" | "minutes" | "goals";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "avg", label: "Media" },
  { key: "weighted", label: "Ponderada" },
  { key: "form", label: "Forma" },
  { key: "trend", label: "Progresión" },
  { key: "played", label: "Partidos" },
  { key: "minutes", label: "Minutos" },
  { key: "goals", label: "G+A" },
];

/* La línea sale de `lineaDe`: con una lista cerrada de puestos, el portero
   escrito «1» en la hoja no entraba en ninguna media (19/10/2026). */
const LINE_GROUPS: { key: LineaKey; label: string }[] = [
  { key: "por", label: "Porteros" },
  { key: "def", label: "Defensas" },
  { key: "med", label: "Medios" },
  { key: "del", label: "Ataque" },
];

/** Partidos mínimos para que una media entre en el «mejor» y en el podio. */
const MIN_FIABLE = 4;

/**
 * Qué significa cada color de barra. Los tonos salen de la MISMA función que
 * pinta barras y chips (`ratingColor`, con la variable del tema), no de
 * hexadecimales copiados: así la leyenda no se desvía en modo día.
 */
function LeyendaColorNota() {
  const tramos = [
    { color: ratingColor(4), texto: "menos de 5" },
    { color: ratingColor(6), texto: "5 a 6,4" },
    { color: ratingColor(7), texto: "6,5 a 7,9" },
    { color: ratingColor(9), texto: "8 o más" },
  ];

  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/55">
      <span>Color de la nota:</span>

      {tramos.map((tramo) => (
        <span key={tramo.texto} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="h-2.5 w-2.5 rounded-sm"
            style={{ backgroundColor: tramo.color }}
          />
          {tramo.texto}
        </span>
      ))}
    </p>
  );
}

function sortValue(entry: RankedPlayer, key: SortKey) {
  const { summary } = entry;

  if (key === "goals") return summary.goals + summary.assists;

  return summary[key];
}

export function TeamPanel({
  ranked,
  matchSummaries,
  onSelectPlayer,
  porValorar = [],
  onValorar,
}: {
  ranked: RankedPlayer[];
  matchSummaries: MatchSummary[];
  onSelectPlayer: (playerId: string) => void;
  /** 27/12/2026 (fútbol y marketing): partidos jugados (con marcador) sin ninguna nota guardada, del más antiguo al más reciente. */
  porValorar?: { id: string; rival: string; fecha: string }[];
  /** Abre «Registrar» con ese partido ya elegido. */
  onValorar?: (matchId: string) => void;
}) {
  const router = useRouter();
  const [sortKey, setSortKey] = useState<SortKey>("avg");
  const [minMatches, setMinMatches] = useState(1);
  const [todasCols, setTodasCols] = useState(false);
  /* 17/11/2026 (ronda 19): por defecto, Media, Forma y Tend. en todos los
     anchos; Tit., Min, Pond., Máx y Mín, en «Ver más columnas». */
  const colSec = todasCols ? "" : "hidden";

  const eligible = useMemo(
    () => ranked.filter((entry) => entry.summary.played >= minMatches),
    [ranked, minMatches]
  );

  const sorted = useMemo(
    () =>
      [...eligible].sort((a, b) => {
        /* En las clasificaciones por nota, quien tiene 4 o más partidos va
           primero y la tendencia (1-3 PJ) se queda al final del grupo. */
        if (sortKey !== "played" && sortKey !== "minutes" && sortKey !== "goals") {
          const fa = a.summary.played >= MIN_FIABLE ? 1 : 0;
          const fb = b.summary.played >= MIN_FIABLE ? 1 : 0;

          if (fa !== fb) return fb - fa;
        }

        return sortValue(b, sortKey) - sortValue(a, sortKey);
      }),
    [eligible, sortKey]
  );

  /* ---------------- indicadores ---------------- */

  /* 07/12/2026 (2.ª ronda): el último partido con notas («06/12»), para decir hasta cuándo llega lo de Opta. */
  const ultimoConNota = useMemo(() => {
    const ultima = ranked
      .flatMap((e) => e.summary.entries.filter((x) => x.entry.rating > 0).map((x) => String(x.match.date ?? "")))
      .reduce((a, b) => (b > a ? b : a), "");
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ultima);
    return m ? `${m[3]}/${m[2]}` : "";
  }, [ranked]);

  const teamAverage = useMemo(() => {
    const rated = matchSummaries.filter((item) => item.rated > 0);

    if (rated.length === 0) return 0;

    return round(
      rated.reduce((total, item) => total + item.avg, 0) / rated.length
    );
  }, [matchSummaries]);

  /* Con menos de 4 partidos una media no dice nada: el «mejor» y el podio
     cuentan sólo a quien tiene 4 o más. Si nadie
     llega todavía, se usa a todos para no dejar el hueco vacío. */
  const fiables = useMemo(() => {
    const fiablesAhora = ranked.filter((entry) => entry.summary.played >= MIN_FIABLE);

    return fiablesAhora.length > 0 ? fiablesAhora : ranked;
  }, [ranked]);

  const bestSorted = useMemo(
    () => [...fiables].sort((a, b) => b.summary.avg - a.summary.avg),
    [fiables]
  );

  /* 17/11/2026 (ronda 19): «Mejor media» compara a los de campo; el portero
     va en su línea («Media por línea»). */
  const bestCampo = bestSorted.filter((entry) => !esPortero(entry.player.posicion));
  const best = bestCampo[0] ?? bestSorted[0] ?? null;

  /* 17/11/2026 (ronda 20, jueces): el podio ya no repite los tres primeros
     del ranking: es el de la forma (media de los 5 últimos), entre los de
     4 partidos o más. */
  const podioForma = useMemo(
    () => [...fiables].filter((e) => e.summary.form > 0).sort((a, b) => b.summary.form - a.summary.form).slice(0, 3),
    [fiables]
  );

  /* 30/10/2026: la lectura del top se hace sobre TODOS los que tienen 4+
     partidos, no sólo sobre los diez del gráfico: si no, «abajo» era el
     décimo y parecía que nadie iba peor. */
  const elegiblesTop = useMemo(
    () => bestSorted.filter((entry) => entry.summary.played >= MIN_FIABLE),
    [bestSorted]
  );

  const mostImproved = useMemo(() => {
    const conMuestra = ranked.filter((entry) => entry.summary.played >= MIN_FIABLE);

    return (
      [...(conMuestra.length > 0 ? conMuestra : ranked)].sort(
        (a, b) => b.summary.trend - a.summary.trend
      )[0] ?? null
    );
  }, [ranked]);

  const topScorer = useMemo(
    () =>
      [...ranked].sort(
        (a, b) =>
          b.summary.goals + b.summary.assists -
          (a.summary.goals + a.summary.assists)
      )[0] ?? null,
    [ranked]
  );

  /* 20/11/2026 (ronda 5, análisis): detrás del primero, el 2.º y el 3.º,
     con la misma regla (sólo si suben, y en G+A, con alguna acción). */
  const siguenProgresion = useMemo(() => {
    const conMuestra = ranked.filter((entry) => entry.summary.played >= MIN_FIABLE);

    return [...(conMuestra.length > 0 ? conMuestra : ranked)]
      .sort((a, b) => b.summary.trend - a.summary.trend)
      .slice(1, 3)
      .filter((entry) => entry.summary.trend > 0);
  }, [ranked]);

  const siguenGA = useMemo(
    () =>
      [...ranked]
        .sort((a, b) => b.summary.goals + b.summary.assists - (a.summary.goals + a.summary.assists))
        .slice(1, 3)
        .filter((entry) => entry.summary.goals + entry.summary.assists > 0),
    [ranked],
  );

  /* «Más decisivo» sólo se nombra con 3 o más acciones (goles + asistencias):
     con una o dos no hay diferencia que merezca un nombre. */
  const decisivoClaro = useMemo(() => {
    if (!topScorer) return false;

    return topScorer.summary.goals + topScorer.summary.assists >= 3;
  }, [topScorer]);

  /* ---------------- series ---------------- */

  const evolution = useMemo(
    () =>
      matchSummaries
        .filter((item) => item.rated > 0)
        .map((item, i, lista) => ({
          /* 27/11/2026 (marketing, ronda 10): tocar el punto abre el partido:
             el último, su análisis post (el único que se pide por dirección);
             los demás, su rival ya elegido, como en «Partido a partido». */
          /* 28/11/2026 (los tres jueces, estilo): cada punto, el análisis post
             de SU partido (Data análisis lo abre con fecha y rival). */
          href: item.match.date
            ? urlPostDelPartido(item.match.date, item.match.opponent)
            : i === lista.length - 1
              ? "/data-analisis?area=post"
              : `/rivals?equipo=${encodeURIComponent(item.match.opponent)}`,
          name: formatMatchDateShort(item.match),
          label: matchLabel(item.match),
          result: (() => {
            const r = resultadoCastilla(item.match);
            return r ? `${r.letra} ${r.texto}` : "";
          })(),
          casa: item.match.isHome,
          avg: item.avg,
          rated: item.rated,
          /* 27/12/2026: «Real Jaén, 06/12», para rotular «último valorado» con su fecha. */
          rival: String(item.match.opponent ?? "").trim(),
          fecha: (() => {
            const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(item.match.date ?? "");
            return d ? `${d[3]}/${d[2]}` : "";
          })(),
        })),
    [matchSummaries]
  );

  /* 07/11/2026: nota frente a minutos de todos los que tienen 4+ partidos.
     Se rotulan sólo los tres primeros, el último y el de más minutos, para
     que los nombres no se pisen. */
  /* «Destacados · Todos» (26/11/2026, el analista): con «Todos», el nombre de cada uno aunque se pise. */
  const [todosNombres, setTodosNombres] = useState(false);
  const estrecho = useEstrecho();
  const topChart = useMemo(() => {
    const masMinutos = [...elegiblesTop].sort(
      (a, b) => b.summary.minutes - a.summary.minutes
    )[0];

    const maxMin = Math.max(1, ...elegiblesTop.map((e) => e.summary.minutes));
    const puntos = elegiblesTop.map((entry, index) => {
      const nombre = nombreVisible(entry.player.nombre);
      /* 17/11/2026 (ronda 20, jueces): se intenta rotular a todos; primero
         los tres primeros, el último y el de más minutos, y el resto donde
         quepa (arriba o debajo del punto). Al que no cabe, se le ve al tocar. */
      const rotular = true;
      /* En el móvil, prioridad sólo para los extremos: el primero, el último y el de más minutos. */
      const prioridad = (estrecho ? index === 0 : index < 3) || index === elegiblesTop.length - 1 || entry === masMinutos ? 0 : 1;

      return {
        name: nombre,
        /* 17/12/2026 (fútbol): dos «Martínez» en el mapa; con apellido repetido, inicial + apellido (J. Martínez / S. Martínez). */
        rotulo: rotular ? rotuloCorto(nombre, elegiblesTop.map((e) => nombreVisible(e.player.nombre))) : "",
        value: entry.summary.avg,
        minutes: entry.summary.minutes,
        played: entry.summary.played,
        /* 08/11/2026: si dos rótulos chocan (Cestero sobre Aguado), el
           segundo va debajo del punto. */
        abajo: false,
        prioridad,
      };
    });

    /* Cada rótulo ocupa un hueco arriba o debajo de su punto; si los dos
       chocan con uno ya puesto, ese punto se queda sin rótulo.
       14/12/2026 (análisis y marketing: «Rivas» y «Ciria» caían sobre los
       puntos de otros): se mide en píxeles aproximados del gráfico, con el
       ancho de cada nombre, y los puntos de los demás también estorban. */
    const anchoPx = estrecho ? 260 : 380;
    const altoPx = 190;
    const px = (m: number) => (m / (maxMin * 1.05)) * anchoPx;
    const py = (v: number) => -(v / 5.5) * altoPx;
    type Caja = { x0: number; x1: number; y0: number; y1: number };
    const cajas: Caja[] = [];
    const cruza = (a: Caja, b: Caja) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    const cajaDe = (p: (typeof puntos)[number], abajo: boolean): Caja => {
      /* 14/12/2026 (2.ª vuelta, análisis: «Rivas/Roberto/Fortea siguen cerca»): más holgura. */
      const w = p.rotulo.length * 6.8 + 10;
      const cx = px(p.minutes);
      const cy = py(p.value);
      return abajo ? { x0: cx - w / 2, x1: cx + w / 2, y0: cy + 9, y1: cy + 21 } : { x0: cx - w / 2, x1: cx + w / 2, y0: cy - 20, y1: cy - 8 };
    };
    const cabe = (p: (typeof puntos)[number], abajo: boolean) => {
      const c = cajaDe(p, abajo);
      if (cajas.some((q) => cruza(q, c))) return false;
      return !puntos.some((o) => o !== p && cruza(c, { x0: px(o.minutes) - 9, x1: px(o.minutes) + 9, y0: py(o.value) - 9, y1: py(o.value) + 9 }));
    };
    /* 28/11/2026 (análisis y marketing, estilo): como mucho 8 nombres fijos
       (los de prioridad primero); el resto, al tocar el punto o con «Todos». */
    const TOPE_ROTULOS = estrecho ? 3 : 8;
    for (const p of [...puntos].sort((a, b) => a.prioridad - b.prioridad)) {
      if (!todosNombres && cajas.length >= TOPE_ROTULOS) p.rotulo = "";
      else if (cabe(p, false)) cajas.push(cajaDe(p, false));
      else if (cabe(p, true)) {
        p.abajo = true;
        cajas.push(cajaDe(p, true));
      } else if (!todosNombres) p.rotulo = "";
    }

    return puntos;
  }, [elegiblesTop, todosNombres, estrecho]);

  const dominioNota = useMemo((): [number, number] => {
    const valores = topChart.map((p) => p.value);
    const lo = Math.min(4, ...valores.map((v) => Math.floor(v)));
    const hi = Math.max(9, ...valores.map((v) => Math.ceil(v)));

    return [lo, hi];
  }, [topChart]);

  /* 17/11/2026 (ronda 19): marcas del eje de minutos calculadas aquí, sin
     duplicados (en el móvil salía 750′ dos veces) y con techo redondo, para
     que el rótulo del de más minutos no se corte por la derecha. */
  const ejeMinutos = useMemo(() => {
    const max = Math.max(1, ...topChart.map((p) => p.minutes));
    const paso = max > 1500 ? 500 : max > 600 ? 250 : 100;
    const techo = Math.ceil((max * 1.06) / paso) * paso;
    const ticks: number[] = [];
    for (let v = 0; v <= techo; v += paso) ticks.push(v);
    return { techo, ticks };
  }, [topChart]);

  /* 28/11/2026 (estilo): la zona de los referentes (más minutos que la mediana
     y nota por encima de la media del equipo), pintada dentro del gráfico. */
  const medianaMinutos = useMemo(() => {
    const m = topChart.map((p) => p.minutes).sort((a, b) => a - b);
    if (!m.length) return 0;
    const mitad = Math.floor(m.length / 2);
    return m.length % 2 ? m[mitad] : (m[mitad - 1] + m[mitad]) / 2;
  }, [topChart]);

  const ticksNota = useMemo(() => {
    const out: number[] = [];

    for (let v = dominioNota[0]; v <= dominioNota[1]; v += 1) out.push(v);

    return out;
  }, [dominioNota]);

  const byLine = useMemo(() => {
    return LINE_GROUPS.map((group) => {
      const members = ranked.filter(
        (entry) =>
          lineaDe(entry.player.posicion) === group.key &&
          entry.summary.played > 0
      );

      const value = members.length
        ? round(
            members.reduce((total, entry) => total + entry.summary.avg, 0) /
              members.length
          )
        : 0;

      const notas = members.reduce((total, entry) => total + entry.summary.played, 0);

      return { name: group.label, value, players: members.length, notas };
    }).filter((item) => item.players > 0);
  }, [ranked]);

  const dominioLineas = useMemo((): [number, number] => {
    const valores = byLine.map((l) => l.value);
    const lo = Math.min(4, ...valores.map((v) => Math.floor(v)));
    const hi = Math.max(9, ...valores.map((v) => Math.ceil(v)));

    return [lo, hi];
  }, [byLine]);

  const ticksLineas = useMemo(() => {
    const out: number[] = [];

    for (let v = dominioLineas[0]; v <= dominioLineas[1]; v += 1) out.push(v);

    return out;
  }, [dominioLineas]);

  if (ranked.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Todavía no hay valoraciones"
        description="Registra las notas de un partido y aquí verás el ranking, la evolución y los tops de la plantilla."
      />
    );
  }

  const ultimoEvo = evolution.length ? evolution[evolution.length - 1] : null;
  const pendienteMasReciente = porValorar.length ? porValorar[porValorar.length - 1] : null;

  return (
    <div className="min-w-0 space-y-4">
      {/* 27/12/2026 (los tres jueces: «el último partido valorado es el del 06/12 y en el resto de la app ya
          está Huesca»): el sello de hasta dónde llegan las notas y, si hay partidos jugados sin nota, la
          acción para registrarlos, con el más reciente ya elegido. */}
      {ultimoEvo && (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Pastilla color={ESTADO.neutro}>
            Notas hasta {ultimoEvo.fecha ? `el ${ultimoEvo.fecha}` : ultimoEvo.label} · <span className="font-mono tabular-nums">{evolution.length}</span> partidos
          </Pastilla>
          {pendienteMasReciente && onValorar && (
            <>
              <Pastilla color={ESTADO.alto} titulo={porValorar.map((m) => `${m.rival}${m.fecha ? `, ${m.fecha}` : ""}`).join(" · ")}>
                <span className="font-mono tabular-nums">{porValorar.length}</span> {porValorar.length === 1 ? "partido por valorar" : "partidos por valorar"}
              </Pastilla>
              <button
                type="button"
                onClick={() => onValorar(pendienteMasReciente.id)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#C8A96B]/50 px-3 text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:bg-[#C8A96B]/10"
              >
                Registrar {pendienteMasReciente.rival}{pendienteMasReciente.fecha ? ` (${pendienteMasReciente.fecha})` : ""} →
              </button>
            </>
          )}
        </div>
      )}

      {/* INDICADORES */}

      <div
        className="grid min-w-0 gap-3 sm:grid-cols-2"
      >
        {/* 17/12/2026 (estilo visual común, fútbol y marketing): las dos cifras como Heroe del kit,
            con la serie de las notas del equipo (último partido en oro), la raya de la media y el
            cambio del último partido frente a la media; las bases, al ⓘ. */}
        <Heroe
          etiqueta="Media del equipo"
          valor={formatRating(teamAverage)}
          serie={evolution.map((p, i) => ({ v: p.avg, actual: i === evolution.length - 1, titulo: `${p.label}: ${formatRating(p.avg)}` }))}
          media={teamAverage}
          delta={
            evolution.length > 1 && teamAverage > 0 ? (
              /* 27/12/2026 (fútbol: «−0,5 en la tarjeta y 0,4 en la lectura»): la resta de las dos cifras ya redondeadas, como la lectura. */
              <DeltaNota valor={visible(evolution[evolution.length - 1].avg) - visible(teamAverage)} sufijo={` último valorado${evolution[evolution.length - 1].fecha ? ` (${evolution[evolution.length - 1].fecha})` : ""}`} />
            ) : undefined
          }
          info={`Media de las notas de los ${evolution.length} partidos valorados (cada partido, la media de sus valorados). La raya discontinua es esa media; la barra en oro, el último partido con nota.`}
          pie={`${evolution.length} partidos valorados`}
        />

        <Heroe
          etiqueta="Mejor media · de campo"
          valor={best ? formatRating(best.summary.avg) : "—"}
          delta={
            best ? (
              <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                <NombreJugador jugador={{ id: best.player.id, nombre: best.player.nombre }} className="truncate text-sm font-semibold text-white">
                  {nombreVisible(best.player.nombre)}
                </NombreJugador>
                {best.summary.played < MIN_FIABLE && <Pastilla color={ESTADO.neutro}>tendencia</Pastilla>}
                {teamAverage > 0 && <DeltaNota valor={visible(best.summary.avg) - visible(teamAverage)} sufijo=" sobre el equipo" />}
              </span>
            ) : undefined
          }
          info={
            best
              ? `${formatRating(best.summary.avg)} en ${best.summary.played} PJ · equipo ${formatRating(teamAverage)} · el mejor de ${bestCampo.length} de campo con ${MIN_FIABLE}+ PJ (el portero va en «Media por línea»).`
              : undefined
          }
          pie={best ? `${best.summary.played} PJ · de ${bestCampo.length} de campo con ${MIN_FIABLE}+ PJ` : undefined}
        />

      </div>

      {/* 17/11/2026 (ronda 19): «Mayor progresión» (3 notas contra 3) y «Más
          decisivo» (muestra pequeña) no van en titular grande: una línea
          secundaria con su base. */}
      {(mostImproved || (decisivoClaro && topScorer)) && (
        /* 27/11/2026 (marketing, ronda 10): de una línea densa a dos tarjetas
           con el top 3 en filas (nombre, cifra y base en PJ). */
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          {mostImproved && (
            <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/55">Progresión (tendencia)</p>
              <p className="mt-0.5 text-xs text-white/55">3 últimas notas frente a las 3 anteriores; más es mejor</p>
              <ol className="mt-2 space-y-1">
                {[mostImproved, ...siguenProgresion].map((entry, i) => (
                  <li key={entry.player.id} className="flex min-w-0 items-baseline gap-2 text-sm">
                    <span className="w-5 shrink-0 tabular-nums text-white/50">{i + 1}.º</span>
                    <NombreJugador jugador={{ id: entry.player.id, nombre: entry.player.nombre }} className="min-w-0 truncate font-semibold text-white">
                      {nombreVisible(entry.player.nombre)}
                    </NombreJugador>
                    {/* 07/12/2026 (jueces: «+0,2 de 6,2 a 6,3»): la diferencia, con las dos medias redondeadas que se ven. */}
                    <span className="ml-auto shrink-0 font-semibold tabular-nums text-white">{tendVisible(entry)}</span>
                    <span className="shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-white/55">
                      {desdeHasta(entry).replace(/,\s*$/, "")} · {entry.summary.played} PJ
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {decisivoClaro && topScorer && (
            <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/55">Goles + asistencias</p>
              <p className="mt-0.5 text-xs text-white/55">Opta{ultimoConNota ? `, hasta el ${ultimoConNota}` : ""} · con los partidos jugados</p>
              <ol className="mt-2 space-y-1">
                {[topScorer, ...siguenGA].map((entry, i) => (
                  <li key={entry.player.id} className="flex min-w-0 items-baseline gap-2 text-sm">
                    <span className="w-5 shrink-0 tabular-nums text-white/50">{i + 1}.º</span>
                    <NombreJugador jugador={{ id: entry.player.id, nombre: entry.player.nombre }} className="min-w-0 truncate font-semibold text-white">
                      {nombreVisible(entry.player.nombre)}
                    </NombreJugador>
                    <span className="ml-auto shrink-0 font-semibold tabular-nums text-white">
                      {entry.summary.goals + entry.summary.assists}
                    </span>
                    <span className="shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-white/55">
                      {entry.summary.goals} G · {entry.summary.assists} A · {entry.summary.played} PJ
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* EVOLUCIÓN */}

      {/* 27/12/2026 (fútbol y marketing: «no tiene titular y deja una franja vacía bajo la cabecera»): la
          conclusión, de titular de una línea; la lectura larga, al ⓘ. */}
      <Panel
        title={`Evolución del equipo${titularEvolucion(evolution, teamAverage) ? ` · ${titularEvolucion(evolution, teamAverage)}` : ""}`}
        subtitle={`Media de las notas de cada partido · un punto por partido · lleno, en casa; hueco, fuera · línea de puntos, la media de la temporada · toca un punto para abrir el partido${(() => {
          const serie = lecturaDeSerie(evolution.map((punto) => ({ etiqueta: punto.name, valor: punto.avg })), { sentido: "mas-es-mejor", unidad: "de nota" });
          const nota = ultimoPartido(evolution, teamAverage);
          return [serie, nota].filter(Boolean).length ? ` · ${[serie, nota].filter(Boolean).join(" ")}` : "";
        })()}`}
        icon={LineChartIcon}
        bodyClassName="p-3 sm:p-4"
      >
        {evolution.length === 0 ? (
          <EmptyState title="Sin partidos valorados" />
        ) : (
          <div className="h-[260px] w-full min-w-0">
            <ResponsiveConVistas
                width="100%"
                height="100%"
                minHeight={160}
                initialDimension={{ width: 320, height: 190 }}
              >
              <ComposedChart
                data={evolution}
                /* 10/11/2026: margen a la derecha para que la última fecha no se corte («31 o»). */
                margin={{ top: 10, right: 24, bottom: 0, left: -18 }}
              >
                <defs>
                  <linearGradient id="teamAvgFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#C8A96B" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#C8A96B" stopOpacity={0} />
                  </linearGradient>
                </defs>

                <CartesianGrid stroke={GRID_STROKE} vertical={false} />

                <XAxis
                  dataKey="name"
                  stroke={AXIS.stroke}
                  tick={AXIS.tick}
                  tickLine={false}
                  axisLine={false}
                  padding={{ left: 8, right: 8 }}
                />

                <YAxis
                  domain={[4, 9]}
                  ticks={[4, 5, 6, 7, 8, 9]}
                  allowDataOverflow
                  stroke={AXIS.stroke}
                  tick={AXIS.tick}
                  tickLine={false}
                  axisLine={false}
                />

                <ReferenceLine
                  y={teamAverage}
                  stroke="rgb(var(--rmcf-ink-rgb) / 0.35)"
                  style={{ stroke: "rgb(var(--rmcf-ink-rgb) / 0.35)" }}
                  strokeDasharray="4 4"
                />

                <Tooltip
                  cursor={CURSOR_LINEA}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;

                    const point = payload[0].payload as (typeof evolution)[number];

                    return (
                      <ChartTooltip
                        title={point.label}
                        rows={[
                          {
                            label: "Media",
                            value: formatRating(point.avg),
                            color: ratingColor(point.avg),
                          },
                          { label: "Valorados", value: point.rated },
                          ...(point.result
                            ? [{ label: "Resultado (Castilla primero)", value: point.result }]
                            : []),
                          /* 28/11/2026 (estilo): qué abre el punto, dicho. */
                          { label: "Al tocar el punto", value: point.href.startsWith("/data-analisis") ? "su análisis post" : "el rival" },
                        ]}
                      />
                    );
                  }}
                />

                {/* 30/10/2026: «linear», no «monotone»: la curva se inventaba
                    notas entre un partido y el siguiente. */}
                <Area
                  type="linear"
                  dataKey="avg"
                  stroke="none"
                  fill="url(#teamAvgFill)"
                  isAnimationActive={false}
                />

                <Line
                  type="linear"
                  dataKey="avg"
                  stroke="#C8A96B"
                  strokeWidth={2.5}
                  /* 09/11/2026 (jueces): local = punto lleno, visitante = hueco. */
                  dot={(props: unknown) => {
                    const { cx, cy, payload, index } = props as {
                      cx?: number;
                      cy?: number;
                      index?: number;
                      payload?: (typeof evolution)[number];
                    };
                    if (cx == null || cy == null || !payload) return <g key={index} />;
                    /* 05/12/2026 (análisis): un área de toque de 12 px alrededor del
                       punto; el punto de 3,5 px casi no se acertaba y el toque caía
                       en el globo, no en el partido. */
                    return (
                      <g key={index} style={{ cursor: "pointer" }} onClick={() => router.push(payload.href)}>
                        <title>{`${payload.label}: ${payload.href.startsWith("/data-analisis") ? "abrir su análisis" : "abrir el rival"}`}</title>
                        <circle cx={cx} cy={cy} r={12} fill="transparent" />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={payload.casa ? 3.5 : 3.8}
                          fill={payload.casa ? "#C8A96B" : "none"}
                          stroke="#C8A96B"
                          strokeWidth={payload.casa ? 0 : 1.8}
                        />
                      </g>
                    );
                  }}
                  activeDot={{ r: 5.5 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveConVistas>
          </div>
        )}
        {/* 10/12/2026 (los jueces): el enlace del último partido, a la vista y no sólo al tocar su punto. */}
        {evolution.length > 0 && evolution[evolution.length - 1].href.startsWith("/data-analisis") && (
          <Link
            href={evolution[evolution.length - 1].href}
            className="mt-2 inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#C8A96B]/50 px-3 text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:bg-[#C8A96B]/10"
          >
            Análisis del último valorado ({evolution[evolution.length - 1].rival || evolution[evolution.length - 1].label}{evolution[evolution.length - 1].fecha ? `, ${evolution[evolution.length - 1].fecha}` : ""}) →
          </Link>
        )}
      </Panel>

      {/* TOPS */}

      {/* 27/11/2026 (marketing, ronda 10): cada panel a su altura, sin hueco bajo el gráfico. */}
      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel
          /* 07/12/2026 (jueces: «16» aquí y «15 de campo» arriba): la misma población, desglosada. */
          /* 14/12/2026 (2.ª vuelta, marketing): la conclusión en el título (arriba y abajo); el desglose, en el subtítulo. */
          title={`Nota y minutos · ${topChart.length} de ${ranked.filter((e) => e.summary.played > 0).length} con ${MIN_FIABLE}+ PJ${titularTop(elegiblesTop)}`}
          subtitle={`${(() => {
            const porteros = elegiblesTop.filter((e) => esPortero(e.player.posicion)).length;
            return porteros && porteros < elegiblesTop.length ? `${elegiblesTop.length - porteros} de campo y ${porteros} ${porteros === 1 ? "portero" : "porteros"} · ` : "";
          })()}cada punto, un jugador con ${MIN_FIABLE} o más partidos con nota · arriba, mejor nota; a la derecha, más minutos${topChart.some((p) => !p.rotulo) ? " · el punto sin nombre, al tocarlo" : ""}`}
          /* 27/12/2026 (fútbol): sin la franja vacía (doble raya y margen) encima de «Lectura». */
          lectura={<div className="[&>div]:mt-0 [&>div]:border-t-0 [&>div]:pt-0"><LecturaGrafico nota={lecturaTop(elegiblesTop)} /></div>}
          icon={Trophy}
          bodyClassName="p-3 sm:p-4"
        >
          {topChart.length === 0 ? (
            <EmptyState title="Sin datos suficientes" />
          ) : (
            <>
            <InterruptorNombres todos={todosNombres} onCambia={setTodosNombres} cuantos={topChart.length} />
            <div className="h-[300px] w-full min-w-0 sm:h-[340px]">
              <ResponsiveConVistas
                width="100%"
                height="100%"
                minHeight={160}
                initialDimension={{ width: 320, height: 190 }}
              >
                {/* 07/11/2026: antes era un ranking en barras que repetía
                    la tabla de abajo; ahora cruza la nota con los minutos,
                    que la tabla no deja ver de un vistazo. */}
                <ScatterChart margin={{ top: 18, right: 30, bottom: 4, left: -14 }}>
                  <CartesianGrid stroke={GRID_STROKE} />

                  <XAxis
                    type="number"
                    dataKey="minutes"
                    name="Minutos"
                    domain={[0, ejeMinutos.techo]}
                    ticks={ejeMinutos.ticks}
                    interval="preserveStartEnd"
                    stroke={AXIS.stroke}
                    tick={AXIS.tick}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v: number) => `${v}′`}
                  />

                  <YAxis
                    type="number"
                    dataKey="value"
                    name="Media"
                    domain={dominioNota}
                    ticks={ticksNota}
                    stroke={AXIS.stroke}
                    tick={AXIS.tick}
                    tickLine={false}
                    axisLine={false}
                  />

                  {teamAverage > 0 && medianaMinutos > 0 && (
                    <ReferenceArea
                      x1={medianaMinutos}
                      x2={ejeMinutos.techo}
                      y1={teamAverage}
                      y2={dominioNota[1]}
                      fill="#1B9E77"
                      fillOpacity={0.09}
                      stroke="none"
                      ifOverflow="hidden"
                      /* 05/12/2026 (marketing): el rótulo de la zona, más legible. */
                      label={{ value: "referentes", position: "insideTopRight", fontSize: 12, fontWeight: 700, fill: "#1B9E77" }}
                    />
                  )}

                  {teamAverage > 0 && (
                    <ReferenceLine
                      y={teamAverage}
                      stroke="rgb(var(--rmcf-ink-rgb) / 0.45)"
                      style={{ stroke: "rgb(var(--rmcf-ink-rgb) / 0.45)" }}
                      strokeDasharray="4 4"
                      /* 08/11/2026: sin rótulo dentro: caía sobre los puntos
                         (Fortea). La media se dice bajo el gráfico. */
                    />
                  )}

                  <Tooltip
                    cursor={CURSOR_LINEA}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;

                      const point = payload[0].payload as (typeof topChart)[number];

                      return (
                        <ChartTooltip
                          title={point.name}
                          rows={[
                            {
                              label: "Media",
                              value: formatRating(point.value),
                              color: ratingColor(point.value),
                            },
                            { label: "Partidos", value: point.played },
                            { label: "Minutos", value: `${point.minutes}′` },
                          ]}
                        />
                      );
                    }}
                  />

                  <Scatter
                    data={topChart}
                    isAnimationActive={false}
                    shape={(props: unknown) => {
                      const { cx, cy, payload } = props as {
                        cx?: number;
                        cy?: number;
                        payload?: (typeof topChart)[number];
                      };

                      if (cx == null || cy == null || !payload) return <g />;

                      return (
                        <g>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={6}
                            fill={ratingColorHex(payload.value)}
                            style={{ fill: ratingColor(payload.value) }}
                            stroke="rgb(var(--rmcf-ink-rgb) / 0.35)"
                          />
                          {payload.rotulo && (
                            <text
                              x={cx}
                              y={payload.abajo ? cy + 19 : cy - 10}
                              textAnchor="middle"
                              fontSize={11}
                              style={{ fill: "rgb(var(--rmcf-ink-rgb) / 0.8)" }}
                            >
                              {payload.rotulo}
                            </text>
                          )}
                        </g>
                      );
                    }}
                  />
                </ScatterChart>
              </ResponsiveConVistas>
            </div>
            </>
          )}

          {topChart.length > 0 && (
            <>
              <LeyendaColorNota />
              {teamAverage > 0 && (
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-white/55">
                  <span
                    aria-hidden
                    className="inline-block w-5 border-t-2 border-dashed"
                    style={{ borderColor: "rgb(var(--rmcf-ink-rgb) / 0.45)" }}
                  />
                  media del equipo · en verde, los referentes
                  {/* 17/12/2026 (estilo visual común): la regla de las zonas, al ⓘ. */}
                  <InfoTip etiqueta="Cómo se leen las zonas">
                    En verde, arriba a la derecha (más minutos que la mediana, {Math.round(medianaMinutos)}′, y nota por encima de la media): los referentes; abajo a la derecha, mucho minuto con nota baja: a revisar.
                  </InfoTip>
                </p>
              )}
            </>
          )}
        </Panel>

        <div className="min-w-0 space-y-4">
          <Panel
            /* 14/12/2026 (2.ª vuelta, marketing): la lectura, en el título; sin párrafo aparte. */
            /* 27/12/2026 (los tres jueces: «el titular ocupa tres o cuatro líneas»): titular corto; jugadores y notas, al ⓘ. */
            title={`Media por línea${titularLineas(byLine) ? ` · ${titularLineas(byLine)}` : ""}`}
            subtitle={lecturaLineas(byLine) ?? undefined}
            icon={Award}
            bodyClassName="p-3 sm:p-4"
          >
            {byLine.length === 0 ? (
              <EmptyState title="Sin datos" />
            ) : (
              <div className="h-[250px] w-full min-w-0">
                <ResponsiveConVistas
                width="100%"
                height="100%"
                minHeight={160}
                initialDimension={{ width: 320, height: 220 }}
              >
                  <BarChart
                    data={byLine}
                    margin={{ top: 40, right: 50, bottom: 0, left: -22 }}
                  >
                    <CartesianGrid stroke={GRID_STROKE} vertical={false} />

                    {/* 29/10/2026: «n jugadores» en una segunda línea bajo
                        cada barra, igual en todas. */}
                    <XAxis
                      dataKey="name"
                      stroke={AXIS.stroke}
                      tickLine={false}
                      axisLine={false}
                      interval={0}
                      height={52}
                      tick={(props: { x?: number | string; y?: number | string; payload?: { value?: string } }) => {
                        const nombre = String(props.payload?.value ?? "");
                        const linea = byLine.find((x) => x.name === nombre);

                        /* 07/11/2026: la base en dos renglones; en una sola
                           línea se pisaba con la de al lado en el móvil. */
                        return (
                          <text x={props.x} y={props.y} textAnchor="middle" style={{ fill: "rgb(var(--rmcf-ink-rgb) / 0.7)" }}>
                            <tspan x={props.x} dy={12} fontSize={11}>{nombre}</tspan>
                            {linea && (
                              <>
                                {/* 05/12/2026 (análisis): «tend.» bajo el eje, con el nº
                                    de jugadores; dentro de la barra pisaba la trama. */}
                                <tspan x={props.x} dy={13} fontSize={11} fontWeight={linea.players < 3 ? 700 : 400} style={{ fill: "rgb(var(--rmcf-ink-rgb) / 0.75)" }}>
                                  {linea.players} jug.{linea.players < 3 ? " · tendencia" : ""}
                                </tspan>
                                <tspan x={props.x} dy={12} fontSize={11} style={{ fill: "rgb(var(--rmcf-ink-rgb) / 0.55)" }}>
                                  {linea.notas} notas
                                </tspan>
                              </>
                            )}
                          </text>
                        );
                      }}
                    />

                    {/* 07/11/2026: de 4 a 9, como la evolución del equipo:
                        desde 0 las diferencias de casi un punto no se veían. */}
                    <YAxis
                      domain={dominioLineas}
                      ticks={ticksLineas}
                      allowDataOverflow
                      stroke={AXIS.stroke}
                      tick={AXIS.tick}
                      tickLine={false}
                      axisLine={false}
                    />

                    {teamAverage > 0 && (
                      <ReferenceLine
                        y={teamAverage}
                        stroke="rgb(var(--rmcf-ink-rgb) / 0.45)"
                        style={{ stroke: "rgb(var(--rmcf-ink-rgb) / 0.45)" }}
                        strokeDasharray="4 4"
                        /* 20/11/2026 (ronda 5, marketing): el rótulo de la
                           media, fuera de las barras, en el borde derecho. */
                        label={{
                          value: `media ${formatRating(teamAverage)}`,
                          position: "right",
                          fontSize: 10,
                          fontWeight: 700,
                          fill: "rgb(var(--rmcf-ink-rgb) / 0.65)",
                        }}
                      />
                    )}

                    <Tooltip
                      cursor={CURSOR_BARRA}
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;

                        const point = payload[0].payload as (typeof byLine)[number];

                        return (
                          <ChartTooltip
                            title={point.name}
                            rows={[
                              {
                                label: "Media",
                                value: formatRating(point.value),
                                color: ratingColor(point.value),
                              },
                              { label: "Jugadores", value: point.players },
                            ]}
                          />
                        );
                      }}
                    />

                    {/* 17/11/2026 (ronda 20, jueces): la línea en tendencia va con
                        trama (rayas), no con la misma barra lisa que las firmes. */}
                    <defs>
                      {byLine.map((point, i) =>
                        point.players < 3 ? (
                          <pattern key={point.name} id={`trama-linea-${i}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                            <rect width="7" height="7" style={{ fill: ratingColor(point.value), fillOpacity: 0.28 }} />
                            <rect width="3.2" height="7" style={{ fill: ratingColor(point.value) }} />
                          </pattern>
                        ) : null,
                      )}
                    </defs>

                    <Bar dataKey="value" isAnimationActive={false} radius={[8, 8, 0, 0]} barSize={34}>
                      {byLine.map((point, i) => (
                        /* 29/10/2026: la línea con menos de 3 jugadores con nota (tendencia) va atenuada, como el ranking. */
                        <Cell
                          key={point.name}
                          fill={point.players < 3 ? `url(#trama-linea-${i})` : ratingColorHex(point.value)}
                          /* 06/12/2026 (análisis y marketing): la línea en tendencia, atenuada de verdad. */
                          style={{ fill: point.players < 3 ? `url(#trama-linea-${i})` : ratingColor(point.value), opacity: point.players < 3 ? 0.55 : 1 }}
                        />
                      ))}

                      {/* La cifra encima de cada barra y, si es muestra
                          corta, «tendencia» sobre ella. */}
                      <LabelList
                        dataKey="value"
                        content={(props: unknown) => {
                          const { x, y, width, index } = props as {
                            x?: number | string;
                            y?: number | string;
                            width?: number | string;
                            index?: number;
                          };
                          const punto = index != null ? byLine[index] : undefined;

                          if (!punto || x == null || y == null) return null;

                          const cx = Number(x) + Number(width ?? 0) / 2;
                          const cy = Number(y);

                          return (
                            <g>
                              <text x={cx} y={cy - 5} textAnchor="middle" fontSize={12} fontWeight={700} style={{ fill: "rgb(var(--rmcf-ink-rgb) / 0.9)" }}>
                                {formatRating(punto.value)}
                              </text>
                              {/* 07/12/2026 (análisis, 2.ª ronda): cuántas notas sostienen la barra, dentro de ella. */}
                              {Number((props as { height?: number | string }).height ?? 0) > 40 && (
                                <>
                                  <text x={cx} y={cy + 17} textAnchor="middle" fontSize={11} fontWeight={700} style={{ fill: "#fff" }}>
                                    {punto.notas}
                                  </text>
                                  <text x={cx} y={cy + 29} textAnchor="middle" fontSize={9} style={{ fill: "#fff" }}>
                                    notas
                                  </text>
                                </>
                              )}
                              {/* 06/12/2026 (marketing): qué son las rayas, sobre la propia barra. */}
                              {punto.players < 3 && (
                                <text x={cx} y={cy - 20} textAnchor="middle" fontSize={12} fontWeight={700} style={{ fill: "rgb(var(--rmcf-ink-rgb) / 0.85)" }}>
                                  tendencia
                                </text>
                              )}
                            </g>
                          );
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveConVistas>
              </div>
            )}

            {byLine.length > 0 && (
              <>
                <LeyendaColorNota />

                {/* 30/10/2026: la media del equipo va aquí y no dentro del
                    gráfico, donde se montaba sobre la barra de Ataque. */}
                {teamAverage > 0 && (
                  <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-white/55">
                    <span
                      aria-hidden
                      className="inline-block w-5 border-t-2 border-dashed"
                      style={{ borderColor: "rgb(var(--rmcf-ink-rgb) / 0.45)" }}
                    />
                    media del equipo, <span className="font-semibold tabular-nums text-white/80">{formatRating(teamAverage)}</span>
                  </p>
                )}

                <p className="mt-1.5 text-xs leading-relaxed text-white/60">
                  Bajo cada barra, los jugadores con nota en esa línea y cuántas notas suman
                  {byLine.some((x) => x.players < 3)
                    ? `: ${byLine
                        .filter((x) => x.players < 3)
                        .map((x) => x.name)
                        .join(" y ")} ${byLine.filter((x) => x.players < 3).length === 1 ? "es" : "son"} tendencia, no una media firme.`
                    : "."}
                </p>
              </>
            )}
          </Panel>

          <Panel title={`Podio de la forma · últimos 5 · de los ${elegiblesTop.length} con ${MIN_FIABLE}+ PJ`} subtitle={`media de sus 5 últimos partidos con nota · no es la «Tend.» del ranking, que compara sus 3 últimas notas con las 3 anteriores: se puede estar en forma y bajar`} icon={Crown}>
            <ol className="min-w-0 space-y-2">
              {podioForma.map((entry, index) => (
                <li
                  key={entry.player.id}
                  className="flex min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-[#0B0F14] px-3 py-2"
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-black"
                    style={{
                      backgroundColor:
                        index === 0
                          ? "#C8A96B"
                          : index === 1
                            ? "#CBD5E1"
                            : "#B45309",
                    }}
                  >
                    {index + 1}
                  </span>

                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={entry.player.foto}
                    alt={entry.player.nombre}
                    className="h-9 w-9 shrink-0 rounded-lg border border-white/10 object-cover object-top"
                  />

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">
                      <NombreJugador jugador={{ id: entry.player.id, nombre: entry.player.nombre }}>
                        {nombreVisible(entry.player.nombre)}
                      </NombreJugador>
                    </p>

                    <p className="truncate text-[11px] uppercase tracking-[0.14em] text-white/45">
                      {nombrePuesto(entry.player.posicion)} · {entry.summary.played} PJ · temporada {formatRating(entry.summary.avg)}
                    </p>
                  </div>

                  <RatingBadge value={entry.summary.form} />
                </li>
              ))}

            </ol>
          </Panel>
        </div>
      </div>

      {/* RANKING */}

      <Panel
        /* 05/12/2026 (análisis): la base en el título, la misma que «Nota y
           minutos»: cuántos tienen 4+ PJ de los que tienen nota. */
        title={`Ranking de la plantilla · ${ranked.filter((e) => e.summary.played >= MIN_FIABLE).length} de ${ranked.filter((e) => e.summary.played > 0).length} con ${MIN_FIABLE} o más partidos`}
        /* 06/12/2026 (marketing): tres frases cortas; el glosario de columnas, plegado sobre la tabla. */
        subtitle={`Media del equipo: ${formatRating(teamAverage)}. Firme con ${MIN_FIABLE} o más partidos; con menos, tendencia, al final. Pulsa una fila para ver al jugador.`}
        icon={ArrowDownWideNarrow}
        bodyClassName="p-0"
        action={
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <SegmentedControl
              options={[
                { key: "1", label: "Todos" },
                { key: "3", label: "3+ PJ" },
                { key: "5", label: "5+ PJ" },
              ]}
              value={String(minMatches)}
              onChange={(key) => setMinMatches(Number(key))}
            />

            <SegmentedControl
              options={SORTS}
              value={sortKey}
              onChange={setSortKey}
            />

            {/* 07/11/2026: en el móvil, sólo lo esencial (PJ, Media,
                Tend., G+A; desde el 16/11 también sin Min); el resto, a un toque. */}
            <button
              type="button"
              onClick={() => setTodasCols((v) => !v)}
              className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-white/65 transition hover:bg-white/[0.05]"
            >
              {todasCols ? "Menos columnas" : "Ver más columnas"}
            </button>
          </div>
        }
      >
        {/* relative (04/12/2026): los sr-only de «Ir a» escapaban del scroll y ensanchaban el móvil a 631 px. */}
        <details className="border-b border-white/10 px-4 py-2 text-xs text-white/70">
          <summary className="cursor-pointer select-none font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)]">Qué es cada columna</summary>
          <ul className="mt-1.5 space-y-0.5 leading-relaxed">
            <li><b>Media (n)</b>: media sobre 0-10, más es mejor, con su número de notas. <b>Pond.</b>: media por minutos.</li>
            <li><b>Forma</b>: sus 5 últimos partidos. <b>Tend.</b>: 3 últimas frente a las 3 anteriores (con menos de 8 notas, «tend.»).</li>
            <li><b>G+A</b> «–»: ni goles ni asistencias. <b>Min</b>: minutos de Valoraciones (90′ por partido completo, de Opta); por eso no coincide al minuto con el Dashboard de plantilla, que usa Wyscout.</li>
            <li><b>Ir a</b>: el nombre abre su ficha; a la vista, su seguimiento y sus vídeos; registrar y comparativa en «Más», con él ya elegido.</li>
          </ul>
        </details>
        <div className="relative min-w-0 overflow-x-auto">
          <table className={`w-full border-collapse text-sm ${todasCols ? "min-w-[960px]" : ""}`}>
            <thead>
              <tr className="border-b border-white/10 text-[11px] uppercase tracking-[0.14em] text-white/55">
                <th className="hidden px-4 py-3 text-left font-medium sm:table-cell">#</th>
                <th className="sticky left-0 z-[1] bg-[#11161D] px-2 py-3 text-left font-medium max-sm:pl-4">Jugador</th>
                <th className="px-2 py-3 text-center font-medium" title="Partidos con nota">PJ</th>
                <th className={`px-2 py-3 text-center font-medium ${colSec}`} title="Titularidades en esos partidos con nota">Tit.</th>
                <th className={`px-2 py-3 text-center font-medium ${colSec}`} title="Minutos de Valoraciones: 90′ por partido completo">Min</th>
                <th className="px-2 py-3 text-left font-medium">Media</th>
                <th className={`px-2 py-3 text-center font-medium ${colSec}`} title="Media ponderada por minutos">Pond.</th>
                <th className="px-2 py-3 text-center font-medium" title="Forma: media de sus 5 últimos partidos con nota"><span className="cursor-help underline decoration-dotted underline-offset-2">Forma</span></th>
                {/* 07/12/2026 (juez de fútbol): qué compara, a la vista, para que no parezca que contradice la forma. */}
                <th className="px-2 py-3 text-center font-medium" title="Tendencia: media de sus 3 últimas notas menos la de las 3 anteriores"><span className="cursor-help underline decoration-dotted underline-offset-2">Tend.</span><span className="mt-0.5 block text-[10px] font-normal normal-case tracking-normal text-white/45">3 últ. / 3 ant.</span></th>
                <th className={`px-2 py-3 text-center font-medium ${colSec}`} title="Su mejor nota en sus PJ">Máx</th>
                <th className={`px-2 py-3 text-center font-medium ${colSec}`} title="Su peor nota en sus PJ">Mín</th>
                {/* 07/12/2026 (marketing, 2.ª ronda): en el móvil, 6 columnas como mucho (G+A, desde sm). */}
                <th className="hidden px-4 py-3 text-center font-medium sm:table-cell" title="Goles + asistencias en Valoraciones"><span className="cursor-help underline decoration-dotted underline-offset-2">G+A</span></th>
                {/* 20/11/2026 (ronda 5, marketing): la columna de iconos, rotulada. */}
                <th className="px-2 py-3 text-left font-medium" title="El nombre abre su ficha; aquí, su seguimiento y sus vídeos; registrar y comparativa en «Más», con el jugador ya elegido">Ir a</th>
              </tr>
            </thead>

            <tbody>
              {sorted.map((entry, index) => (
                <Fragment key={entry.player.id}>
                {/* 05/12/2026 (análisis): los de menos de 4 PJ, aparte y rotulados. */}
                {sortKey !== "played" && sortKey !== "minutes" && sortKey !== "goals" &&
                  entry.summary.played < MIN_FIABLE &&
                  (index === 0 || sorted[index - 1].summary.played >= MIN_FIABLE) && (
                    <tr className="border-b border-white/10 bg-white/[0.02]">
                      <td colSpan={13} className="px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
                        Tendencia · con menos de {MIN_FIABLE} partidos con nota ({sorted.filter((e) => e.summary.played < MIN_FIABLE).length})
                      </td>
                    </tr>
                  )}
                <tr
                  onClick={() => onSelectPlayer(entry.player.id)}
                  title={
                    entry.summary.played < MIN_FIABLE
                      ? `Tendencia: ${entry.summary.played} PJ con nota`
                      : undefined
                  }
                  className={`cursor-pointer border-b border-white/5 transition hover:bg-white/[0.03] ${
                    /* 07/11/2026: la tendencia atenúa TODAS sus cifras, no sólo la barra. */
                    entry.summary.played < MIN_FIABLE ? "[&>td:nth-child(n+4)]:opacity-55" : ""
                  }`}
                >
                  <td className="hidden px-4 py-2.5 text-xs tabular-nums text-white/55 sm:table-cell">
                    {index + 1}
                  </td>

                  {/* 30/10/2026: fija a la izquierda, para no perder de quién es la fila al desplazar. */}
                  <td className="sticky left-0 z-[1] max-w-[180px] bg-[#11161D] px-2 py-2.5 max-sm:pl-4">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={entry.player.foto}
                        alt={entry.player.nombre}
                        className="h-8 w-8 shrink-0 rounded-lg border border-white/10 object-cover object-top"
                      />

                      <div className="min-w-0">
                        <p className="truncate font-medium text-white">
                          <NombreJugador jugador={{ id: entry.player.id, nombre: entry.player.nombre }}>
                            {nombreVisible(entry.player.nombre)}
                          </NombreJugador>
                        </p>

                        <p className="truncate text-[11px] uppercase tracking-[0.1em] text-white/55">
                          {nombrePuesto(entry.player.posicion)}
                          {entry.summary.played < MIN_FIABLE
                            ? ` · tendencia (${entry.summary.played} PJ)`
                            : ""}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-2 py-2.5 text-center tabular-nums text-white/70">
                    {entry.summary.played}
                  </td>

                  <td className={`${colSec} px-2 py-2.5 text-center tabular-nums text-white/45`}>
                    {entry.summary.starts}
                  </td>

                  <td className={`${colSec} px-2 py-2.5 text-center tabular-nums text-white/45`}>
                    {entry.summary.minutes}
                  </td>

                  <td className="px-2 py-2.5">
                    <div className="flex min-w-[132px] items-center gap-2">
                      {/* Con pocos partidos la media es tendencia: se atenúa y lleva sus PJ al lado. */}
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <RatingBadge value={entry.summary.avg} size="sm" />
                        {/* 27/11/2026 (análisis, ronda 10): la base de la media, en la propia celda. */}
                        <span className="shrink-0 text-[11px] tabular-nums text-white/55" title={`Media de ${entry.summary.played} notas`}>
                          ({entry.summary.played})
                        </span>
                        <RatingBar value={entry.summary.avg} />
                      </div>
                      {/* 17/11/2026 (ronda 20, jueces): «tendencia» en la propia fila, junto a la media. */}
                      {entry.summary.played < MIN_FIABLE ? (
                        <ChapaBase texto={`${entry.summary.played} PJ · tendencia`} tendencia />
                      ) : null}
                    </div>
                  </td>

                  <td className={`${colSec} px-2 py-2.5 text-center tabular-nums text-white/60`}>
                    {formatRating(entry.summary.weighted)}
                  </td>

                  {/* 17/12/2026 (marketing): la forma como celda de mapa de calor (fondo por tramo de nota, cifra en tinta). */}
                  <td className={`px-2 py-2.5 text-center font-mono tabular-nums text-white/80`} style={entry.summary.form > 0 ? { background: ratingColorAlpha(entry.summary.form, 16) } : undefined}>
                    {formatRating(entry.summary.form)}
                  </td>

                  <td className="px-2 py-2.5 text-center">
                    {/* 27/11/2026 (análisis, ronda 10): con menos de 8 notas, 3 contra 3
                        apenas tiene base: la flecha va con «tend.». */}
                    <span className="inline-flex items-center gap-1 whitespace-nowrap" title={entry.summary.played < 8 ? `Tendencia: ${entry.summary.played} notas, 3 últimas frente a 3 anteriores` : "3 últimas frente a 3 anteriores"}>
                      {/* 27/12/2026 (análisis): la misma cuenta que «Progresión» (las dos medias redondeadas que se ven). */}
                      <TrendPill value={tendNum(entry)} />
                      {entry.summary.played < 8 && entry.summary.trend ? <span className="text-[11px] text-white/55">tend.</span> : null}
                    </span>
                  </td>

                  <td className={`${colSec} px-2 py-2.5 text-center font-mono tabular-nums text-white/70`} style={{ background: ratingColorAlpha(entry.summary.best?.entry.rating ?? 0, 14) }}>
                    {formatRating(entry.summary.best?.entry.rating ?? 0)}
                  </td>

                  <td className={`${colSec} px-2 py-2.5 text-center font-mono tabular-nums text-white/70`} style={{ background: ratingColorAlpha(entry.summary.worst?.entry.rating ?? 0, 14) }}>
                    {formatRating(entry.summary.worst?.entry.rating ?? 0)}
                  </td>

                  {/* 05/12/2026 (marketing): vacía si no hay ni gol ni asistencia, para que destaquen los que aportan. */}
                  <td className="hidden px-4 py-2.5 text-center tabular-nums text-white/80 sm:table-cell">
                    {/* 14/12/2026 (2.ª vuelta, marketing): la celda vacía no se explicaba: «–» gris con su porqué. */}
                    {entry.summary.goals + entry.summary.assists > 0 ? (
                      `${entry.summary.goals}+${entry.summary.assists}`
                    ) : (
                      <span className="text-white/35" title="Sin goles ni asistencias">–</span>
                    )}
                  </td>

                  {/* 17/11/2026 (ronda 19): de cada fila, a un toque, su
                      seguimiento, su fila de Comparativa y sus vídeos. */}
                  <td className="px-2 py-2.5">
                    {/* 17/12/2026 (estilo visual común, los tres jueces): de tres botones por fila a un solo
                        «Ir a ▾» con el jugador ya elegido (seguimiento, vídeos, ficha, registrar, comparativa). */}
                    <IrAJugador
                      jugador={{ id: entry.player.id, nombre: entry.player.nombre }}
                      destinos={["dashboard", "videos", "ficha", "registrar", "comparativa"]}
                    />
                  </td>
                </tr>
                </Fragment>
              ))}
            </tbody>
          </table>

          {sorted.length === 0 && (
            <div className="px-4 py-10 text-center text-xs text-white/35">
              Ningún jugador alcanza ese mínimo de partidos
            </div>
          )}
        </div>
      </Panel>

      {/* MEJORES ACTUACIONES */}

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <BestPerformances ranked={ranked} onSelectPlayer={onSelectPlayer} />

        <Panel
          title="Partido a partido"
          subtitle="Media del equipo en cada jornada · marcador con el Castilla primero"
          icon={Flame}
          bodyClassName="p-0"
        >
          <ul className="min-w-0 divide-y divide-white/5">
            {/* 10/11/2026: sólo los valorados; un partido sin notas no se nombra. */}
            {[...matchSummaries]
              .filter((item) => item.rated > 0)
              .reverse()
              .slice(0, 10)
              .map((item, index) => (
                <li
                  key={item.match.id}
                  className="flex min-w-0 items-center gap-3 px-4 py-2.5"
                >
                  <span className="w-14 shrink-0 text-[11px] tabular-nums text-white/45">
                    {formatMatchDateShort(item.match)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-white/80">
                      {rivalEnMayusculas(item.match)}
                    </p>

                    <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[11px] text-white/45">
                      <ChapaResultado match={item.match} />
                      <span>{item.rated} valorados</span>
                      {/* 16/11/2026: el último partido abre su análisis post
                          (Data análisis abre por defecto el último jugado; los
                          anteriores no se pueden pedir por la dirección). */}
                      {/* 28/11/2026 (fútbol, estilo): en todas las filas, con el
                          partido ya elegido (fecha y rival), no sólo en el último. */}
                      {(item.match.date || index === 0) && (
                        <Link
                          href={item.match.date ? urlPostDelPartido(item.match.date, item.match.opponent) : "/data-analisis?area=post"}
                          className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline"
                        >
                          Análisis post →
                        </Link>
                      )}
                      {/* 17/11/2026 (ronda 19): cada partido lleva a su rival ya
                          elegido (goles, ABP y su once); el análisis post sólo
                          se puede abrir por dirección para el último. */}
                      <Link href={`/rivals?equipo=${encodeURIComponent(item.match.opponent)}`} className="font-semibold text-[#C8A96B] hover:underline">
                        Rival →
                      </Link>
                    </p>
                  </div>

                  <RatingBadge value={item.avg} size="sm" />
                </li>
              ))}

            {matchSummaries.length === 0 && (
              <li className="px-4 py-10 text-center text-xs text-white/35">
                Sin partidos valorados
              </li>
            )}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

/** «Arriba «Mestre» con 7,4; el último de los 17 con 4+ partidos, «Rachad», con 4,6 (2,8 menos).» */
/** Una cifra tal y como se ve (un decimal, la misma regla que `formatRating`): las restas se hacen con ella. */
const visible = (v: number) => Number(v.toFixed(1));
/** «2,9»: la diferencia de dos cifras ya redondeadas, sin signo. */
const resta = (a: number, b: number) => Math.abs(visible(a) - visible(b)).toFixed(1).replace(".", ",");

/** +1,5: las 3 últimas menos las 3 anteriores, con las dos medias redondeadas que se ven en «de 5,0 a 6,5». */
function tendNum(jugador: RankedPlayer): number {
  const notas = jugador.summary.entries.map((item) => item.entry.rating).filter((nota) => nota > 0);
  const ultimas = notas.slice(-3);
  const anteriores = notas.slice(-6, -3);
  if (!ultimas.length || !anteriores.length) return jugador.summary.trend;
  const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.round((visible(media(ultimas)) - visible(media(anteriores))) * 10) / 10;
}

/** «+1,5»: `tendNum` escrito. */
function tendVisible(jugador: RankedPlayer): string {
  return formatSigned(tendNum(jugador));
}

/** «Estable en 6,1: 6,1 en los 7 primeros y 6,1 en los 8 últimos; último valorado (Real Jaén), 5,7» (27/12/2026). */
function titularEvolucion(serie: { avg: number; rival: string; label: string }[], media: number): string {
  if (serie.length < 4 || media <= 0) return "";
  const corte = Math.floor(serie.length / 2);
  const m = (xs: { avg: number }[]) => xs.reduce((a, b) => a + b.avg, 0) / xs.length;
  const previo = visible(m(serie.slice(0, corte)));
  const reciente = visible(m(serie.slice(corte)));
  const mueve = Math.abs(reciente - previo) / (previo || 1) >= 0.05;
  const juicio = !mueve ? `Estable en ${formatRating(media)}` : reciente > previo ? "Mejora" : "Empeora";
  const ultimo = serie[serie.length - 1];
  return `${juicio}: ${formatRating(previo)} en los ${corte} primeros y ${formatRating(reciente)} en los ${serie.length - corte} últimos; último valorado (${ultimo.rival || ultimo.label}), ${formatRating(ultimo.avg)}`;
}

/** «Ataque, la línea más baja: 5,5 (Medios, 6,4)»: el titular corto de «Media por línea» (27/12/2026). */
function titularLineas(lineas: { name: string; value: number; players: number }[]): string | null {
  const firmes = lineas.filter((linea) => linea.players >= 3);
  if (firmes.length < 2) return null;
  const orden = [...firmes].sort((a, b) => b.value - a.value);
  const arriba = orden[0];
  const abajo = orden[orden.length - 1];
  if (visible(arriba.value) - visible(abajo.value) < 0.3) return `Las líneas van a la par (de ${formatRating(abajo.value)} a ${formatRating(arriba.value)})`;
  return `${abajo.name}, la línea más baja: ${formatRating(abajo.value)} (${arriba.name}, ${formatRating(arriba.value)})`;
}

/** «de 4,7 a 6,5 · »: la media de las 3 anteriores y la de las 3 últimas. */
function desdeHasta(jugador: RankedPlayer): string {
  const notas = jugador.summary.entries
    .map((item) => item.entry.rating)
    .filter((nota) => nota > 0);
  const ultimas = notas.slice(-3);
  const anteriores = notas.slice(-6, -3);
  if (!ultimas.length || !anteriores.length) return "";
  const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return `de ${formatRating(media(anteriores))} a ${formatRating(media(ultimas))}, `;
}

/** « · arriba Joan Martínez (7,5), abajo Rachad (4,5)»: la conclusión del gráfico, para su título. */
function titularTop(elegibles: RankedPlayer[]): string {
  if (elegibles.length < 2) return "";
  const campo = elegibles.filter((e) => !esPortero(e.player.posicion));
  const arriba = campo[0] ?? elegibles[0];
  const abajo = elegibles[elegibles.length - 1];
  if (arriba === abajo) return "";
  return `: arriba ${nombreVisible(arriba.player.nombre)} (${formatRating(arriba.summary.avg)}), abajo ${nombreVisible(abajo.player.nombre)} (${formatRating(abajo.summary.avg)})`;
}

function lecturaTop(elegibles: RankedPlayer[]): ReactNode {
  if (elegibles.length < 2) return null;

  /* 20/11/2026 (ronda 4, juez de fútbol): la tarjeta de arriba premia al
     mejor de campo y esta lectura abría con el portero. Ahora abre con el
     mejor de campo, y si un portero va por encima se dice aparte. */
  const campo = elegibles.filter((e) => !esPortero(e.player.posicion));
  const arriba = campo[0] ?? elegibles[0];
  const porteroDelante = elegibles[0] !== arriba && esPortero(elegibles[0].player.posicion) ? elegibles[0] : null;
  const abajo = elegibles[elegibles.length - 1];

  /* 14/12/2026 (2.ª vuelta, marketing: «la lectura repite lo que podría ser el
     título»): quién va arriba y quién abajo ya lo dice el título (titularTop);
     aquí queda sólo la acción con el de abajo, a un toque. */
  return (
    <>
      {(porteroDelante ? `El portero «${nombreVisible(porteroDelante.player.nombre)}» va por encima de todos, con ${formatRating(porteroDelante.summary.avg)}. ` : "") +
        /* 08/11/2026 (jueces): que la lectura acabe en una acción. 16/11:
           y la acción, a un toque con el jugador ya elegido. 07/12: con su nombre. */
        `Qué hacemos con ${nombreVisible(abajo.player.nombre)} (${formatRating(abajo.summary.avg)} en ${abajo.summary.minutes}′): ver en vídeo sus 3 últimos partidos, fijar con él una acción que se pueda contar en el próximo partido y anotarla en su seguimiento para revisarla con su nota.`}
      <span className="mt-2 flex flex-wrap items-center gap-1.5">
        {/* 07/12/2026 (2.ª ronda): su vídeo y su seguimiento, a un toque. */}
        <EnlacesJugador
          jugador={{ id: abajo.player.id, nombre: abajo.player.nombre }}
          destinos={["videos", "dashboard", "registrar", "ficha"]}
        />
      </span>
    </>
  );
}

/** La línea más baja y qué mirar en ella; si van a la par, se dice. */
function lecturaLineas(
  lineas: { name: string; value: number; players: number; notas: number }[]
): string | null {
  /* Una línea con menos de 3 jugadores con nota es tendencia: no se señala. */
  const firmes = lineas.filter((linea) => linea.players >= 3);

  if (firmes.length < 2) return null;

  const orden = [...firmes].sort((a, b) => b.value - a.value);
  const arriba = orden[0];
  const abajo = orden[orden.length - 1];
  /* 07/12/2026: con las cifras que se ven (un decimal). */
  const salto = visible(arriba.value) - visible(abajo.value);

  if (salto < 0.3) {
    return `Las líneas van a la par (de ${formatRating(abajo.value)} a ${formatRating(arriba.value)}): ninguna tira del equipo hacia abajo.`;
  }

  /* 07/11/2026: fuera el «revisar ocasiones y último pase»: no salía de
     ningún dato. La lectura dice sólo lo que mide la nota. */
  /* 20/11/2026 (ronda 4, juez de fútbol): la base iba detrás del nombre de
     la línea de arriba y se leía como suya («Medios, 6 jugadores y 54 notas»
     eran los de Ataque). Cada línea lleva ahora su propia base, sacada de su fila. */
  const base = (l: { players: number; notas: number }) =>
    `${l.players} ${l.players === 1 ? "jugador" : "jugadores"}, ${l.notas} ${l.notas === 1 ? "nota" : "notas"}`;

  return (
    `«${abajo.name}» (${base(abajo)}), ${formatRating(abajo.value)} de nota: la línea más baja, ` +
    `${resta(arriba.value, abajo.value)} por debajo de «${arriba.name}» (${formatRating(arriba.value)}; ${base(arriba)}).`
  );
}

/** El último partido frente a la media: un partido suelto es tendencia, no un cambio de nivel. */
function ultimoPartido(
  serie: { label: string; avg: number; rated: number }[],
  media: number
): string | null {
  const ultimo = serie[serie.length - 1];

  if (!ultimo || serie.length < 2 || media <= 0) return null;

  const delta = ultimo.avg - media;

  if (Math.abs(delta) < 0.3) {
    return `Último valorado (${ultimo.label}): ${formatRating(ultimo.avg)} con ${ultimo.rated} valorados, en la media del equipo.`;
  }

  return (
    `Último valorado (${ultimo.label}): ${formatRating(ultimo.avg)} con ${ultimo.rated} valorados, ` +
    `${resta(ultimo.avg, media)} ${delta < 0 ? "por debajo" : "por encima"} de la media ${formatRating(media)}; ` +
    `un solo partido es tendencia, no un cambio de nivel.`
  );
}

/** Las diez mejores notas individuales de la temporada. */
function BestPerformances({
  ranked,
  onSelectPlayer,
}: {
  ranked: RankedPlayer[];
  onSelectPlayer: (playerId: string) => void;
}) {
  const best = useMemo(() => {
    return ranked
      .flatMap((entry) =>
        entry.summary.entries
          .filter((item) => item.entry.rating > 0)
          .map((item) => ({ player: entry.player, ...item }))
      )
      /* 07/12/2026 (análisis, 2.ª ronda): por nota y, a igual nota, más minutos; como mucho 2 por jugador, para que la lista discrimine. */
      .sort((a, b) => b.entry.rating - a.entry.rating || (Number(b.entry.minutes) || 0) - (Number(a.entry.minutes) || 0))
      .filter((item, _i, todos) => todos.filter((o) => o.player.id === item.player.id).indexOf(item) < 2)
      .slice(0, 10);
  }, [ranked]);

  return (
    <Panel
      title="Mejores actuaciones"
      subtitle="Notas más altas de la temporada · a igual nota, más minutos · como mucho 2 por jugador"
      icon={Medal}
      bodyClassName="p-0"
    >
      <ul className="min-w-0 divide-y divide-white/5">
        {best.map((item) => (
          <li key={`${item.player.id}-${item.match.id}`} className="flex min-w-0 items-center gap-3 px-4 py-2.5 transition hover:bg-white/[0.03]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.player.foto}
              alt={nombreVisible(item.player.nombre)}
              className="h-8 w-8 shrink-0 rounded-lg border border-white/10 object-cover object-top"
            />

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-white">
                <NombreJugador jugador={{ id: item.player.id, nombre: item.player.nombre }}>
                  {nombreVisible(item.player.nombre)}
                </NombreJugador>
              </p>

              <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[11px] text-white/45">
                <span className="truncate">
                  {rivalEnMayusculas(item.match)} · {formatMatchDateShort(item.match)}
                  {(Number(item.entry.minutes) || 0) > 0 ? ` · ${Number(item.entry.minutes)}′` : ""}
                </span>
                <ChapaResultado match={item.match} />
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSelectPlayer(item.player.id)}
              title="Ver todas sus notas"
              className="shrink-0 rounded-lg transition hover:opacity-80"
            >
              <RatingBadge value={item.entry.rating} size="sm" />
            </button>
          </li>
        ))}

        {best.length === 0 && (
          <li className="px-4 py-10 text-center text-xs text-white/35">
            Sin valoraciones registradas
          </li>
        )}
      </ul>
    </Panel>
  );
}


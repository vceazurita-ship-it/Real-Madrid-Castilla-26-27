"use client";
import { hrefEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { traeJson } from "@/lib/hojaCsv";
import { nombreVisible } from "@/lib/nombreJugador";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, Users } from "lucide-react";
import { usePlayers } from "@/hooks/usePlayers";
import { useCalendario } from "@/hooks/useCalendario";
import { comoNuestro, soloDia, type PartidoNuestro } from "@/lib/castilla/calendario";
import { idVigente, mismoJugador } from "@/lib/fichajes";
import { jugadorPedido } from "@/lib/jugador-url";
import { EnlacesJugador, NombreJugador, hrefJugador } from "@/components/individual/EnlacesJugador";
import { urlPostDelPartido } from "@/lib/post-partido";
import { alineaSeguimiento, DIAS_SIN_SEGUIMIENTO, esPortero, sinPorteros, sinSeguimientoReciente } from "@/lib/seguimiento";
import {
  CalendarShell,
  CalendarStat,
  type CalendarLegendItem,
} from "@/components/ui/calendar-shell";
import {
  CalendarDayModal,
  CalendarEmptyState,
} from "@/components/ui/calendar-day-modal";
import {
  MONTHS,
  buildSeasonMonths,
  currentMonthIndex,
  normalizeText,
  parseDateKey,
  recordDateKey,
} from "@/lib/calendar";
import { cn } from "@/lib/utils";
import { Anillo, Bloque, Delta, ESTADO, Heroe, InfoTip, ORO_CP, Pastilla } from "@/components/ui/kit";


type TrackingRecord = {
  ID_REGISTRO: string;
  ID_JUGADOR: string;
  /** El nombre que escribió la hoja. Manda sobre el ID, que se renumera. */
  NOMBRE?: string;
  FECHA: string;
  OBJETIVO_OFENSIVO: string;
  OBJETIVO_DEFENSIVO: string;
  OBJETIVO_MENTAL: string;
  FEEDBACK: string;
  QUIEN: string;
  MODALIDAD: string;
  MOMENTO: string;
  ESTRATEGIA: string;
};

/* 30/10/2026: «Charla» y «Vídeo y charla» con su propio color y su cifra.
   Antes «Vídeo y charla» contaba como vídeo y «Charla» caía en «Otros», y las
   tarjetas de cada día decían una cosa y la leyenda otra. «Otros» queda para
   lo que no trae tipo escrito, y sólo sale si hay alguno. */
type StrategyKey = "CAMPO" | "VIDEO" | "CHARLA" | "VIDEO_CHARLA" | "OTRO";

const STRATEGY_STYLES: Record<
  StrategyKey,
  { stripe: string; dot: string; label: string }
> = {
  /* 17/12/2026 (estilo visual común, los tres jueces: «la barra amarilla no es del kit»):
     oro y tinta del kit en vez de azul/amarillo/verde/naranja; la tinta sigue al tema. */
  CAMPO: { stripe: "border-l-[#C8A96B]", dot: "bg-[#C8A96B]", label: "Campo" },
  VIDEO: { stripe: "border-l-[rgb(var(--rmcf-ink-rgb)/0.75)]", dot: "bg-[rgb(var(--rmcf-ink-rgb)/0.75)]", label: "Vídeo" },
  CHARLA: { stripe: "border-l-[rgb(var(--rmcf-ink-rgb)/0.35)]", dot: "bg-[rgb(var(--rmcf-ink-rgb)/0.35)]", label: "Charla" },
  VIDEO_CHARLA: { stripe: "border-l-[#C8A96B]/45", dot: "bg-[#C8A96B]/45", label: "Vídeo y charla" },
  OTRO: { stripe: "border-l-white/40", dot: "bg-white/40", label: "Sin tipo escrito" },
};

const TIPOS: StrategyKey[] = ["CAMPO", "VIDEO", "CHARLA", "VIDEO_CHARLA", "OTRO"];

/** Máximo de tarjetas visibles dentro de una celda antes de resumir. */
const MAX_VISIBLE_PER_DAY = 3;

/* ?player=ID (16/11/2026): se entra ya filtrado desde la ficha, un aviso o
   el Dashboard Seguimiento. Leído sin useSearchParams (no pide Suspense) y
   sin setState en un efecto (regla del linter). */
const sinSuscripcion = () => () => {};
/* 01/12/2026: también ?jugador= y ?nombre= (lib/jugador-url.ts); el nombre se casa con la plantilla. */
const jugadorDeLaUrl = () => {
  const { id, nombre } = jugadorPedido(window.location.search);
  return id || (nombre ? `nombre:${nombre}` : "");
};
const sinUrl = () => "";

/** «13/11 · V 2-0 Gimnàstic (casa)»: el marcador con el Castilla primero. */
function rotuloPartido(p: PartidoNuestro) {
  const marcador =
    p.jugado && p.golesFavor !== null && p.golesContra !== null
      ? `${p.golesFavor > p.golesContra ? "V" : p.golesFavor < p.golesContra ? "D" : "E"} ${p.golesFavor}-${p.golesContra} `
      : "";

  return `${marcador}${p.lado === "casa" ? "vs" : "@"} ${p.rival}`;
}

function strategyKey(value: string): StrategyKey {
  const normalized = normalizeText(value);

  if (normalized.includes("CAMPO")) return "CAMPO";
  if (normalized.includes("VIDEO") && normalized.includes("CHARLA")) return "VIDEO_CHARLA";
  if (normalized.includes("VIDEO")) return "VIDEO";
  if (normalized.includes("CHARLA")) return "CHARLA";
  return "OTRO";
}

export default function Calendar() {
  const router = useRouter();
  const months = useMemo(() => buildSeasonMonths(), []);

  const { players: plantillaEntera, loading: playersLoading } = usePlayers();

  /* 16/11/2026: los porteros llevan un registro independiente, con su
     entrenador. No salen en el filtro ni cuentan en ninguna cifra
     (`esPortero`, lib/seguimiento). */
  const players = useMemo(
    () => plantillaEntera.filter((p) => !esPortero(p.posicion)),
    [plantillaEntera],
  );

  const [currentMonth, setCurrentMonth] = useState(() =>
    currentMonthIndex(months)
  );
  const [crudoTrackingData, setTrackingData] = useState<TrackingRecord[]>([]);

  /*
  | El nombre manda sobre el ID: la hoja JUGADORES ha renumerado los JUG-XX y
  | un seguimiento viejo apunta hoy a otra persona (ver lib/seguimiento).
  | Se alinea contra la plantilla ENTERA y después se apartan los registros
  | de los porteros: siguen en la hoja, pero aquí no se pintan ni se cuentan.
  */
  const trackingData = useMemo(
    () => sinPorteros(alineaSeguimiento(crudoTrackingData, plantillaEntera), plantillaEntera),
    [crudoTrackingData, plantillaEntera],
  );
  const [hoy] = useState(() => new Date());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /* Lo elegido en el selector manda; si no se ha tocado, el de la dirección
     (traducido si es un ID viejo) en cuanto la plantilla lo reconoce. */
  const [elegido, setPlayerFilter] = useState<string | null>(null);
  const pedidoUrl = useSyncExternalStore(sinSuscripcion, jugadorDeLaUrl, sinUrl);
  const pedido = pedidoUrl.startsWith("nombre:")
    ? (players.find((p) => mismoJugador(p.nombre, pedidoUrl.slice(7)))?.id ?? "")
    : pedidoUrl
      ? idVigente(pedidoUrl)
      : "";
  const playerFilter = elegido ?? (players.some((p) => p.id === pedido) ? pedido : "");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  /* Los días de partido del Castilla (calendario de BeSoccer, el mismo que
     la portada), con rival y resultado. */
  const { partidos } = useCalendario();
  const partidosPorDia = useMemo(() => {
    const mapa = new Map<string, PartidoNuestro>();

    partidos.forEach((p) => {
      const nuestro = comoNuestro(p);
      const dia = soloDia(nuestro.cuando);

      if (dia) mapa.set(dia, nuestro);
    });

    return mapa;
  }, [partidos]);

  const playersMap = useMemo(() => {
    const map: Record<string, (typeof players)[number]> = {};

    players.forEach((p) => {
      map[p.id] = p; // búsqueda por ID
      map[p.nombre] = p; // búsqueda por nombre
    });

    return map;
  }, [players]);

  useEffect(() => {
    let cancelled = false;

    /* 20/11/2026 (ronda 5): si lo que se pinta es la copia del aparato, se
       repinta en cuanto llega lo nuevo (la misma lectura que /individual y
       el Dashboard Seguimiento, así las tres dicen lo mismo). */
    traeJson<unknown>("/api/rivals?action=seguimiento", {
      alRenovar: (nuevo) => {
        if (!cancelled && Array.isArray(nuevo)) setTrackingData(nuevo);
      },
    })
      .then((data) => {
        if (cancelled) return;

        setTrackingData(Array.isArray(data) ? data : []);
        setError(Array.isArray(data) ? null : "El seguimiento ha llegado en un formato que no se entiende. Recarga la página y, si sigue, avisa al administrador.");
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setError("No se ha podido cargar el seguimiento. Comprueba la conexión y recarga la página.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const visibleData = useMemo(
    () =>
      playerFilter
        ? trackingData.filter((s) => s.ID_JUGADOR === playerFilter)
        : trackingData,
    [trackingData, playerFilter]
  );

  /** Sesiones agrupadas por día: evita recorrer todo el array en cada celda. */
  const sessionsByDay = useMemo(() => {
    const map = new Map<string, TrackingRecord[]>();
    /* 19/11/2026: la hoja trae algún registro copiado dos veces (mismo jugador,
       día, autor y contenido; sólo cambia el ID). Se pinta una vez. */
    const vistos = new Set<string>();

    visibleData.forEach((session) => {
      const key = recordDateKey(session.FECHA);
      if (!key) return;

      const { ID_REGISTRO: _id, ...resto } = session;
      const huella = JSON.stringify(resto);
      if (vistos.has(huella)) return;
      vistos.add(huella);

      const list = map.get(key);
      if (list) list.push(session);
      else map.set(key, [session]);
    });

    return map;
  }, [visibleData]);

  const sessionDays = useMemo(
    () => [...sessionsByDay.keys()].sort(),
    [sessionsByDay]
  );

  const active = months[currentMonth];

  /* 10/11/2026: lo fechado después de hoy es lo programado: se pinta con su
     estilo y no entra en «hasta hoy». */
  const hoyKey = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;

  /* 17/11/2026 (ronda 19): el MD de cada día de la semana del próximo
     partido («MD-3» el 17/11 frente al partido del 20/11), para programar el
     seguimiento dentro del microciclo. */
  const proximoPartidoKey = useMemo(
    () => [...partidosPorDia.keys()].filter((k) => k >= hoyKey).sort()[0] ?? null,
    [partidosPorDia, hoyKey],
  );
  const mdDe = (key: string) => {
    if (!proximoPartidoKey || key < hoyKey || key > proximoPartidoKey) return null;
    const d = Math.round((Date.parse(`${proximoPartidoKey}T12:00:00Z`) - Date.parse(`${key}T12:00:00Z`)) / 86_400_000);
    return d >= 0 && d <= 6 ? (d === 0 ? "MD" : `MD-${d}`) : null;
  };

  /* 16/11/2026 (jueces): las cifras sin filtro son de los jugadores de campo
     del Castilla, la misma población que Plantilla y Dashboard Seguimiento;
     los de otros equipos se pintan en la rejilla pero se cuentan aparte. */
  const nuestrosIds = useMemo(
    () => new Set(players.filter((p) => p.esCastilla).map((p) => p.id)),
    [players],
  );

  const monthStats = useMemo(() => {
    const hoyClave = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
    const base = playerFilter ? visibleData : visibleData.filter((s) => nuestrosIds.has(s.ID_JUGADOR));
    const deFueraEnMes = playerFilter
      ? 0
      : visibleData.filter((s) => {
          const key = recordDateKey(s.FECHA);
          if (!key || key > hoyClave || nuestrosIds.has(s.ID_JUGADOR)) return false;
          const d = parseDateKey(key);
          return d.getMonth() === active.month && d.getFullYear() === active.year;
        }).length;
    const inMonth = base.filter((s) => {
      const key = recordDateKey(s.FECHA);
      if (!key || key > hoyClave) return false;

      const d = parseDateKey(key);
      return d.getMonth() === active.month && d.getFullYear() === active.year;
    });

    /* La referencia: el mes anterior hasta el mismo día (si es el mes en
       curso) o entero, para que el número tenga con qué compararse. */
    const enCurso = active.month === hoy.getMonth() && active.year === hoy.getFullYear();
    const mesPrevio = active.month === 0 ? 11 : active.month - 1;
    const anioPrevio = active.month === 0 ? active.year - 1 : active.year;
    const anterior = base.filter((s) => {
      const key = recordDateKey(s.FECHA);
      if (!key) return false;

      const d = parseDateKey(key);
      return d.getMonth() === mesPrevio && d.getFullYear() === anioPrevio && (!enCurso || d.getDate() <= hoy.getDate());
    }).length;
    const programados = base.filter((s) => {
      const key = recordDateKey(s.FECHA);

      return Boolean(key) && (key as string) > hoyClave;
    }).length;

    const ids = new Set(inMonth.map((s) => s.ID_JUGADOR));
    const jugadores = ids.size;
    const castillaConSeguimiento = players.filter((p) => p.esCastilla && ids.has(p.id)).length;

    const porTipo = Object.fromEntries(
      TIPOS.map((tipo) => [tipo, inMonth.filter((s) => strategyKey(s.ESTRATEGIA) === tipo).length]),
    ) as Record<StrategyKey, number>;

    return { total: inMonth.length, jugadores, castillaConSeguimiento, porTipo, anterior, enCurso, mesPrevio, programados, deFueraEnMes };
  }, [visibleData, active, players, hoy, playerFilter, nuestrosIds]);

  const castillaTotal = nuestrosIds.size;

  /* 07/11/2026: la temporada con su población dicha: los del Castilla y,
     aparte, los de fuera (la hoja también apunta a jugadores de otros equipos).
     16/11/2026: hasta hoy y con fecha, como el Dashboard Seguimiento (lo
     programado después de hoy no cuenta), para que las dos den lo mismo. */
  const temporadaCastilla = useMemo(() => {
    return trackingData.filter((s) => {
      const key = recordDateKey(s.FECHA);

      return nuestrosIds.has(s.ID_JUGADOR) && Boolean(key) && (key as string) <= hoyKey;
    }).length;
  }, [trackingData, nuestrosIds, hoyKey]);

  const temporadaFuera = useMemo(
    () =>
      trackingData.filter((s) => {
        const key = recordDateKey(s.FECHA);

        return !nuestrosIds.has(s.ID_JUGADOR) && Boolean(key) && (key as string) <= hoyKey;
      }).length,
    [trackingData, nuestrosIds, hoyKey],
  );

  /* Las últimas 8 semanas (lunes a domingo) de los de campo del Castilla,
     con la media de las cerradas como referencia (16/11/2026). */
  const semanas = useMemo(() => {
    const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7));

    const clave = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const lista: { desde: string; etiqueta: string; n: number; enCurso: boolean }[] = [];

    for (let i = 7; i >= 0; i--) {
      const ini = new Date(lunes);
      ini.setDate(ini.getDate() - i * 7);
      const fin = new Date(ini);
      fin.setDate(fin.getDate() + 6);
      const a = clave(ini);
      const b = clave(fin);

      lista.push({
        desde: a,
        etiqueta: `${ini.getDate()}/${ini.getMonth() + 1}`,
        n: trackingData.filter((s) => {
          const key = recordDateKey(s.FECHA);
          return nuestrosIds.has(s.ID_JUGADOR) && Boolean(key) && (key as string) >= a && (key as string) <= b && (key as string) <= hoyKey;
        }).length,
        enCurso: i === 0,
      });
    }

    const cerradas = lista.filter((s) => !s.enCurso);
    const media = cerradas.length ? cerradas.reduce((x, s) => x + s.n, 0) / cerradas.length : 0;

    return { lista, media, max: Math.max(1, ...lista.map((s) => s.n)) };
  }, [trackingData, nuestrosIds, hoy, hoyKey]);

  /* 07/11/2026: la leyenda con los tipos que hay en TODA la hoja (con el
     filtro de jugador), no sólo en el mes: la rejilla enseña también días
     del mes de al lado y una «Charla» del 29/10 se quedaba sin leyenda. */
  const legend = useMemo<CalendarLegendItem[]>(() => {
    const hay = new Set(visibleData.map((s) => strategyKey(s.ESTRATEGIA)));
    /* 28/11/2026 (fútbol, estilo): la cifra de cada tipo con la MISMA
       población que el resto de la pantalla y el Dashboard Seguimiento: sin
       filtro, los de campo del Castilla y hasta hoy (antes sumaba toda la
       hoja, con los de otros equipos y lo programado: 510 frente a 381). */
    const base = visibleData.filter((s) => {
      const key = recordDateKey(s.FECHA);
      return Boolean(key) && (key as string) <= hoyKey && (playerFilter ? true : nuestrosIds.has(s.ID_JUGADOR));
    });

    /* 27/11/2026 (análisis, ronda 10): cada tipo con cuántos registros son. */
    return TIPOS.filter((tipo) => hay.has(tipo)).map((tipo) => {
      const n = base.filter((s) => strategyKey(s.ESTRATEGIA) === tipo).length;
      return { label: n > 0 ? `${STRATEGY_STYLES[tipo].label} · ${n}` : STRATEGY_STYLES[tipo].label, color: STRATEGY_STYLES[tipo].dot };
    });
  }, [visibleData, hoyKey, playerFilter, nuestrosIds]);

  /* 28/11/2026 (análisis y marketing, estilo): qué son las iniciales de cada
     tarjeta («JM») y la barra de colores bajo los días llenos. */
  const autores = useMemo(() => {
    const mapa = new Map<string, string>();
    visibleData.forEach((s) => {
      const quien = s.QUIEN?.trim();
      if (!quien) return;
      const ini = quien.split(/\s+/).slice(0, 2).map((w) => w.charAt(0)).join("").toUpperCase();
      if (ini && !mapa.has(ini)) mapa.set(ini, quien);
    });
    return [...mapa.entries()].sort((a, b) => a[0].localeCompare(b[0], "es"));
  }, [visibleData]);

  /* Jugadores de campo del Castilla sin ningún seguimiento en los últimos 14
     días: lo que se pregunta el lunes. Sale de la misma hoja, sin filtro de
     jugador (con uno elegido la pregunta no tiene sentido). */
  /* 30/10/2026: la regla compartida de lib/seguimiento (la misma que
     /individual y /individual_proc): 14 días que acaban hoy, hoy incluido.
     Antes se comparaba con la hora del momento y un registro de hoy, fechado
     a mediodía, no contaba por la mañana. */
  const sinSeguimiento = useMemo(() => {
    if (loading || error || crudoTrackingData.length === 0) return [];

    /* 07/11/2026: con los días desde su último seguimiento, de más a menos;
       quien no tiene ninguno va primero. */
    const ultimo = new Map<string, string>();

    trackingData.forEach((s) => {
      const clave = recordDateKey(s.FECHA);

      if (!clave) return;

      const previa = ultimo.get(s.ID_JUGADOR);

      if (!previa || clave > previa) ultimo.set(s.ID_JUGADOR, clave);
    });

    const hoyMedianoche = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());

    return sinSeguimientoReciente(trackingData, players, hoy, (fecha) => recordDateKey(fecha))
      .map((p) => {
        const clave = ultimo.get(p.id);
        const dias = clave
          ? Math.round((hoyMedianoche.getTime() - parseDateKey(clave).getTime()) / 86_400_000)
          : null;

        return { id: p.id, nombre: nombreVisible(p.nombre), dias };
      })
      .sort((a, b) => (b.dias ?? Infinity) - (a.dias ?? Infinity));
  }, [players, trackingData, crudoTrackingData, loading, error, hoy]);

  /* 05/12/2026 (análisis y marketing): la agenda como primera lectura; sólo
     los días con algo (registros, partido o MD); pulsar uno abre el día. */
  /* 27/12/2026 (fútbol: «hoy, domingo MD-6, no queda ni un día por delante»): de
     hoy al día del próximo partido (como mucho 14 días; sin partido, 7), y los 7
     días anteriores, resumidos en una línea. */
  const agenda = useMemo(() => {
    const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 12);
    const claveDe = (f: Date) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
    const diaDe = (d: number) => {
      const f = new Date(base.getFullYear(), base.getMonth(), base.getDate() + d, 12);
      const key = claveDe(f);
      return { key, fecha: f, registros: sessionsByDay.get(key) ?? [], partido: partidosPorDia.get(key) };
    };
    let hasta = 6;
    for (let d = 0; d <= 13; d += 1) {
      if (partidosPorDia.has(claveDe(new Date(base.getFullYear(), base.getMonth(), base.getDate() + d, 12)))) {
        hasta = d;
        break;
      }
    }
    const dias: { key: string; fecha: Date; registros: TrackingRecord[]; partido?: PartidoNuestro }[] = [];
    for (let d = 0; d <= hasta; d += 1) dias.push(diaDe(d));
    const previos: typeof dias = [];
    for (let d = -7; d < 0; d += 1) previos.push(diaDe(d));
    return { dias, previos };
  }, [hoy, sessionsByDay, partidosPorDia]);

  const selectedDate = selectedKey ? parseDateKey(selectedKey) : null;
  const selectedSessions = selectedKey ? sessionsByDay.get(selectedKey) ?? [] : [];
  const selectedIndex = selectedKey ? sessionDays.indexOf(selectedKey) : -1;

  /** Salta al día con seguimientos anterior/siguiente y sincroniza el mes. */
  const goToDay = useCallback(
    (index: number) => {
      const key = sessionDays[index];
      if (!key) return;

      const date = parseDateKey(key);
      const monthIdx = months.findIndex(
        (m) => m.month === date.getMonth() && m.year === date.getFullYear()
      );

      if (monthIdx !== -1) setCurrentMonth(monthIdx);
      setSelectedKey(key);
    },
    [sessionDays, months]
  );

  /* 27/11/2026 (marketing, ronda 11): lo que estrecha el selector de jugador. */
  const [buscaJugador, setBuscaJugador] = useState("");
  const casaBusca = (nombre: string) => {
    const q = sinAcentos(buscaJugador);
    return !q || sinAcentos(nombreVisible(nombre)).includes(q);
  };

  /* 27/12/2026 (análisis y marketing): con un solo tipo en el mes, una barra llena no dice nada. */
  const tiposDelMes = TIPOS.filter((tipo) => monthStats.porTipo[tipo] > 0);
  const unTipo = tiposDelMes.length === 1 ? tiposDelMes[0] : null;

  const openPlayer = (id: string) => {
    setSelectedKey(null);
    router.push(hrefJugador("ficha", { id, nombre: "" }));
  };

  return (
    <CalendarShell
      /* 27/11/2026 (fútbol, ronda 9): en el móvil abre en la semana de hoy. */
      abreEnLaSemana
      /* 06/12/2026 (marketing): la agenda arriba y el mes, plegado. */
      mesPlegado="Ver el mes entero"
      eyebrow="RMCF CASTILLA · INDIVIDUAL"
      title="Calendario de seguimiento"
      months={months}
      monthIndex={currentMonth}
      onMonthChange={setCurrentMonth}
      loading={loading}
      keyboardEnabled={!selectedKey}
      legend={legend}
      legendTitle={playerFilter ? "Temporada hasta hoy" : castillaTotal ? `Temporada hasta hoy · ${castillaTotal} de campo` : "Temporada hasta hoy · de campo"}
      legendNote={
        <>
          {/* 06/12/2026 (marketing): las iniciales, tras un «?» plegable. */}
          {autores.length > 0 && (
            <details className="mr-3 inline-block align-middle">
              <summary className="inline-flex cursor-pointer select-none items-center gap-1 font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)]">
                <span aria-hidden className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#C8A96B]/50 text-[11px] font-bold">?</span>
                Quién registra (iniciales)
              </summary>
              <ul className="mt-1.5 grid gap-x-4 gap-y-0.5 text-xs text-white/70 sm:grid-cols-2">
                {autores.map(([ini, quien]) => (
                  <li key={ini}><span className="font-bold text-white">{ini}</span> {quien}</li>
                ))}
              </ul>
            </details>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="inline-flex h-1.5 w-8 overflow-hidden rounded-full">
              <span className={`w-1/2 ${STRATEGY_STYLES.CAMPO.dot}`} />
              <span className={`w-1/4 ${STRATEGY_STYLES.VIDEO.dot}`} />
              <span className={`w-1/4 ${STRATEGY_STYLES.CHARLA.dot}`} />
            </span>
            bajo un día lleno: su reparto por tipo
          </span>
        </>
      }
      statsColumnas={!playerFilter && semanas.lista.some((s) => s.n > 0) ? (tiposDelMes.length > 1 ? 5 : 4) : tiposDelMes.length > 1 ? 3 : 4}
      franja={
        <>
        {/* La alerta va ENCIMA del calendario (26/10/2026): al final de la
           página quedaba fuera de la vista y es lo que se pregunta el lunes.
           Cada nombre lleva a su ficha. */}
        {!playerFilter && sinSeguimiento.length > 0 ? (
          /* 27/12/2026 (fútbol: «una caja gris hecha a mano, distinta de las demás»): el Bloque del kit. */
          <Bloque
            titulo="A quién toca seguir"
            frase={
              <>
                <span className="font-mono tabular-nums">{sinSeguimiento.length}</span> sin seguimiento en {DIAS_SIN_SEGUIMIENTO} días
              </>
            }
            info={`Jugadores de campo del Castilla (sin porteros) sin ningún registro de seguimiento en los últimos ${DIAS_SIN_SEGUIMIENTO} días. Aquí, los 6 que más días llevan; cada nombre abre su ficha y «Registrar» abre el formulario con él ya elegido. La lista entera, en Seguimiento.`}
            className="text-sm text-white/80"
          >
            {/* 10/11/2026: el mismo bloque que /individual: un chip por jugador con sus días, que abre su ficha.
                01/12/2026 (S23): una fila por jugador (dos columnas desde sm). */}
            <ul role="status" className="grid min-w-0 gap-1.5 text-xs sm:grid-cols-2">
              {/* 14/12/2026 (2.ª vuelta, análisis: la lista repetía la de Plantilla y el Cuadro):
                  los 6 que más llevan; el resto, en Seguimiento. */}
              {sinSeguimiento.slice(0, 6).map((j) => (
                <li
                  key={j.id}
                  className="flex min-w-0 items-center gap-2 rounded-xl border border-[#C8A96B]/40 bg-white/[0.04] py-0.5 pl-2.5 pr-0.5"
                >
                  {/* 14/12/2026 (2.ª vuelta, marketing): el nombre, a la vista como enlace a su ficha. */}
                  <NombreJugador jugador={{ id: j.id, nombre: j.nombre }} className="min-w-0 flex-1 truncate font-semibold underline decoration-[#C8A96B]/60">
                    {j.nombre} ›
                  </NombreJugador>
                  <Pastilla color={j.dias == null || j.dias >= 2 * DIAS_SIN_SEGUIMIENTO ? ESTADO.mal : ESTADO.alto}>
                    <span className="font-mono tabular-nums">{j.dias == null ? "ningún registro" : `${j.dias} días`}</span>
                  </Pastilla>
                  <Link
                    /* 14/12/2026 (2.ª vuelta, análisis): el formulario sale con él elegido y con «← Volver al calendario». */
                    href={`${hrefJugador("registrar", { id: j.id, nombre: j.nombre })}&volver=/calendar`}
                    aria-label={`Registrar seguimiento de ${j.nombre}`}
                    title={`Registrar seguimiento de ${j.nombre}, con él ya elegido`}
                    className="inline-flex h-7 shrink-0 items-center justify-center gap-0.5 rounded-full border border-[#C8A96B]/50 bg-[#C8A96B]/15 px-2 font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] transition hover:bg-[#C8A96B]/25 sm:h-6"
                  >
                    {/* 10/12/2026 (marketing): con su rótulo, como en Plantilla; el «+» solo no se entendía. */}
                    <Plus size={12} aria-hidden />
                    Registrar
                  </Link>
                </li>
              ))}
              <li className="sm:col-span-2">
                <Link href="/individual_proc" className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">
                  {sinSeguimiento.length > 6 ? `y ${sinSeguimiento.length - 6} más: ` : ""}ver los {castillaTotal || "de campo"} en Seguimiento →
                </Link>
              </li>
            </ul>
          </Bloque>
        ) : null}

        {/* 05/12/2026 (análisis y marketing): la agenda, antes que la rejilla del mes. */}
        {!loading && !error && (
          <section aria-label="Agenda hasta el próximo partido" className={`${!playerFilter && sinSeguimiento.length > 0 ? "mt-3 " : ""}rounded-xl border border-white/10 bg-white/[0.03] px-3 py-3 sm:px-4`}>
            {/* 17/12/2026 (estilo visual común): titular de una línea con la cifra; «cómo leer» y la base, al ⓘ. */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Agenda</h2>
              <InfoTip etiqueta="Cómo leer el calendario">
                {playerFilter && playersMap[playerFilter] ? `Sólo ${nombreVisible(playersMap[playerFilter].nombre)}` : "Todos los registros (sin porteros)"}; el mes entero, plegado debajo. Esta agenda: de hoy al día del próximo partido (sin partido en 14 días, los próximos 7) y, encima, los 7 días anteriores resumidos en una línea; cada día, un punto por registro del color de su tipo (oro, campo; tinta, vídeo; tinta clara, charla) y, si lo hay, el partido (⚽: jugado, abre su análisis; por jugar, el rival). Pulsa un día para abrir sus registros. Hoy va recuadrado en oro y lo que está por venir, con borde a trazos. Mientras haya jugadores con más de 14 días sin seguimiento, cada día libre hasta el MD-1 lleva, a trazos, una propuesta de a quién seguir (los que más días llevan; uno por día, dos si no llegan los días): es una propuesta, no un registro. En el mes, la franja de color de cada tarjeta y su segundo renglón dicen el tipo; a su derecha, las iniciales de quién lo hizo y «×2» si el mismo jugador tiene dos registros del mismo tipo ese día. Con 5 registros o más, el día enseña cuántos hay de cada tipo. El día de partido lleva su rival y su resultado, y el MD de hoy abre la semana en Microciclos. Pulsar una tarjeta abre la ficha del jugador.
              </InfoTip>
            </div>
            {(() => {
              const fin = agenda.dias[agenda.dias.length - 1];
              const partido = fin?.partido && fin.key >= hoyKey ? fin.partido : null;
              const faltan = agenda.dias.length - 1;
              const pendientes = !playerFilter ? sinSeguimiento.length : 0;
              return (
                /* 27/12/2026 (marketing): titular sobre el partido y la tarea, con enlace a la semana y al rival. */
                <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-base font-semibold text-white">
                    {partido
                      ? faltan === 0
                        ? `Hoy, ${partido.rival}`
                        : `Faltan ${faltan} ${faltan === 1 ? "día" : "días"} para ${partido.rival}`
                      : "Próximos 7 días"}
                    {pendientes > 0 ? `: ${pendientes} ${pendientes === 1 ? "jugador" : "jugadores"} sin seguimiento` : ""}
                  </span>
                  <span className="flex flex-wrap gap-x-3 text-xs font-semibold">
                    <Link href="/microcycles" className="text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">La semana en Microciclos →</Link>
                    {partido && (
                      <Link href={`/rivals?equipo=${encodeURIComponent(partido.rival)}`} className="text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">
                        {partido.rival} →
                      </Link>
                    )}
                  </span>
                </p>
              );
            })()}
            {(() => {
              /* 27/12/2026 (fútbol): sin umbral; uno por día de trabajo hasta el MD-1 (dos si no
                 llegan los días) mientras haya alguien con más de 14 días sin seguimiento. */
              const libres = agenda.dias.filter((d) => d.key >= hoyKey && !d.partido && d.registros.length === 0);
              const propuesta = new Map<string, { id: string; nombre: string; dias: number | null }[]>();
              if (!playerFilter && libres.length > 0 && sinSeguimiento.length > 0) {
                const porDia = sinSeguimiento.length > libres.length ? 2 : 1;
                libres.forEach((d, i) => {
                  const suyos = sinSeguimiento.slice(i * porDia, i * porDia + porDia);
                  if (suyos.length) propuesta.set(d.key, suyos);
                });
              }
              const previosN = agenda.previos.reduce((n, d) => n + d.registros.length, 0);
              const previosTipos = TIPOS.map((t) => ({ t, n: agenda.previos.reduce((a, d) => a + d.registros.filter((x) => strategyKey(x.ESTRATEGIA) === t).length, 0) })).filter((x) => x.n > 0);
              const partidosPrevios = agenda.previos.filter((d) => d.partido);
              return (
                <div className="mt-2 space-y-2">
                  {/* Los 7 días anteriores, en una línea. */}
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/65">
                    <span>
                      <span className="font-semibold text-white/80">Últimos 7 días:</span>{" "}
                      <span className="font-mono tabular-nums">{previosN}</span> {previosN === 1 ? "registro" : "registros"}
                      {previosTipos.length ? ` (${previosTipos.map((x) => `${STRATEGY_STYLES[x.t].label.toLowerCase()} ${x.n}`).join(", ")})` : ""}
                    </span>
                    {partidosPrevios.map((d) => (
                      <Link
                        key={d.key}
                        href={d.partido!.jugado ? urlPostDelPartido(soloDia(d.partido!.cuando), d.partido!.rival) : `/rivals?equipo=${encodeURIComponent(d.partido!.rival)}`}
                        className="font-semibold text-white/80 underline decoration-[#C8A96B]/60 underline-offset-2 hover:text-white"
                      >
                        ⚽ {d.fecha.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" })} · {rotuloPartido(d.partido!)}{d.partido!.jugado ? " · análisis →" : " →"}
                      </Link>
                    ))}
                  </p>
                  <ul className="grid grid-cols-7 items-start gap-1 max-sm:-mx-1 max-sm:overflow-x-auto">
                    {agenda.dias.map((d) => {
                      const esHoy = d.key === hoyKey;
                      const futuro = d.key > hoyKey;
                      const md = mdDe(d.key);
                      const prop = propuesta.get(d.key) ?? [];
                      const vacia = d.registros.length === 0 && !d.partido && prop.length === 0;
                      return (
                        <li key={d.key} className="min-w-[44px]">
                          <div
                            className={cn(
                              /* 27/12/2026 (marketing): las casillas vacías, a la mitad de alto. */
                              "flex min-w-0 flex-col gap-1 rounded-lg border bg-[#11161D] px-1.5 py-1.5 text-xs",
                              vacia ? "min-h-[44px]" : "min-h-[86px]",
                              esHoy ? "border-[#C8A96B] ring-1 ring-[#C8A96B]/70" : "border-white/10",
                              futuro && !esHoy && "border-dashed",
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedKey(d.key)}
                              className="text-left font-bold capitalize leading-tight text-white underline-offset-2 hover:underline"
                              title="Abrir el día con todos sus registros"
                            >
                              {d.fecha.toLocaleDateString("es-ES", { weekday: "short" }).replace(".", "")}
                              <span className="ml-1 font-normal tabular-nums text-white/60 max-sm:ml-0 max-sm:block">{d.fecha.getDate()}</span>
                            </button>
                            {md && (
                              <span className="w-fit whitespace-nowrap rounded-full border border-white/15 bg-white/[0.05] px-1 font-mono text-[10px] font-bold text-white/85">
                                {md}
                              </span>
                            )}
                            {d.registros.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setSelectedKey(d.key)}
                                className="flex min-w-0 flex-wrap items-center gap-0.5"
                                title={`${d.registros.length} ${d.registros.length === 1 ? "registro" : "registros"}${futuro ? " programados" : ""}: ${TIPOS.map((t) => ({ t, n: d.registros.filter((x) => strategyKey(x.ESTRATEGIA) === t).length })).filter((x) => x.n > 0).map((x) => `${STRATEGY_STYLES[x.t].label} ${x.n}`).join(", ")}`}
                              >
                                {d.registros.slice(0, 6).map((x, i) => (
                                  <span key={i} aria-hidden className={cn("h-2 w-2 rounded-full", STRATEGY_STYLES[strategyKey(x.ESTRATEGIA)].dot)} />
                                ))}
                                <span className="ml-0.5 font-semibold tabular-nums text-white">{d.registros.length}</span>
                              </button>
                            )}
                            {d.partido && (
                              <Link
                                href={d.partido.jugado ? urlPostDelPartido(soloDia(d.partido.cuando), d.partido.rival) : `/rivals?equipo=${encodeURIComponent(d.partido.rival)}`}
                                title={`${rotuloPartido(d.partido)} · ${d.partido.jugado ? "análisis del partido" : "el rival"}`}
                                /* 17/12/2026 (fútbol: «análi/sis →» partido en el móvil): en la celda, sólo el icono con punto (la palabra, desde sm); en tinta, no en violeta. */
                                className="inline-flex min-w-0 items-center gap-1 font-semibold leading-tight text-white/85 underline-offset-2 hover:underline"
                              >
                                <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C8A96B]" />⚽<span className="max-sm:sr-only">{d.partido.jugado ? "análisis" : "rival"}</span>
                              </Link>
                            )}
                            {prop.map((pr) => (
                              <Link
                                key={pr.id}
                                href={`${hrefJugador("registrar", { id: pr.id, nombre: pr.nombre })}&volver=/calendar`}
                                title={`Propuesta: seguir a ${pr.nombre} este día (${pr.dias == null ? "ningún registro" : `${pr.dias} días sin seguimiento`}). Abre el formulario con él elegido.`}
                                className="min-w-0 rounded border border-dashed border-[#C8A96B]/50 px-1 leading-tight text-[color:var(--rmcf-gold-ink,#C8A96B)] [overflow-wrap:anywhere] hover:bg-[#C8A96B]/10"
                              >
                                {pr.nombre.split(" ")[0]}
                              </Link>
                            ))}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  {propuesta.size > 0 && (
                    <p className="text-xs text-white/65">
                      A trazos, la propuesta de a quién seguir cada día hasta el partido: los que más días llevan sin seguimiento.
                    </p>
                  )}
                  {/* Debajo, en el móvil, el partido con su rótulo entero (en la casilla no cabe). */}
                  <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    {agenda.dias.filter((d) => d.partido).map((d) => (
                      <li key={d.key}>
                        <Link
                          href={d.partido!.jugado ? urlPostDelPartido(soloDia(d.partido!.cuando), d.partido!.rival) : `/rivals?equipo=${encodeURIComponent(d.partido!.rival)}`}
                          className="font-semibold text-white/85 underline decoration-[#C8A96B]/60 underline-offset-2 hover:text-white"
                        >
                          ⚽ {d.fecha.toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "2-digit" })} · {rotuloPartido(d.partido!)} · {d.partido!.jugado ? "análisis del partido" : "el rival"} →
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}
          </section>
        )}
        </>
      }
      stats={
        <>
          {/* 30/10/2026: el mes y la temporada en la misma tarjeta, cada
              cifra con su periodo, para no cruzar bases. */}
          {/* 17/12/2026 (estilo visual común, fútbol y marketing): las dos cifras del mes como Heroe del kit:
              seguimientos con su cambio frente al mes anterior al mismo día y jugadores con un anillo
              (x de los de campo); las bases, al ⓘ. Mismas cifras y mismas bases que antes. */}
          {(() => {
            const mes = MONTHS[monthStats.mesPrevio].toLowerCase();
            const referencia = monthStats.enCurso ? `${mes} al mismo día` : mes;
            const detalle = `Jugadores de campo del Castilla, sin porteros${castillaTotal > 0 ? ` (${castillaTotal})` : ""}${
              monthStats.programados > 0 ? ` · ${monthStats.programados} programado${monthStats.programados === 1 ? "" : "s"} después de hoy, aparte` : ""
            } · temporada 26/27: ${temporadaCastilla} registros${
              temporadaFuera > 0 || monthStats.deFueraEnMes > 0
                ? ` · otros equipos (RMC, juvenil y demás licencias que entrenan con nosotros), aparte: ${monthStats.deFueraEnMes} este mes, ${temporadaFuera} en la temporada`
                : ""
            }.`;
            return (
              /* 27/12/2026 (los tres jueces: el cambio salía dos veces, −83 % y −52): una sola comparación,
                 sin pie; con un solo tipo en el mes, el pie lo dice y la tarjeta «Por tipo» no sale. */
              <Heroe
                etiqueta={`Registros · ${MONTHS[active.month].toLowerCase()}`}
                valor={monthStats.total}
                delta={
                  playerFilter ? undefined : monthStats.anterior > 0 ? (
                    <Delta pct={((monthStats.total - monthStats.anterior) / monthStats.anterior) * 100} sentido="mas" sufijo={` · ${monthStats.anterior} en ${referencia}`} />
                  ) : (
                    <span className="text-[11px] text-white/55">{`${referencia}: ${monthStats.anterior}`}</span>
                  )
                }
                info={playerFilter ? undefined : detalle}
                pie={unTipo ? `${monthStats.total === 1 ? "De" : `Los ${monthStats.total}, de`} ${STRATEGY_STYLES[unTipo].label.toLowerCase()}` : undefined}
              />
            );
          })()}
          <Heroe
            etiqueta={`Jugadores · ${MONTHS[active.month].toLowerCase()}`}
            valor={playerFilter ? monthStats.jugadores : monthStats.castillaConSeguimiento}
            unidad={!playerFilter && castillaTotal > 0 ? `de ${castillaTotal}` : undefined}
            delta={
              !playerFilter && castillaTotal > 0 ? (
                <Anillo
                  pct={(monthStats.castillaConSeguimiento / castillaTotal) * 100}
                  color={ORO_CP}
                  tam={44}
                  grosor={5}
                  dentro={<span className="text-[10px]">{Math.round((monthStats.castillaConSeguimiento / castillaTotal) * 100)}%</span>}
                  etiqueta={`${monthStats.castillaConSeguimiento} de ${castillaTotal} con algún registro este mes`}
                />
              ) : undefined
            }
            info={
              !playerFilter && castillaTotal > 0
                ? `De los ${castillaTotal} jugadores de campo del Castilla (sin porteros), con algún registro este mes${
                    monthStats.jugadores > monthStats.castillaConSeguimiento ? `; además, ${monthStats.jugadores - monthStats.castillaConSeguimiento} de otros equipos` : ""
                  }.`
                : undefined
            }
          />
          {!playerFilter && semanas.lista.some((s) => s.n > 0) && (
            <CalendarStat
              label="Por semana · últimas 8"
              /* 27/11/2026 (ronda 10, análisis y marketing): a doble ancho, con la
                 cifra de cada barra, su semana debajo y la media rotulada. */
              className="col-span-2"
              value={
                <span className="mt-1 block text-[11px] font-normal">
                  <span className="relative block h-24">
                    <span className="absolute inset-0 flex items-end gap-1.5">
                      {semanas.lista.map((s) => (
                        <span key={s.desde} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
                          <span className="tabular-nums leading-none text-white/75">{s.n}</span>
                          <span
                            title={`Semana del ${s.etiqueta}: ${s.n}${s.enCurso ? " (en curso)" : ""}`}
                            className={`mt-0.5 block w-full rounded-t ${s.enCurso ? "" : "bg-[#C8A96B]"}`}
                            /* 17/11/2026 (ronda 20, jueces): la semana en curso, con trama
                               (rayas) y no como una completa más. */
                            style={{
                              height: `${Math.max(3, (s.n / semanas.max) * 78)}%`,
                              background: s.enCurso
                                ? "repeating-linear-gradient(135deg, #C8A96B 0 3px, rgb(200 169 107 / .28) 3px 6px)"
                                : undefined,
                            }}
                          />
                        </span>
                      ))}
                    </span>
                    <span aria-hidden className="pointer-events-none absolute inset-x-0" style={{ bottom: `${(semanas.media / semanas.max) * 78}%` }}>
                      <span className="block border-t border-dashed" style={{ borderColor: "rgb(var(--rmcf-ink-rgb) / 0.55)" }} />
                      <span className="absolute -top-4 right-0 rounded bg-[#11161D] px-1 tabular-nums text-white/75">
                        media {semanas.media.toFixed(1).replace(".", ",")} · sin la parcial
                      </span>
                    </span>
                  </span>
                  <span aria-hidden className="mt-1 flex gap-1.5 text-white/55">
                    {semanas.lista.map((s) => (
                      <span key={s.desde} title={s.enCurso ? `Semana del ${s.etiqueta}, en curso: parcial, no entra en la media` : undefined} className="min-w-0 flex-1 truncate text-center tabular-nums">
                        {s.enCurso ? "parcial" : s.etiqueta}
                      </span>
                    ))}
                  </span>
                  <span className="sr-only">
                    {semanas.lista.map((s) => `${s.etiqueta}: ${s.n}`).join(", ")}
                  </span>
                </span>
              }
              /* 20/11/2026 (ronda 5, análisis): la semana en curso, con su cifra y aparte de la media. */
              /* 14/12/2026 (2.ª vuelta, marketing: tres líneas de letra diminuta): una línea y la explicación tras un «?». */
              hint={
                <>
                  {`${semanas.lista[semanas.lista.length - 2]?.n ?? 0} la semana pasada · media ${semanas.media.toFixed(1).replace(".", ",")}`}{" "}
                  {/* 17/12/2026 (estilo visual común): la explicación, al ⓘ del kit. */}
                  <InfoTip etiqueta="Cómo se lee el gráfico por semana">
                    {`Registros por semana de los ${castillaTotal} de campo del Castilla. La raya es la media de las 7 semanas cerradas. La semana en curso va aparte y rayada (${semanas.lista[semanas.lista.length - 1]?.n ?? 0} hasta hoy, día ${((hoy.getDay() + 6) % 7) + 1} de 7) y no entra en la media.`}
                  </InfoTip>
                </>
              }
            />
          )}
          {/* 01/12/2026 (S23): sin registros con tipo en el mes, la tarjeta no sale (quedaba el título solo). */}
          {tiposDelMes.length > 1 && (
          <CalendarStat
            label="Por tipo"
            className={!playerFilter && semanas.lista.some((s) => s.n > 0) ? "max-lg:col-span-2" : ""}
            hint={!playerFilter && castillaTotal > 0 ? `registros del mes de los ${castillaTotal} de campo del Castilla (sin porteros)` : undefined}
            value={
              /* 10/12/2026 (marketing): con un solo tipo en el mes, una frase con su base.
                 14/12/2026 (análisis y fútbol): «Todos en vídeo: 6 de 6» no aportaba; ahora
                 el reparto de los tres tipos siempre (el que no tiene, a 0 y en gris) y,
                 con menos de 10 registros en el mes, «tendencia». */
              (() => {
                const total = TIPOS.reduce((a, tipo) => a + monthStats.porTipo[tipo], 0);
                /* 17/12/2026 (análisis: «Campo 0 · Charla 0 parece hueco»): sólo los tipos con registros; el resto se nombra en el globo de la barra. */
                const visibles = TIPOS.filter((tipo) => monthStats.porTipo[tipo] > 0);
                return (
                  <span className="mt-1 block min-w-0">
                    {/* 14/12/2026 (2.ª vuelta, marketing: «Cam… 0 · Vídeo 6 · Cha… 0» cortaba los
                        nombres): una barra apilada y, debajo, cada tipo con su nombre entero. */}
                    {total > 0 && (
                      <span className="flex h-3 w-full overflow-hidden rounded-full bg-white/10" role="img" aria-label={visibles.map((t) => `${STRATEGY_STYLES[t].label} ${monthStats.porTipo[t]}`).join(", ")}>
                        {visibles.filter((t) => monthStats.porTipo[t] > 0).map((t) => (
                          <span key={t} className={STRATEGY_STYLES[t].dot} style={{ width: `${(monthStats.porTipo[t] / total) * 100}%` }} />
                        ))}
                      </span>
                    )}
                    <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] font-medium">
                      {visibles.map((tipo) => {
                        const n = monthStats.porTipo[tipo];
                        return (
                          <span key={tipo} className={cn("inline-flex items-center gap-1.5 whitespace-nowrap", n === 0 && "opacity-50")}>
                            <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", STRATEGY_STYLES[tipo].dot)} />
                            <span className="text-white/70">{STRATEGY_STYLES[tipo].label}</span>
                            <span className="font-mono tabular-nums">{n}</span>
                          </span>
                        );
                      })}
                    </span>
                    {total < 10 && <span className="mt-1 block"><Pastilla color={ESTADO.neutro} titulo={`${total} registros en el mes: muestra pequeña`}>tendencia · {total} en el mes</Pastilla></span>}
                    {/* 14/12/2026 (2.ª vuelta, análisis): la vista por tipo entera, a un toque. */}
                    <Link href="/individual_proc#estrategias" className="mt-1 block text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">
                      Por tipo, toda la temporada →
                    </Link>
                  </span>
                );
              })()
            }
          />
          )}
        </>
      }
      toolbar={
        /* También en el móvil (19/10/2026): con `hidden md:block` no se
           podía filtrar por jugador desde el teléfono. */
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="relative min-w-0">
            <Users
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#C8A96B]"
            />

            <select
              value={playerFilter}
              onChange={(e) => setPlayerFilter(e.target.value)}
              aria-label="Filtrar por jugador"
              title="Filtrar por jugador"
              className="max-w-[230px] rounded-xl border border-white/10 bg-[#11161D] py-2 pl-9 pr-3 text-sm outline-none transition hover:border-[#C8A96B] focus:border-[#C8A96B]"
            >
              {/* 16/11/2026: lo que de verdad enseña (los porteros llevan su
                  registro aparte); cada grupo por orden alfabético. */}
              <option value="">Todos (sin porteros)</option>

              {/* 30/10/2026: el Castilla primero y los de otros equipos aparte. */}
              {[
                { etiqueta: "Castilla · de campo", lista: players.filter((p) => p.esCastilla && casaBusca(p.nombre)) },
                { etiqueta: "Otros equipos", lista: players.filter((p) => !p.esCastilla && casaBusca(p.nombre)) },
              ]
                .filter((g) => g.lista.length > 0)
                .map((g) => (
                  <optgroup key={g.etiqueta} label={`${g.etiqueta} (${g.lista.length})`}>
                    {g.lista
                      .map((p) => ({ id: p.id, nombre: nombreVisible(p.nombre) }))
                      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nombre}
                        </option>
                      ))}
                  </optgroup>
                ))}
            </select>
          </div>

          {/* 27/11/2026 (marketing, ronda 11): un buscador que estrecha la lista
              del selector (son más de 35 nombres). */}
          <input
            type="search"
            value={buscaJugador}
            onChange={(e) => setBuscaJugador(e.target.value)}
            placeholder="Buscar jugador"
            aria-label="Buscar jugador en la lista"
            className="w-36 min-w-0 rounded-xl border border-white/10 bg-[#11161D] px-3 py-2 text-sm outline-none transition placeholder:text-white/35 hover:border-[#C8A96B] focus:border-[#C8A96B]"
          />

          {playerFilter && playersMap[playerFilter] && (
            <EnlacesJugador
              jugador={{ id: playerFilter, nombre: nombreVisible(playersMap[playerFilter].nombre) }}
              destinos={["ficha", "registrar"]}
            />
          )}
        </div>
      }
      renderDay={({ key }) => {
        const daySessions = sessionsByDay.get(key) ?? [];
        const hasSessions = daySessions.length > 0;
        const partido = partidosPorDia.get(key);

        /* 08/11/2026: el «Toca seguir» de la casilla de hoy repetía la franja
           de arriba (que ya da los días); se deja sólo la franja. */

        /* 16/11/2026 (jueces): el día de partido, marcado con su rival y su
           resultado, para leer el seguimiento contra el microciclo. */
        /* 17/11/2026 (ronda 19): la marca es un enlace: jugado, a su análisis
           post; por jugar, al rival ya elegido (goles, ABP, plan). */
        const marcaPartido = partido ? (
          <Link
            /* 27/11/2026 (ronda 11, los dos jueces): jugado, su post con el partido ya elegido. */
            href={partido.jugado ? urlPostDelPartido(soloDia(partido.cuando), partido.rival) : `/rivals?equipo=${encodeURIComponent(partido.rival)}`}
            onClick={(e) => e.stopPropagation()}
            className="line-clamp-2 break-words rounded-md border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-1.5 py-0.5 text-[11px] font-semibold leading-tight text-white/85 underline-offset-2 hover:underline"
            title={`Partido · J${partido.jornada} · ${rotuloPartido(partido)} · ${partido.jugado ? "abrir su análisis" : "abrir el rival"}`}
          >
            {/* 05/12/2026 (análisis y marketing): flecha interna, no el icono de
                enlace externo: abre su análisis o el rival ya elegido, aquí mismo. */}
            ⚽ {rotuloPartido(partido)} <ArrowRight size={11} aria-hidden className="inline align-[-1px]" />
          </Link>
        ) : null;
        const md = mdDe(key);
        /* 27/11/2026 (marketing, ronda 10): el MD de hoy abre la semana en
           Microciclos (la previa del partido), a un toque desde la celda. */
        const marcaMd = md ? (
          key === hoyKey ? (
            <Link
              href="/microcycles"
              onClick={(e) => e.stopPropagation()}
              className="whitespace-nowrap rounded-full border border-white/15 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[11px] font-bold text-white/85 underline-offset-2 hover:underline"
              title="Hoy: abrir la semana del partido en Microciclos"
            >
              {md} →
            </Link>
          ) : (
            <span className="whitespace-nowrap rounded-full border border-white/15 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[11px] font-bold text-white/85" title="Días que faltan para el próximo partido">
              {md}
            </span>
          )
        ) : null;

        if (!hasSessions) {
          return partido
            ? { hasContent: true, onClick: () => setSelectedKey(key), badges: marcaMd ?? undefined, children: marcaPartido }
            : marcaMd
              ? { badges: marcaMd }
              : {};
        }

        /* 20/11/2026 (ronda 4, juez de fútbol): el mismo jugador, el mismo
           tipo y el mismo autor en un día salía en dos tarjetas iguales
           («Á. Leiva» dos veces el 18/11): va en una, con «×2». */
        const grupos: { session: (typeof daySessions)[number]; n: number }[] = [];
        const porClave = new Map<string, { session: (typeof daySessions)[number]; n: number }>();
        for (const session of daySessions) {
          /* 27/11/2026 (fútbol, ronda 9): por lo que se VE en la tarjeta (el
             nombre y el tipo): con el autor en la clave, dos de Á. Leiva el
             18/11 de autores distintos salían sin «×2». Los autores, en el globo. */
          const nombreClave = (playersMap[session.ID_JUGADOR]?.nombre || session.NOMBRE || session.ID_JUGADOR || "").trim().toUpperCase();
          const clave = `${nombreClave}|${strategyKey(session.ESTRATEGIA)}`;
          const ya = porClave.get(clave);
          if (ya) ya.n += 1;
          else {
            const g = { session, n: 1 };
            porClave.set(clave, g);
            grupos.push(g);
          }
        }
        /* 27/11/2026 (análisis, ronda 10): con 5 o más registros el día se lee
           como mapa de calor: un contador por tipo, no tres tarjetas y «+N más». */
        const porTipoDia = TIPOS.map((t) => ({ t, n: daySessions.filter((x) => strategyKey(x.ESTRATEGIA) === t).length })).filter((x) => x.n > 0);
        const comoContador = daySessions.length >= 5;
        const visible = comoContador ? [] : grupos.slice(0, MAX_VISIBLE_PER_DAY);
        const hidden = comoContador ? 0 : daySessions.length - visible.reduce((t, g) => t + g.n, 0);

        return {
          hasContent: true,
          /* 07/11/2026: la celda crece con sus tres tarjetas y el «+N más»;
             antes los recortaba y el 4/11 decía 6 y enseñaba 2. */
          crece: true,
          onClick: () => setSelectedKey(key),
          /* 20/11/2026 (ronda 4): las dos insignias se reparten en renglones
             si no caben; el «MD-1» de hoy pisaba el número y el borde. */
          badges: (
            <span className="flex min-w-0 flex-wrap items-center justify-end gap-1">
            {marcaMd}
            <span className="whitespace-nowrap rounded-full border border-[#C8A96B]/30 bg-[#C8A96B]/10 px-2 py-0.5 text-[11px] font-semibold text-[#C8A96B]">
              {daySessions.length}
              <span className="hidden xl:inline">
                {daySessions.length === 1 ? " seguimiento" : " seguimientos"}
              </span>
            </span>
            </span>
          ),
          children: (
            <>
              {marcaPartido}
              {comoContador && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedKey(key);
                  }}
                  title="Ver todos los registros del día"
                  className="block w-full space-y-0.5 rounded-md border border-[#C8A96B]/25 bg-[#C8A96B]/10 px-1.5 py-1 text-left"
                >
                  {porTipoDia.map(({ t, n }) => (
                    <span key={t} className="flex min-w-0 items-center gap-1 text-[11px]">
                      <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", STRATEGY_STYLES[t].dot)} />
                      <span className="min-w-0 truncate text-white/75">{STRATEGY_STYLES[t].label}</span>
                      <span className="ml-auto font-semibold tabular-nums">{n}</span>
                    </span>
                  ))}
                  {/* 27/11/2026 (marketing, ronda 11): los dos primeros nombres y «+N», no sólo los tipos. */}
                  <span className="block truncate pt-0.5 text-[11px] font-semibold text-white/85">
                    {/* 28/11/2026 (fútbol, estilo): por jugador, no por jugador y tipo
                        («Á. Leiva, Á. Leiva +3» el 18/11): «Á. Leiva ×2, …». */}
                    {(() => {
                      const porNombre = new Map<string, number>();
                      daySessions.forEach((x) => {
                        const nom = nombreVisible(playersMap[x.ID_JUGADOR]?.nombre || x.NOMBRE?.trim() || "");
                        if (nom) porNombre.set(nom, (porNombre.get(nom) ?? 0) + 1);
                      });
                      const lista = [...porNombre.entries()];
                      return `${lista.slice(0, 2).map(([nom, n]) => (n > 1 ? `${nom} ×${n}` : nom)).join(", ")}${lista.length > 2 ? ` +${lista.length - 2}` : ""}`;
                    })()}
                  </span>
                  <span className="block pt-0.5 text-center text-[11px] font-medium text-[#C8A96B]">ver el día</span>
                </button>
              )}
              {visible.map(({ session, n }, index) => {
                const jugador = playersMap[session.ID_JUGADOR];
                const style = STRATEGY_STYLES[strategyKey(session.ESTRATEGIA)];

                return (
                  <div
                    /*
                      La hoja repite algún ID_REGISTRO (REG00228 y SEG-A31C0B6E
                      salen dos veces), y con la clave repetida React avisa por
                      consola y puede quedarse una tarjeta sin pintar. El orden
                      dentro del día la desempata.
                    */
                    key={`${session.ID_REGISTRO}-${index}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      openPlayer(session.ID_JUGADOR);
                    }}
                    className={cn(
                      "cursor-pointer rounded-md border border-l-4 border-[#C8A96B]/20 bg-[#C8A96B]/10 px-1.5 py-1 transition-all hover:border-[#C8A96B]",
                      style.stripe,
                      key > hoyKey && "border-dashed bg-transparent opacity-75",
                    )}
                  >
                    {key > hoyKey && (
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-white/60">Programado</p>
                    )}
                    {/* 07/11/2026: el tipo lo dice la franja de color (y la
                        leyenda); en texto sólo en el globo, para no repetirlo.
                        20/11/2026 (ronda 4, juez de análisis): el autor ya no
                        va en letra diminuta en cada tarjeta: al pasar el ratón
                        y al abrir el día. Todas las tarjetas, un renglón. */}
                    <p
                      className="flex min-w-0 items-baseline gap-1 text-[11px] font-semibold"
                      title={`${style.label}${session.QUIEN?.trim() ? ` · ${session.QUIEN.trim()}` : ""}${n > 1 ? ` · ${n} registros de ${style.label.toLowerCase()} ese día` : ""}`}
                    >
                      <span className="truncate">{nombreVisible(jugador?.nombre || session.NOMBRE?.trim() || "Sin jugador en la hoja")}</span>
                      {n > 1 && <span className="shrink-0 tabular-nums text-white/60">×{n}</span>}
                    </p>
                    {/* 05/12/2026 (marketing): el tipo con rótulo, no sólo con el
                        color de la franja, y al lado las iniciales de quién lo hizo
                        (la leyenda de iniciales, sobre el calendario). */}
                    <p className="flex min-w-0 items-baseline gap-1 text-[11px] text-white/60">
                      <span className="truncate">{style.label}</span>
                      {/* 27/11/2026 (análisis, ronda 10): quién lo hizo, en iniciales; el nombre entero, en el globo y al abrir el día. */}
                      {session.QUIEN?.trim() && (
                        <span className="ml-auto shrink-0 uppercase text-white/55">
                          {session.QUIEN.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0)).join("")}
                        </span>
                      )}
                    </p>
                  </div>
                );
              })}

              {/* 17/11/2026 (ronda 19): con más de 3, el reparto por tipo en una barra, para leer el día sin abrirlo. */}
              {hidden > 0 && (
                <span className="flex h-1.5 w-full overflow-hidden rounded-full" title={TIPOS.filter((t) => daySessions.some((x) => strategyKey(x.ESTRATEGIA) === t)).map((t) => `${STRATEGY_STYLES[t].label} ${daySessions.filter((x) => strategyKey(x.ESTRATEGIA) === t).length}`).join(" · ")}>
                  {TIPOS.map((t) => {
                    const n = daySessions.filter((x) => strategyKey(x.ESTRATEGIA) === t).length;
                    return n ? <span key={t} className={STRATEGY_STYLES[t].dot} style={{ width: `${(n / daySessions.length) * 100}%` }} /> : null;
                  })}
                </span>
              )}
              {hidden > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedKey(key);
                  }}
                  className="w-full pt-0.5 text-center text-[11px] font-medium text-[#C8A96B] underline-offset-2 hover:underline"
                >
                  +{hidden} más · ver el día
                </button>
              )}
            </>
          ),
        };
      }}
    >
      {/* 14/12/2026 (fútbol): «Cómo leer el calendario» sube junto al título de la agenda. */}

      {error && !loading && (
        <div className="px-4 pb-6 md:px-8">
          <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        </div>
      )}

      {selectedDate && (
        <CalendarDayModal
          date={selectedDate}
          subtitle={
            selectedSessions.length === 0
              ? "Día de partido"
              : `${selectedSessions.length} ${selectedSessions.length === 1 ? "seguimiento" : "seguimientos"}`
          }
          onClose={() => setSelectedKey(null)}
          onPrev={() => goToDay(selectedIndex - 1)}
          onNext={() => goToDay(selectedIndex + 1)}
          canPrev={selectedIndex > 0}
          canNext={selectedIndex >= 0 && selectedIndex < sessionDays.length - 1}
        >
          <div className="space-y-3">
            {selectedKey && partidosPorDia.get(selectedKey) && (() => {
              const p = partidosPorDia.get(selectedKey)!;

              return (
                <div className="rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/10 p-4">
                  <p className="text-[11px] uppercase tracking-wider text-white/55">Partido · jornada {p.jornada}</p>
                  <p className="mt-1 text-lg font-semibold">{rotuloPartido(p)}</p>
                  {/* El post de Análisis de datos abre en el último partido y
                      deja elegir el resto en su desplegable. */}
                  {/* 28/11/2026 (análisis y marketing, estilo): por jugar, la previa
                      (la semana en Microciclos) y el análisis del rival, a un toque. */}
                  {!p.jugado && (
                    <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                      <Link
                        href={`/rivals?equipo=${encodeURIComponent(p.rival)}`}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline"
                      >
                        El rival: goles, ABP y su once <ArrowRight size={14} aria-hidden />
                      </Link>
                      <Link
                        href={hrefEquipo(p.rival, "fuera")}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline"
                      >
                        Cómo juega, de un vistazo <ArrowRight size={14} aria-hidden />
                      </Link>
                      <Link
                        href="/microcycles"
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline"
                      >
                        La previa: su semana en Microciclos <ArrowRight size={14} aria-hidden />
                      </Link>
                    </span>
                  )}
                  {p.jugado && (
                    <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                      <Link
                        href={urlPostDelPartido(soloDia(p.cuando), p.rival)}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline"
                      >
                        Análisis del partido <ArrowRight size={14} aria-hidden />
                      </Link>
                      {/* 05/12/2026 (análisis): también el rival, ya elegido. */}
                      <Link
                        href={`/rivals?equipo=${encodeURIComponent(p.rival)}`}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline"
                      >
                        El rival: goles, ABP y su once <ArrowRight size={14} aria-hidden />
                      </Link>
                    </span>
                  )}
                </div>
              );
            })()}

            {selectedSessions.length === 0 && !(selectedKey && partidosPorDia.get(selectedKey)) && (
              <CalendarEmptyState>
                Elige otro día con las flechas.
              </CalendarEmptyState>
            )}

            {selectedSessions.map((session, index) => {
              const jugador = playersMap[session.ID_JUGADOR];
              const style = STRATEGY_STYLES[strategyKey(session.ESTRATEGIA)];

              return (
                <div
                  /* Ver arriba: la hoja repite identificadores de registro. */
                  key={`${session.ID_REGISTRO}-${index}`}
                  onClick={() => openPlayer(session.ID_JUGADOR)}
                  className={cn(
                    "cursor-pointer rounded-xl border border-l-4 border-white/10 bg-[#10151C] p-4 transition-all hover:border-[#C8A96B]",
                    style.stripe
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-lg font-semibold">
                        {nombreVisible(jugador?.nombre || session.NOMBRE?.trim() || "Sin jugador en la hoja")}
                      </p>

                      <p className="mt-1 text-sm text-[color:var(--rmcf-gold-ink,#C8A96B)]">
                        {session.ESTRATEGIA?.trim()}
                      </p>
                      {/* 27/11/2026 (análisis, ronda 11): quién lo registró, dicho. */}
                      {session.QUIEN?.trim() && (
                        <p className="mt-0.5 text-xs text-white/65">
                          Registró: <span className="font-semibold text-white/85">{session.QUIEN.trim()}</span>
                        </p>
                      )}

                      {/* 27/11/2026 (análisis, ronda 11): su ficha y su Dashboard Seguimiento, ya filtrado. */}
                      {jugador && (
                        <EnlacesJugador
                          jugador={{ id: session.ID_JUGADOR, nombre: nombreVisible(jugador.nombre) }}
                          destinos={["ficha", "dashboard", "registrar"]}
                          className="mt-2"
                        />
                      )}
                    </div>

                    <ArrowRight
                      size={18}
                      className="mt-1 shrink-0 text-white/30"
                    />
                  </div>

                  <div className="mt-4 space-y-3">
                    <Objective
                      label="Objetivo ofensivo"
                      value={session.OBJETIVO_OFENSIVO}
                    />
                    <Objective
                      label="Objetivo defensivo"
                      value={session.OBJETIVO_DEFENSIVO}
                    />
                    <Objective
                      label="Objetivo mental"
                      value={session.OBJETIVO_MENTAL}
                    />
                    <Objective label="Feedback" value={session.FEEDBACK} />
                  </div>
                </div>
              );
            })}
          </div>
        </CalendarDayModal>
      )}

      {playersLoading && !loading && (
        <span className="sr-only">Cargando jugadores…</span>
      )}
    </CalendarShell>
  );
}

/* 27/11/2026 (ronda 11): para el buscador de jugador, sin tildes ni mayúsculas. */
function sinAcentos(t: string) {
  return t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

function Objective({ label, value }: { label: string; value?: string }) {
  /* Un hueco o el «-» de la hoja tampoco se nombran (07/11/2026). */
  const texto = (value ?? "").trim();

  if (!texto || texto === "-" || texto === ".") return null;

  return (
    <div>
      <p className="text-xs text-white/50">{label}</p>
      <p className="text-sm text-white/90">{value}</p>
    </div>
  );
}

"use client";
import Link from "next/link";
import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { ResponsiveConVistas } from "@/components/data/visual/ResponsiveConVistas";
import { traeCsv } from "@/lib/hojaCsv";
import { descargaEnMarcha, encargaDescarga } from "@/lib/trabajos/descargas";
import { EsqueletoPantalla, EstadoError, EstadoVacio } from "@/components/ui/estados";
import { chipInk } from "@/lib/theme";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import type { LegendProps } from "recharts";
import {
  FileDown,
  LayoutDashboard as PestanaLayoutDashboard,
  Crosshair as PestanaCrosshair,
  Workflow as PestanaWorkflow,
  Users as PestanaUsers,
  Clock as PestanaClock,
  Film as PestanaFilm,
  Database as PestanaDatabase,
} from "lucide-react";
import { OptaAbpDia, useDeltaGrupoAbp, useReferenciaGrupoAbp } from "@/components/abp/OptaDia";
import { aspectoDeTexto, enlaceTareaAbp } from "@/lib/abp/enlace-tarea";
import ABPFlowField, { zonaRemateDelCampo } from '@/components/abp/ABPFlowField';
import { AbpHeader, FilterDrawer, Select, TeamPicker } from '@/components/abp/ui';
import { useEscudos } from "@/hooks/useEscudos";
import { rivalesPorJornadaDe } from "@/lib/abp/rivales-por-jornada";
import {
  Conclusiones,
  Explicativo,
  useTextosExplicativos,
} from "@/components/ui/textos-analisis";
import {
  AnalisisSeccion,
  type LectorAnalisis,
} from "@/components/abp/AnalisisSeccion";
import { hablado, type ClaveMetrica } from "@/lib/abp/analisis";
import { ConmutadorVista, useVistaAnalisis } from "@/components/ui/VistaVisual";
import { FrenteAlRival } from "@/components/analisis/FrenteAlRival";
import { BarraReparto, COLOR_DESENLACE, VisualAbp, type CategoriaVisual, type FilaVisualAbp } from "@/components/abp/VisualAbp";
import { ConclusionPlegada } from "@/components/abp/ConclusionPlegada";
import { Delta, ESTADO, InfoTip, Micro, Pastilla, type PuntoMini } from "@/components/ui/kit";
import { PeligroPorJornada } from "@/components/abp/PeligroPorJornada";
import { lecturaRapida } from "@/lib/abp/lectura-rapida";
import { patronEnvio } from "@/lib/abp/accionFrase";
import { LecturaRapida, MUESTRA_FIRME } from "@/components/abp/LecturaRapida";
import ABPObjectiveFlow, {
  type ABPFlowCol,
} from "@/components/abp/ABPObjectiveFlow";
import ABPZoneMap, {
  ZONA_AREA_LABEL,
  zonaDelArea,
  zonasDeAccion,
} from "@/components/abp/ABPZoneMap";
import {
  AvisoPretemporada,
  BarraFiltros,
  PULSA,
  SIN_PRETEMPORADA,
  alterna,
  filtraFilas,
  igual,
  marca,
  pulsaIndice,
  type Chip,
  type Dimension,
} from "@/components/abp/filtroCruzado";
import {
  lee,
  numero,
  COMPETICIONES,
  COMPETICION_LABEL,
  ESTADOS,
  ESTADO_COLOR,
  TRAMOS,
  comparaJornadas,
  competicionesPresentes,
  contextoDeFila,
  type ContextoAccion,
  type JornadaAbp,
} from "@/lib/abp/partido";
import {
  ComparativaPartido,
  formatoPorcentaje,
  rangoDe,
  mediaPorPartido,
  porcentajeAgregado,
  porcentajeDe,
  type MetricaComparada,
} from "@/components/abp/ComparativaPartido";
import { jornadasAnteriores, ultimaJornada } from "@/lib/abp/ultimo-partido";
import { completaMarcador } from "@/lib/abp/marcador-goles";
import { DOC_GOLES, type PartidoGoles } from "@/lib/goles/analisis";
import { AccionesDelPartido, type AccionDeLista } from "@/components/abp/AccionesDelPartido";
import { RelacionadoAbp } from "@/components/abp/RelacionadoAbp";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import { DOC_CORTES_ABP, clavesEnOrden, enlacesDeCortes, filaAbpDeHoja, type DocCortesAbp, type EnlaceAccionAbp } from "@/lib/abp/cortes-abp";

import {
  useEffect,
  useMemo,
  useState,
} from "react";
import Papa from "papaparse";
import { traeRespaldoOpta } from "@/lib/opta-respaldo/cliente";
import { enlacesConOpta, hojaConOpta } from "@/lib/opta-respaldo/abp-pantalla";
import { esDeOpta, type FilaHojaOpta, type PartidoOpta } from "@/lib/opta-respaldo/tipos";
import { useVideoPartes } from "@/components/data/VideoTramo";
import { videoPorMinutoDe } from "@/components/abp/VideoPorMinuto";
import { SelloOpta } from "@/components/opta-respaldo/SelloOpta";
import { nombreCorto } from "@/lib/abp/informe-graficos";
import { CodingAbpRival } from "@/components/abp/coding/CodingAbpRival";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Line,
  Label,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  LabelList,
  Legend,
  ComposedChart,
} from "recharts";

const CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vS3_1ScOV6sTyEpZSgLgCf2dKbwkLzb3zUEYM-7ZOoMbcFUTp7nvu1pBfGOP7EzppXXQYQhLeVa_SPr/pub?gid=675048698&single=true&output=csv";

const COLORS = {
  gold: "#C8A96B",
  blue: "#3B82F6",
  purple: "#8B5CF6",
  green: "#10B981",
};

const PIE_COLORS = [
  "#C8A96B", // Oro
  "#66758A", // Acero azulado
  "#567A68", // Verde bosque
  "#8A6262", // Burdeos
  "#5E7FB8", // Azul real
  "#7C6F9F", // Púrpura grisáceo
];

const RESULTADO_COLORS: Record<string, string> = {
  "Gol": "#10B981",
  "Ocasión": "#C8A96B",
  "ABP": "#5E7FB8",
  "Nada": "#475569",
  "Transición Rival": "#8A6262",
};

/** El nodo del flujo que agrupa todas las superioridades. */
const SUPERIORIDAD = "Superioridad en corto";

/** Intención como la lee el flujo: «Penati» es un error de tecleo de la hoja. */
function intencionDe(r: { intencion: string }) {
  return (r.intencion || "").replace(/penati/gi, "Penalti");
}

/** Normaliza el resultado final al vocabulario cerrado que usa el cuerpo técnico. */
function normalizaResultado(v?: string): string {
  const t = (v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  if (!t) return "Nada";
  if (t === "gol") return "Gol";
  if (t.includes("ocas")) return "Ocasión";
  if (t.includes("transici")) return "Transición Rival";
  if (t.includes("abp")) return "ABP";
  /* «PENALTI»: la acción acabó en penalti a favor (J01, córner del 41'). Peligro de verdad: antes se contaba «Nada» (04/11/2026). */
  if (t.includes("penal")) return "Ocasión";

  return "Nada";
}

/** true cuando el valor de Zona_Caida describe una superioridad en corto (3v2, 2v1...). */
function esSuperioridad(v?: string) {
  return /^\s*\d+\s*v\s*\d+\s*$/i.test(v || "");
}

/*
| Ayudas de las conclusiones de arriba.
|
| Las cifras van como se dicen en el vestuario: coma decimal y porcentajes
| redondos. `mejorGrupo` pide un mínimo de acciones (3) porque un 1 de 1
| saldría «lo mejor» y no dice nada.
*/
function cifra(n: number, decimales = 1) {
  return n.toLocaleString("es-ES", { maximumFractionDigits: decimales });
}

function plural(n: number, uno: string, varios: string) {
  return `${n} ${n === 1 ? uno : varios}`;
}

function mejorGrupo<T>(
  filas: T[],
  clave: (fila: T) => string,
  valor: (grupo: T[]) => number,
  minimo = 3,
) {
  const grupos = new Map<string, T[]>();

  for (const fila of filas) {
    const k = (clave(fila) || "").trim();

    if (!k) continue;

    const grupo = grupos.get(k) ?? [];

    grupo.push(fila);
    grupos.set(k, grupo);
  }

  let mejor: { nombre: string; n: number; valor: number } | null = null;

  for (const [nombre, grupo] of grupos) {
    if (grupo.length < minimo) continue;

    const v = valor(grupo);

    if (!mejor || v > mejor.valor) mejor = { nombre, n: grupo.length, valor: v };
  }

  return mejor;
}

type Row = {
  /**
   * Dónde y cuándo pasó: competición, jornada, minuto y marcador.
   *
   * Va entero en la fila porque de aquí salen a la vez los tres filtros
   * nuevos, el reparto por tramos y el rótulo que acompaña a la acción.
   */
  contexto: ContextoAccion;
  rival: string;
  tiempo: number;
  minuto: number;
  sacador: string;
  tipoAccion: string;
  perfilGolpeo: string;
  tipoEnvio: string;
  zonaCaida: string;
  tipoCarrera: string;
  defensaRival: string;
  debilidadRival: string;
  rematador: string;
  tipoRemate: string;
  zonaRemate: string;
  xg: number;
  segundoBalon: string;
  perfil: string;
  resultadoFinal: string;
  rutina: string;
  repetir: string;
    intencion: string;

  // Columnas del CSV que antes no se leían
  golesRMC: number;
  golesRival: number;
  calidadEnvio: number;
  nAtacantes: number;
  nBloqueadores: number;
  oc1P: number;
  ocCentral: number;
  oc2P: number;
  ocFrontal: number;
  remate: string;
  /** 17/11/2026: la fila viene de Opta (la jornada aún no está en la hoja); `fila` lleva su instante y su vídeo. */
  fuente?: "opta";
  fila?: Record<string, string>;
};

/**
 * Lee la hoja **por el nombre de la columna**, no por su posición.
 *
 * Antes iba por índice (`r[27]` era el xG) y eso convertía cualquier columna
 * nueva en un desastre silencioso: meter «Marcador» delante del xG corría todo
 * el análisis una casilla y la página seguía pintando, con los datos de al
 * lado. Con la cabecera por delante, añadir columnas no rompe nada y quitar
 * una sólo vacía lo suyo.
 */
/* 17/11/2026: con `opta`, detrás de la hoja van las filas de Opta de las jornadas que aún no tiene (lib/opta-respaldo). */
function parseCSV(text: string, opta: FilaHojaOpta[] = []): Row[] {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });

  const hoja = parsed.data.filter((fila) =>
    Object.values(fila).some((valor) => String(valor ?? "").trim()),
  );

  return hojaConOpta(hoja, opta)
    .map((fila) => {
      const contexto = contextoDeFila(fila);

      return {
        contexto,
        rival: lee(fila, "Rival"),
        tiempo: contexto.minuto.parte ?? 0,
        minuto: contexto.minuto.minuto ?? 0,

        sacador: lee(fila, "Sacador"),
        perfil: lee(fila, "Perfil"),
        tipoAccion: lee(fila, "Tipo_Accion", "TipoAccion"),
        perfilGolpeo: lee(fila, "Perfil_Golpeo"),
        tipoEnvio: lee(fila, "Tipo_Envio"),
        zonaCaida: lee(fila, "Zona_Caida"),
        intencion: lee(fila, "Intencion"),
        tipoCarrera: lee(fila, "Tipo_Carrera"),

        defensaRival: lee(fila, "Defensa_Rival"),
        debilidadRival: lee(fila, "Debilidad_Rival"),

        rematador: lee(fila, "Rematador"),
        tipoRemate: lee(fila, "Tipo_Remate"),
        zonaRemate: lee(fila, "Zona_Remate"),

        xg: numero(lee(fila, "xG")) ?? 0,

        segundoBalon: lee(fila, "Segundo_Balon"),
        resultadoFinal: lee(fila, "Resultado_Final"),
        rutina: lee(fila, "Rutina"),
        repetir: lee(fila, "Repetir"),

        golesRMC: contexto.marcador.rmcf ?? 0,
        golesRival: contexto.marcador.rival ?? 0,
        calidadEnvio: numero(lee(fila, "Calidad_Envio")) ?? 0,
        nAtacantes: numero(lee(fila, "N_Atacantes")) ?? 0,
        nBloqueadores: numero(lee(fila, "N_Bloqueadores")) ?? 0,
        oc1P: numero(lee(fila, "Oc_1P")) ?? 0,
        ocCentral: numero(lee(fila, "Oc_Central")) ?? 0,
        oc2P: numero(lee(fila, "Oc_2P")) ?? 0,
        ocFrontal: numero(lee(fila, "Oc_Frontal")) ?? 0,
        remate: lee(fila, "Remate"),
        ...(esDeOpta(fila) ? { fuente: "opta" as const, fila } : {}),
      };
    })
    .filter(
      (r) =>
        /* Sin jornada no hay partido al que atribuir la acción. */
        Boolean(r.contexto.jornada.clave) &&
        !r.tipoAccion.toLowerCase().includes("penal"),
    );
}

/** La zona de remate con su clave corta («Segundo Palo» → «2P»); lo que no es zona, tal cual. */
function zonaRemateCorta(v: string) {
  return zonaRemateDelCampo(v) ?? v;
}

/** ¿Son la misma zona de remate, se escriban como se escriban? */
function mismaZonaRemate(a: string | undefined, b: string) {
  const ca = zonaRemateDelCampo(a);

  return ca !== null && ca === zonaRemateDelCampo(b);
}

function countBy(rows: Row[], key: keyof Row) {
  const grouped: Record<string, number> = {};

  rows.forEach((r) => {
    const k = String(r[key] || "Unknown");

    grouped[k] =
      (grouped[k] || 0) + 1;
  });

  return Object.entries(grouped).map(
    ([name, total]) => ({
      name,
      total,
    })
  );
}

/**
 * Las jornadas que hay en unas filas, cada una con su competición.
 *
 * Se indexan por `clave` («liga:1», «amistoso:1») y no por el número: son dos
 * partidos distintos y antes compartían casilla. Va fuera del componente
 * porque hace falta nada más llegar la hoja, para abrir en la última.
 */
function jornadasDe(filas: Row[]): JornadaAbp[] {
  const porClave = new Map<string, JornadaAbp>();

  filas.forEach((r) => {
    if (r.contexto.jornada.clave) {
      porClave.set(r.contexto.jornada.clave, r.contexto.jornada);
    }
  });

  return [...porClave.values()].sort(comparaJornadas);
}

/** El xG como en las tarjetas: siempre con dos decimales, con coma. */
const dosDecimales = (n: number) =>
  n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* 20/11/2026 (jueces, ronda 5): los goles esperados de un partido o de la temporada, a un decimal. Por acción o por envío siguen con dos (0,05). */
const unDecimal = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Cómo lee el análisis una fila de esta hoja.
 *
 * Va una sola vez y para toda la página: si cada panel decidiera por su cuenta
 * qué es «peligro», dos gráficos de la misma pantalla contarían distinto el
 * mismo córner. Esta hoja es **absoluta** —«Gol» y «Ocasión» son nuestros—,
 * así que el peligro se lee tal cual; en la defensiva no es así.
 */
const LECTOR: LectorAnalisis<Row> = {
  jornada: (r) => r.contexto.jornada,
  peligro: (r) => ["Gol", "Ocasión"].includes(normalizaResultado(r.resultadoFinal)),
  gol: (r) => normalizaResultado(r.resultadoFinal) === "Gol",
  remate: (r) =>
    Boolean(r.tipoRemate) && !["No Remate", "No aplica"].includes(r.tipoRemate),
  xg: (r) => r.xg,
};

/** Cómo se sacó: envío y destino juntos («corto en 2v1», «tenso al primer palo»). */
const patronDeEnvio = (r: Row) => patronEnvio(r.tipoEnvio, r.zonaCaida);

/*
| GOL U OCASIÓN POR JORNADA, BAJO LA CONCLUSIÓN (20/11/2026, ronda 7,
| marketing): el primer vistazo, en dibujo. Una columna por partido con el %
| de acciones que acaban en gol u ocasión, la raya de la media (la misma
| cuenta que la barra: todas las acciones juntas) y el último partido en oro.
| Con menos de tres partidos no sale. Cada columna es un partido corto: se
| lee como tendencia.
*/
/*
| 20/11/2026 (jueces, ronda 8): la raya va en la misma unidad que las columnas
| (% de gol u ocasión, con su «k de n»), cada columna lleva encima su «k/n» y
| los partidos de la hoja que con estos filtros se quedan sin acciones salen
| rotulados «sin acc.» en vez de desaparecer.
*/

export default function Page() {

  const [isMobile, setIsMobile] =
  useState(false);

const [isNarrow, setIsNarrow] =
  useState(false);

useEffect(() => {
  const check = () => {
    setIsMobile(
      window.innerWidth < 768
    );

    setIsNarrow(
      window.innerWidth < 1200
    );
  };

  check();

  window.addEventListener(
    "resize",
    check
  );

  return () =>
    window.removeEventListener(
      "resize",
      check
    );
}, []);
  const [rows, setRows] =
    useState<Row[]>([]);
  const [enlaces, setEnlaces] = useState<Map<string, EnlaceAccionAbp>>(() => new Map());
  /* Las filas de Opta de todos nuestros partidos: para el vídeo de cada acción (17/11/2026). */
  const [optaFilas, setOptaFilas] = useState<FilaHojaOpta[]>([]);
  /* 14/12/2026 (jueces, tercera vuelta): los partidos de Opta (jornada → partido) y su vídeo por partes, para «Ver vídeo» de cada acción sin corte. */
  const [partidosOpta, setPartidosOpta] = useState<PartidoOpta[]>([]);
  const videoPartes = useVideoPartes();

  const [jornada, setJornada] =
    useState("ALL");
  const [rival, setRival] =
  useState("ALL");

const [sacador, setSacador] =
  useState("ALL");

const [tipoAccionFilter, setTipoAccionFilter] =
  useState("ALL");
  const [zonaCaidaFilter, setZonaCaidaFilter] =
  useState("ALL");
  const [zonaRemateFilter, setZonaRemateFilter] =
  useState("ALL");
  const [segundoBalonFilter, setSegundoBalonFilter] =
  useState("ALL");
  const [tipoCarreraFilter, setTipoCarreraFilter] =
  useState("ALL");
  const [defensaFilter, setDefensaFilter] =
  useState("ALL");

const [tipoEnvioFilter, setTipoEnvioFilter] =
  useState("ALL");

const [rematadorFilter, setRematadorFilter] =
  useState("ALL");

const [resultadoFilter, setResultadoFilter] =
  useState("ALL");

/*
| Los tres filtros de contexto, los mismos en las cinco páginas de ABP.
|
| «Competición» es el que pedía el cuerpo técnico: hasta ahora liga y
| pretemporada se sumaban en el mismo saco, y además con la jornada mal —
| «PRETEMPORADA 01» y «LIGA 01» daban los dos el número 1—. «Marcador» y
| «tramo» salen de columnas que la hoja ya trae y que aquí no se miraban.
*/
const [competicionFilter, setCompeticionFilter] = useState(SIN_PRETEMPORADA);
const [estadoFilter, setEstadoFilter] = useState("ALL");
const [tramoFilter, setTramoFilter] = useState("ALL");
const [rutinaFilter, setRutinaFilter] = useState("ALL");

  /* Mientras llega la hoja, el esqueleto; si falla, se dice y se puede
     reintentar (11/10/2026). Antes la página se quedaba en blanco y parecía
     que no había córners. Cambiar `intento` relanza la descarga saltándose
     la copia del aparato. */
  const [cargando, setCargando] = useState(true);
  /* 14/12/2026 (jueces, tercera vuelta, análisis): la referencia del grupo (Opta) para las tarjetas. */
  const referenciaGrupo = useReferenciaGrupoAbp("favor");
  const deltaGrupo = useDeltaGrupoAbp("favor");
  const [error, setError] = useState<unknown>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;

    /* El marcador de cada acción sale de los goles del partido (BeSoccer): la hoja llevaba el resultado final de la J05 a la J09. Y el corte y el minuto de Hudl de cada acción, de `abp:cortes`. Sin ellos, la página carga igual. */
    const goles = fetch(`/api/docs?key=${encodeURIComponent(DOC_GOLES)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ data?: { partidos?: PartidoGoles[] } | null }>) : null))
      .then((d) => d?.data?.partidos ?? null)
      .catch(() => null);
    const cortes = fetch(`/api/docs?key=${encodeURIComponent(DOC_CORTES_ABP)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ data?: DocCortesAbp | null }>) : null))
      .then((d) => d?.data ?? null)
      .catch(() => null);

    /* 17/11/2026: el respaldo de Opta (las jornadas que la hoja aún no tiene y el vídeo de cada acción). Sin él, la página carga igual. */
    const opta = traeRespaldoOpta<FilaHojaOpta>("abp-favor");

    /* 27/11/2026 (jueces, ronda 11): si una fuente secundaria (goles, cortes u
       Opta) no contesta —la base de reserva tardando—, la pantalla se quedaba
       en el esqueleto para siempre. Cada una espera como mucho 8 s; sin ella,
       la página carga igual con la hoja. */
    const conTope = <T,>(p: Promise<T>, vacio: T) =>
      Promise.race([p, new Promise<T>((resolver) => setTimeout(() => resolver(vacio), 8000))]);

    Promise.all([
      traeCsv(CSV_URL, { forzar: intento > 0 }),
      conTope(goles, null),
      conTope(cortes, null),
      conTope(opta, { partidos: [], filas: [] } as Awaited<typeof opta>),
    ])
      .then(([t, partidos, doc, respaldo]) => {
        if (!vivo) return;

        const filas = completaMarcador(parseCSV(t, respaldo.filas), partidos, { manda: true });

        setRows(filas);
        setOptaFilas(respaldo.filas);
        setPartidosOpta(respaldo.partidos);
        setEnlaces(enlacesDeCortes(doc));
        setError(null);

        /* 17/11/2026 (jueces, ronda 19): la página abre en la temporada entera y
           el último partido va marcado encima (su acción a acción, «¿Es lo de
           siempre?» y su columna en oro): con 5-7 acciones de una jornada el
           campo salía casi vacío. La jornada sola sigue a un toque. */
      })
      .catch((e: unknown) => {
        if (vivo) setError(e);
      })
      .finally(() => {
        if (vivo) setCargando(false);
      });

    return () => {
      vivo = false;
    };
  }, [intento]);

  const reintenta = () => {
    setCargando(true);
    setError(null);
    setIntento((n) => n + 1);
  };

  /* Las jornadas que hay, cada una con su competición: ver `jornadasDe`. */
  const jornadas = useMemo(() => jornadasDe(rows), [rows]);

  /* La clave de cada fila para encontrar su corte (`claveAccionAbp`): en el orden de la hoja, antes de filtrar. */
  const claveDe = useMemo(() => {
    const claves = clavesEnOrden(rows, (r) =>
      r.contexto.jornada.competicion === "liga" && r.contexto.jornada.numero != null && r.contexto.minuto.minuto != null
        ? { lado: "favor", jornada: r.contexto.jornada.numero, minuto: r.contexto.minuto.minuto, accion: r.tipoAccion }
        : null,
    );

    return new Map(rows.map((r, i) => [r, claves[i]]));
  }, [rows]);

  /* El vídeo de cada acción: el corte de Hudl y, si no lo tiene, el de Opta (su fila de Opta o el saque que casa por minuto). */
  const enlacesVistos = useMemo(
    () =>
      enlacesConOpta(
        enlaces,
        rows,
        (r) => claveDe.get(r),
        (r) => ({
          jornada: r.contexto.jornada.competicion === "liga" ? r.contexto.jornada.numero : null,
          parte: r.contexto.minuto.parte ?? null,
          minuto: r.contexto.minuto.minuto ?? null,
          accion: r.tipoAccion,
          fila: r.fila,
        }),
        optaFilas,
      ),
    [enlaces, rows, claveDe, optaFilas],
  );

  const competiciones = useMemo(
    () => competicionesPresentes(jornadas),
    [jornadas],
  );

  /* Las rutinas registradas, que es lo que se lleva a la pizarra. */
  const rutinas = useMemo(
    () =>
      [...new Set(rows.map((r) => r.rutina).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "es"),
      ),
    [rows]
  );
  const escudoDe = useEscudos();

  /* Los rivales por la jornada en que se les jugó, con sus acciones y su
     chapa de jornada: ver `lib/abp/rivales-por-jornada.ts`. */
  const rivalesPorJornada = useMemo(() => rivalesPorJornadaDe(rows), [rows]);
  const rivales = rivalesPorJornada.map((uno) => uno.rival);

const sacadores = [
  ...new Set(rows.map(r => r.sacador))
];

const tiposAccion = [
  ...new Set(rows.map(r => r.tipoAccion))
];

/* Las cuatro dimensiones que sólo se filtran pulsando: no tenían estado. */
const [zonaAreaFilter, setZonaAreaFilter] = useState("ALL");
const [intencionFilter, setIntencionFilter] = useState("ALL");
const [calidadFilter, setCalidadFilter] = useState("ALL");
const [atacantesFilter, setAtacantesFilter] = useState("ALL");

/*
| Todo lo que se puede filtrar, en un sitio.
|
| Cada dimensión lleva su estado (los mismos del cajón de filtros, así que el
| cajón y los clics en los gráficos van siempre a la par) y cómo se compara
| una fila con lo elegido. De aquí salen `filtered`, las versiones «sin esta
| dimensión» con las que se pinta cada gráfico y la tira de «Filtrando: …».
*/
const oficiales = competiciones.filter((una) => una !== "amistoso");
const hayPretemporada = competiciones.includes("amistoso");
const rotuloOficial = oficiales.length > 1 ? "Liga y copa" : "Sólo liga";

const dimensiones: Dimension<Row>[] = [
  {
    clave: "competicion",
    etiqueta: "Competición",
    valor: competicionFilter,
    poner: setCompeticionFilter,
    porDefecto: SIN_PRETEMPORADA,
    coincide: (r, v) =>
      v === SIN_PRETEMPORADA
        ? r.contexto.jornada.competicion !== "amistoso"
        : r.contexto.jornada.competicion === v,
    texto: (v) =>
      v === SIN_PRETEMPORADA
        ? rotuloOficial
        : (COMPETICION_LABEL[v as keyof typeof COMPETICION_LABEL] ?? v),
  },
  {
    clave: "jornada",
    etiqueta: "Jornada",
    valor: jornada,
    poner: setJornada,
    coincide: (r, v) => r.contexto.jornada.clave === v,
    texto: (v) => jornadas.find((una) => una.clave === v)?.etiqueta ?? v,
  },
  {
    /* Una acción sin marcador anotado no responde a «¿qué pasa yendo por
       delante?», así que no entra en esa muestra. */
    clave: "estado",
    etiqueta: "Marcador",
    valor: estadoFilter,
    poner: setEstadoFilter,
    coincide: (r, v) => r.contexto.marcador.estado === v,
    texto: (v) => ESTADOS.find((uno) => uno.key === v)?.label ?? v,
  },
  {
    clave: "tramo",
    etiqueta: "Tramo",
    valor: tramoFilter,
    poner: setTramoFilter,
    coincide: (r, v) => r.contexto.minuto.tramo === v,
    texto: (v) => TRAMOS.find((uno) => uno.key === v)?.label ?? v,
  },
  {
    clave: "rutina",
    etiqueta: "Rutina",
    valor: rutinaFilter,
    poner: setRutinaFilter,
    coincide: (r, v) => r.rutina === v,
  },
  {
    clave: "rival",
    etiqueta: "Rival",
    valor: rival,
    poner: setRival,
    coincide: (r, v) => r.rival === v,
  },
  {
    clave: "sacador",
    etiqueta: "Sacador",
    valor: sacador,
    poner: setSacador,
    coincide: (r, v) => igual(r.sacador, v),
  },
  {
    clave: "tipoAccion",
    etiqueta: "Tipo acción",
    valor: tipoAccionFilter,
    poner: setTipoAccionFilter,
    coincide: (r, v) => igual(r.tipoAccion, v),
  },
  {
    clave: "intencion",
    etiqueta: "Intención",
    valor: intencionFilter,
    poner: setIntencionFilter,
    coincide: (r, v) => igual(intencionDe(r), v),
  },
  {
    /* «Superioridad en corto» es el nodo que agrupa los 3v2, 2v1… del flujo. */
    clave: "zonaCaida",
    etiqueta: "Zona caída",
    valor: zonaCaidaFilter,
    poner: setZonaCaidaFilter,
    coincide: (r, v) =>
      v === SUPERIORIDAD
        ? esSuperioridad(r.zonaCaida)
        : igual(r.zonaCaida, v),
  },
  {
    clave: "zonaArea",
    etiqueta: "Zona del área",
    valor: zonaAreaFilter,
    poner: setZonaAreaFilter,
    coincide: (r, v) => zonasDeAccion(r, "offensive").includes(v),
    texto: (v) => ZONA_AREA_LABEL[v] ?? v,
  },
  {
    /* «Primer Palo» y «1P» (y «Segundo Palo» y «2P») son la misma zona: se
       comparan por su clave corta, la que pinta el campo y la tarta. */
    clave: "zonaRemate",
    etiqueta: "Zona remate",
    valor: zonaRemateFilter,
    poner: setZonaRemateFilter,
    coincide: (r, v) =>
      igual(r.zonaRemate, v) || mismaZonaRemate(r.zonaRemate, v),
    rotuloCoincide: (rotulo, v) =>
      rotulo === v || mismaZonaRemate(rotulo, v),
  },
  {
    clave: "segundoBalon",
    etiqueta: "Segundo balón",
    valor: segundoBalonFilter,
    poner: setSegundoBalonFilter,
    coincide: (r, v) => igual(r.segundoBalon, v),
  },
  {
    clave: "tipoCarrera",
    etiqueta: "Tipo carrera",
    valor: tipoCarreraFilter,
    poner: setTipoCarreraFilter,
    coincide: (r, v) => igual(r.tipoCarrera, v),
  },
  {
    clave: "defensa",
    etiqueta: "Defensa",
    valor: defensaFilter,
    poner: setDefensaFilter,
    coincide: (r, v) => igual(r.defensaRival, v),
  },
  {
    clave: "tipoEnvio",
    etiqueta: "Tipo envío",
    valor: tipoEnvioFilter,
    poner: setTipoEnvioFilter,
    coincide: (r, v) => igual(r.tipoEnvio, v),
  },
  {
    clave: "rematador",
    etiqueta: "Rematador",
    valor: rematadorFilter,
    poner: setRematadorFilter,
    coincide: (r, v) => igual(r.rematador, v),
  },
  {
    clave: "resultado",
    etiqueta: "Resultado",
    valor: resultadoFilter,
    poner: setResultadoFilter,
    coincide: (r, v) => normalizaResultado(r.resultadoFinal) === v,
  },
  {
    clave: "calidad",
    etiqueta: "Calidad envío",
    valor: calidadFilter,
    poner: setCalidadFilter,
    coincide: (r, v) =>
      Boolean(r.calidadEnvio) && `Calidad ${r.calidadEnvio}` === v,
  },
  {
    clave: "atacantes",
    etiqueta: "Atacantes",
    valor: atacantesFilter,
    poner: setAtacantesFilter,
    coincide: (r, v) =>
      Boolean(r.nAtacantes) && `${r.nAtacantes} atacantes` === v,
  },
];

const dimension = (clave: string) =>
  dimensiones.find((d) => d.clave === clave)!;

/** Todo filtrado salvo las dimensiones dadas: con eso se pinta cada gráfico. */
const sin = (...claves: string[]) => filtraFilas(rows, dimensiones, claves);

const filtered = sin();
/* 28/11/2026 (jueces, estilo): los partidos de lo filtrado, para la cifra por partido de las tarjetas. */
const partidosVistos = new Set(filtered.map((r) => r.contexto.jornada.clave).filter(Boolean)).size;

/* Acción a acción (04/11/2026): lo que dejan los filtros, contado como en el vídeo post de ABP y con su corte. */
const ordenJornada = new Map(jornadas.map((j, i) => [j.clave, i]));
/* 17/11/2026 (ronda 19): con la temporada a la vista, la lista es la del último partido (la marca). */
const jornadaMarca = jornada === "ALL" ? ultimaJornada(jornadas) : jornada;
const listaDeLaMarca = jornada === "ALL" && rival === "ALL";
const filasLista = listaDeLaMarca ? filtered.filter((r) => r.contexto.jornada.clave === jornadaMarca) : filtered;
const accionesLista: AccionDeLista[] = filasLista
  .flatMap((r) => {
    const fila = filaAbpDeHoja(
      {
        Tipo_Accion: r.tipoAccion,
        Minuto: r.contexto.minuto.minuto != null ? String(r.contexto.minuto.minuto) : "",
        Tiempo: r.tiempo ? String(r.tiempo) : "",
        Sacador: r.sacador,
        Tipo_Envio: r.tipoEnvio,
        Zona_Caida: r.zonaCaida,
        Remate: r.remate,
        Rematador: r.rematador,
        Tipo_Remate: r.tipoRemate,
        Zona_Remate: r.zonaRemate,
        xG: String(r.xg),
        Segundo_Balon: r.segundoBalon,
        Resultado_Final: r.resultadoFinal,
      },
      "favor",
    );

    return fila ? [{ clave: claveDe.get(r) ?? null, jornada: r.contexto.jornada.corto, rival: r.rival, fila, orden: ordenJornada.get(r.contexto.jornada.clave ?? "") ?? 0 }] : [];
  })
  .sort((a, b) => a.orden - b.orden || a.fila.parte - b.fila.parte || a.fila.minuto - b.fila.minuto);

/* 14/12/2026 (jueces, tercera vuelta): la acción sin su corte, con el vídeo de Opta de su minuto. */
const videoAccion = videoPorMinutoDe(videoPartes, partidosOpta, ({ jornada: j, rival: r, minuto }) => `${j}${r ? ` · ${r}` : ""} · ${minuto}′`);

/* El total de la barra: las acciones de la competición elegida, sin lo pinchado. */
const totalCompeticion = sin(...dimensiones.map((d) => d.clave).filter((c) => c !== "competicion")).length;

/* Cada gráfico se pinta sin su propia dimensión: lo elegido sale resaltado
   y el resto atenuado, en vez de quedarse en una sola barra. */
const filasSacador = sin("sacador");
const filasTipoAccion = sin("tipoAccion");
const filasRematador = sin("rematador");
const filasEnvio = sin("tipoEnvio");
const filasRival = sin("rival");
const filasZonaCaida = sin("zonaCaida");
const filasResultado = sin("resultado");
const filasCalidad = sin("calidad");
const filasAtacantes = sin("atacantes");
const filasTramo = sin("tramo");
const filasRutina = sin("rutina");
const filasEstado = sin("estado");

/* La muestra contra la que se compara el pie de lectura: con la pretemporada
   fuera, el «global» tampoco la lleva. */
const comparables = filtraFilas(
  rows,
  dimensiones.filter((d) => d.clave === "competicion"),
);

/** Pulsar un elemento: lo elige o, si ya lo estaba, lo quita. */
const pulsa = (clave: string, valor: string) => {
  const d = dimension(clave);

  d.poner(alterna(d.valor, valor));
};

/** Aspecto de la barra o el sector `nombre` del gráfico de `clave`. */
const pinta = (clave: string, nombre: string) => {
  const d = dimension(clave);

  return marca(
    d.valor,
    nombre,
    d.valor !== "ALL" &&
      (d.rotuloCoincide ? d.rotuloCoincide(nombre, d.valor) : d.valor === nombre),
  );
};

const chips: Chip[] = dimensiones
  .filter(
    (d) =>
      d.valor !== (d.porDefecto ?? "ALL") &&
      /* La pretemporada tiene su propio aviso en la tira. */
      !(d.clave === "competicion" && d.valor === "ALL"),
  )
  .map((d) => ({
    clave: d.clave,
    etiqueta: d.etiqueta,
    texto: d.texto ? d.texto(d.valor) : d.valor,
    quitar: () => d.poner(d.porDefecto ?? "ALL"),
  }));

/* «Quitar filtros» no toca si se quiere ver la pretemporada o no. */
const quitaFiltros = () =>
  dimensiones.forEach((d) => {
    if (d.clave === "competicion") {
      if (d.valor !== "ALL") d.poner(SIN_PRETEMPORADA);
    } else {
      d.poner("ALL");
    }
  });

/* Si con la liga sola no queda nada pero con la pretemporada sí, se dice. */
const vacioSinPretemporada =
  filtered.length === 0 &&
  competicionFilter === SIN_PRETEMPORADA &&
  sin("competicion").length > 0;

/*
| Este partido frente a los anteriores (11/10/2026).
|
| La jornada elegida —o la última, si se está viendo «Todas»— al lado de la
| media por partido de las anteriores de la misma competición. Entra todo lo
| filtrado menos la propia jornada: con «sólo córners» puesto, la media es
| también de córners. Una jornada anterior que con esos filtros se queda sin
| acciones no entra en la media, o un rival pinchado la hundiría a cero.
*/
const jornadaComparada = jornada === "ALL" ? ultimaJornada(jornadas) : jornada;
const filasSinJornada = sin("jornada");
const filasDeJornada = (clave: string) =>
  filasSinJornada.filter((r) => r.contexto.jornada.clave === clave);

const comparativa = (() => {
  const elegida = jornadas.find((una) => una.clave === jornadaComparada);

  if (!elegida) return null;

  const actual = filasDeJornada(elegida.clave);
  const anteriores = jornadasAnteriores(jornadas, elegida.clave)
    .map((una) => filasDeJornada(una.clave))
    .filter((filas) => filas.length > 0);
  const rivalDe = rows.find((r) => r.contexto.jornada.clave === elegida.clave)?.rival;

  /* Las mismas cuentas que las tarjetas y el análisis: las de `LECTOR`. */
  const total = (filas: Row[]) => filas.length;
  const remates = (filas: Row[]) => filas.filter(LECTOR.remate).length;
  const goles = (filas: Row[]) => filas.filter(LECTOR.gol).length;
  const peligro = (filas: Row[]) => filas.filter(LECTOR.peligro).length;
  const xg = (filas: Row[]) => filas.reduce((a, r) => a + r.xg, 0);

  /* Las últimas cinco jornadas, la elegida incluida: tendencia y no un punto. */
  const ultimas = [...jornadasAnteriores(jornadas, elegida.clave), elegida]
    .map((una) => ({ una, filas: filasDeJornada(una.clave) }))
    .filter((j) => j.filas.length > 0)
    .slice(-5);
  const tira = {
    jornadas: ultimas.map((j) => j.una.etiqueta),
    filas: [
      { clave: "acciones", nombre: "Acciones", valores: ultimas.map((j) => total(j.filas)) },
      { clave: "remates", nombre: "Remates", valores: ultimas.map((j) => remates(j.filas)) },
      { clave: "xg", nombre: "Goles esperados", valores: ultimas.map((j) => xg(j.filas)), formato: unDecimal },
    ],
  };

  const metricas: MetricaComparada[] = [
    {
      clave: "acciones",
      nombre: "Acciones",
      actual: total(actual),
      media: mediaPorPartido(anteriores, total),
      rango: rangoDe(anteriores, total),
      /* 16/11/2026 (jueces): lanzar menos no es peor por sí solo (depende de
         cuánto se ataca); como el número de saques en /throw-ins, no se juzga. */
      mejorAlto: null,
      pie: `córners y faltas lanzados · muestra de ${anteriores.length === 1 ? "1 partido" : `${anteriores.length} partidos`}`,
    },
    {
      clave: "remates",
      nombre: "Remates",
      actual: remates(actual),
      media: mediaPorPartido(anteriores, remates),
      rango: rangoDe(anteriores, remates),
      mejorAlto: true,
      de: total(actual),
    },
    {
      clave: "conRemate",
      nombre: "Acciones con remate",
      actual: porcentajeDe(actual, remates, total),
      media: porcentajeAgregado(anteriores, remates, total),
      rango: rangoDe(anteriores, (filas) => porcentajeDe(filas, remates, total)),
      formato: formatoPorcentaje,
      mejorAlto: true,
      n: remates(actual),
      de: total(actual),
    },
    {
      clave: "xg",
      nombre: "Goles esperados generados",
      actual: xg(actual),
      media: mediaPorPartido(anteriores, xg),
      rango: rangoDe(anteriores, xg),
      formato: unDecimal,
      mejorAlto: true,
      de: total(actual),
    },
    {
      clave: "goles",
      nombre: "Goles",
      actual: goles(actual),
      media: mediaPorPartido(anteriores, goles),
      rango: rangoDe(anteriores, goles),
      mejorAlto: true,
      de: total(actual),
    },
    {
      clave: "peligro",
      nombre: "Gol u ocasión",
      actual: porcentajeDe(actual, peligro, total),
      media: porcentajeAgregado(anteriores, peligro, total),
      rango: rangoDe(anteriores, (filas) => porcentajeDe(filas, peligro, total)),
      formato: formatoPorcentaje,
      mejorAlto: true,
      n: peligro(actual),
      de: total(actual),
      pie: "más es mejor",
    },
  ];

  return {
    partido: rivalDe ? `${elegida.etiqueta} · ${nombreCorto(rivalDe)}` : elegida.etiqueta,
    anteriores: anteriores.length,
    /* Las filas de esas jornadas: la lectura de cabecera se compara con ellas (30/10/2026). */
    filasAnteriores: anteriores.flat(),
    metricas,
    tira,
  };
})();

/*
| 16/11/2026 (jueces, ronda 18): para la franja de lo relacionado. El rival
| del partido que se mira (el elegido, o el de la jornada elegida), la
| jornada en palabras y la última de liga que tiene la hoja: si el
| calendario ya jugó otra, la franja lo dice.
*/
const rivalAnalizado =
  rival !== "ALL"
    ? rival
    : jornada !== "ALL"
      ? rows.find((r) => r.contexto.jornada.clave === jornada)?.rival ?? ""
      : rows.find((r) => r.contexto.jornada.clave === jornadaMarca)?.rival ?? "";
const etiquetaAnalizada = jornadas.find((una) => una.clave === jornadaMarca)?.etiqueta;
const numeroEnHoja = jornadas.reduce<number | null>(
  (max, una) => (una.competicion === "liga" && una.numero != null && (max === null || una.numero > max) ? una.numero : max),
  null,
);
/* El sacador y el rematador son nuestros: a su ficha individual. */
const fichaNuestra = (nombre: string) => `/individual?nombre=${encodeURIComponent(nombre)}`;

/* Con una jornada puesta, elegir un rival de otra dejaría la página vacía:
   en ese caso se suelta la jornada, que lo que se quiere ver es el rival. */
const elegirRival = (elegido: string) => {
  if (!elegido || elegido === rival) {
    setRival("ALL");

    return;
  }

  setRival(elegido);

  if (
    jornada !== "ALL" &&
    !rows.some((r) => r.rival === elegido && r.contexto.jornada.clave === jornada)
  ) {
    setJornada("ALL");
  }
};

/* Lo mismo al cambiar de competición: si la jornada elegida no es de ésa
   (un amistoso al quitar la pretemporada), la jornada se suelta. */
const elegirCompeticion = (v: string) => {
  setCompeticionFilter(v);

  const elegida = jornadas.find((una) => una.clave === jornada);
  const cabe =
    !elegida ||
    v === "ALL" ||
    (v === SIN_PRETEMPORADA ? elegida.competicion !== "amistoso" : elegida.competicion === v);

  if (!cabe) setJornada("ALL");
};

  const shots = filtered.filter(
  (r) =>
    r.tipoRemate &&
    ![
      "",
      "No Remate",
      "No aplica",
    ].includes(r.tipoRemate)
).length;

/* Sólo «Gol» (del Castilla): con includes("gol") contaba también un «Gol Rival». */
const goals = filtered.filter((r) => normalizaResultado(r.resultadoFinal) === "Gol").length;

const totalXg = filtered.reduce(
  (a, b) => a + b.xg,
  0
);

/* Lo que se escribe en el PDF como «Filtros aplicados». */
const activeFilters = [
  ...(hayPretemporada && competicionFilter === SIN_PRETEMPORADA
    ? [{ label: "Competición", value: `${rotuloOficial} (sin pretemporada)` }]
    : []),
  ...chips
    .filter((c) => !(c.clave === "competicion" && competicionFilter === SIN_PRETEMPORADA))
    .map((c) => ({ label: c.etiqueta, value: c.texto })),
];
/*
| 17/12/2026 (estilo visual común, 2.ª vuelta, fútbol y marketing): la serie de
| cada tarjeta, partido a partido (orden de calendario; el último partido, en
| oro; la raya, la media de los demás). Las mismas filas que la tarjeta.
*/
const serieTarjeta = (valor: (filas: typeof filtered) => number, texto: (v: number) => string): { serie: PuntoMini[]; media: number | null } => {
  const porJ = jornadas
    .map((j) => ({ j, filas: filtered.filter((r) => r.contexto.jornada.clave === j.clave) }))
    .filter((x) => x.filas.length);
  const serie = porJ.map(({ j, filas }) => {
    const v = valor(filas);
    return { v, actual: j.clave === jornadaMarca, titulo: `${j.corto}: ${texto(v)}` };
  });
  const otros = serie.filter((x) => !x.actual).map((x) => x.v);
  return { serie, media: otros.length ? otros.reduce((a, b) => a + b, 0) / otros.length : null };
};
/*
| 27/12/2026 (jueces, fútbol, análisis y marketing): el «−80 % vs mediana» sale
| de Opta y iba pegado a la cifra de la hoja (2 goles), cuando Opta cuenta 1.
| Ahora el % va con SU cifra y su fuente: «Opta, sin penaltis: 1 · ▼ −80 %».
*/
const deltaOpta = (clave: string) => {
  const d = deltaGrupo(clave);
  if (!d) return null;
  return (
    <>
      <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-white/60">
        Opta, sin penaltis: {d.valorTexto}
        {d.unidad ? ` ${d.unidad === "por partido" ? "/ partido" : d.unidad === "en la temporada" ? "" : d.unidad}` : ""}
      </span>
      <span className="whitespace-nowrap">
        <Delta pct={d.pct} sentido={d.mejorAlto === true ? "mas" : d.mejorAlto === false ? "menos" : null} sufijo=" vs mediana" />
      </span>
    </>
  );
};

const metrics = {
  total: filtered.length,

  xg: totalXg,

  shots,

  goals,

  conversion:
    shots > 0
      ? (goals / shots) * 100
      : 0,

  xgAccion:
    filtered.length > 0
      ? totalXg /
        filtered.length
      : 0,
};
  const tipoAccion =
    countBy(sin("tipoAccion"), "tipoAccion");

  const zonaCaida =
    countBy(sin("zonaCaida"), "zonaCaida");

  const tipoCarrera =
    countBy(sin("tipoCarrera"), "tipoCarrera");

  const defensa =
    countBy(sin("defensa"), "defensaRival");

  const sacadorData =
    useMemo(() => {
      const grouped:
        Record<
          string,
          { xg: number }
        > = {};

      filasSacador.forEach((r) => {
        const k =
          r.sacador || "Unknown";

        if (!grouped[k]) {
          grouped[k] = {
            xg: 0,
          };
        }

        grouped[k].xg += r.xg;
      });

      return Object.entries(
        grouped
      ).map(([name, v]) => ({
        name,
        xg: +v.xg.toFixed(2),
      }));
    }, [filasSacador]);

  const xgByTipoAccion =
  useMemo(() => {
    const grouped: Record<
      string,
      number
    > = {};

    filasTipoAccion.forEach((r) => {
      const k =
        r.tipoAccion || "Sin dato";

      grouped[k] =
        (grouped[k] || 0) +
        r.xg;
    });

    return Object.entries(
      grouped
    )
      .map(
        ([name, total]) => ({
          name,
          total:
            +total.toFixed(2),
        })
      )
      .sort(
        (a, b) =>
          b.total - a.total
      );
  }, [filasTipoAccion]);
  const rematadoresData =
  useMemo(() => {
    const grouped: Record<
      string,
      number
    > = {};

    filasRematador
  .filter(
    (r) =>
      r.rematador &&
      ![
        "nadie",
        "no aplica",
        "no",
        "no remate",
        "sin remate",
        "-",
      ].includes(
        r.rematador.trim().toLowerCase()
      )
  )
      .forEach((r) => {
        grouped[r.rematador] =
          (grouped[r.rematador] || 0) +
          r.xg;
      });

    return Object.entries(grouped)
      .map(([name, xg]) => ({
        name,
        xg: +xg.toFixed(2),
      }))
      .sort(
        (a, b) => b.xg - a.xg
      );
  }, [filasRematador]);

const zonaRemateData =
  countBy(
    sin("zonaRemate")
      .filter((r) => r.zonaRemate)
      /* Una sola porción por zona: «Segundo Palo» cuenta en «2P». */
      .map((r) => ({ ...r, zonaRemate: zonaRemateCorta(r.zonaRemate) })),
    "zonaRemate"
  );
  
const totalZonaRemate =
  zonaRemateData.reduce(
    (acc, item) => acc + item.total,
    0
  );
const segundoBalonData =
  countBy(
    sin("segundoBalon").filter(
      (r) => r.segundoBalon
    ),
    "segundoBalon"
  );
const totalSegundoBalon =
  segundoBalonData.reduce(
    (acc, item) => acc + item.total,
    0
  );
const tipoEnvioData =
  useMemo(() => {
    const grouped: Record<
      string,
      number
    > = {};

    filasEnvio.forEach((r) => {
      if (!r.tipoEnvio) return;

      grouped[r.tipoEnvio] =
        (grouped[r.tipoEnvio] || 0) +
        r.xg;
    });

    return Object.entries(grouped)
      .map(
        ([name, total]) => ({
          name,
          total:
            +total.toFixed(2),
        })
      )
      .sort(
        (a, b) =>
          b.total - a.total
      );
  }, [filasEnvio]); 
  
const rivalesData =
  useMemo(() => {
    const grouped: Record<
      string,
      number
    > = {};

    filasRival.forEach((r) => {
      if (!r.rival) return;

      grouped[r.rival] =
        (grouped[r.rival] || 0) +
        r.xg;
    });

    return Object.entries(grouped)
      .map(([name, total]) => ({
        name,
        total:
          +total.toFixed(2),
      }))
      .sort(
        (a, b) =>
          b.total - a.total
      )
      .slice(0, 8);
  }, [filasRival]);

const xgZonaCaida =
  useMemo(() => {
    const grouped: Record<
      string,
      number
    > = {};

    filasZonaCaida.forEach((r) => {
      if (!r.zonaCaida) return;

      // Las superioridades (3v2, 2v1...) tienen su propio panel:
      // no son zonas del área y ensucian esta comparativa.
      if (esSuperioridad(r.zonaCaida)) return;

      grouped[r.zonaCaida] =
        (grouped[r.zonaCaida] || 0) +
        r.xg;
    });

    return Object.entries(grouped)
      .map(([name, total]) => ({
        name,
        total:
          +total.toFixed(2),
      }))
      .sort(
        (a, b) =>
          b.total - a.total
      );
  }, [filasZonaCaida]);

// Desglose completo del resultado final (Gol / Ocasión / ABP / Nada / Transición Rival)
const resultadoData = useMemo(() => {
  const orden = [
    "Gol",
    "Ocasión",
    "ABP",
    "Nada",
    "Transición Rival",
  ];

  const grouped: Record<string, number> = {};

  filasResultado.forEach((r) => {
    const k = normalizaResultado(r.resultadoFinal);
    grouped[k] = (grouped[k] || 0) + 1;
  });

  return orden
    .filter((name) => grouped[name] > 0)
    .map((name) => ({
      name,
      total: grouped[name],
    }));
}, [filasResultado]);

// Acciones que terminan produciendo peligro (gol u ocasión)
const accionesPeligrosas = filtered.filter((r) => {
  const res = normalizaResultado(r.resultadoFinal);
  return res === "Gol" || res === "Ocasión";
}).length;

const tasaPeligro =
  filtered.length > 0
    ? (accionesPeligrosas / filtered.length) * 100
    : 0;

/* El panel de «Resultado final» se pinta sin su propio filtro: su frase y su
   porcentaje central salen de esas mismas filas, o al elegir «Gol» diría
   siempre 100 %. */
const peligrosasResultado = filasResultado.filter(LECTOR.peligro).length;
const tasaPeligroResultado = filasResultado.length
  ? (peligrosasResultado / filasResultado.length) * 100
  : 0;

/* El sacador que más xG suma con lo que se está viendo. */
const mejorSacadorBruto = [...sin()]
  .reduce((acc, r) => {
    if (!r.sacador) return acc;
    const previo = acc.find((uno) => uno.name === r.sacador);
    if (previo) previo.xg += r.xg;
    else acc.push({ name: r.sacador, xg: r.xg });
    return acc;
  }, [] as { name: string; xg: number }[])
  .sort((a, b) => b.xg - a.xg)[0]?.name;

/* 29/10/2026: si no supera la media del equipo en al menos 0,02 por envío, no
   lleva a ninguna decisión y ni la tarjeta ni la frase salen. */
const mejorSacador = (() => {
  if (!mejorSacadorBruto) return undefined;
  const conSacador = sin().filter((r) => r.sacador);
  const suyas = conSacador.filter((r) => r.sacador === mejorSacadorBruto);
  if (!suyas.length || !conSacador.length) return undefined;
  const suyo = suyas.reduce((t, r) => t + r.xg, 0) / suyas.length;
  const medio = conSacador.reduce((t, r) => t + r.xg, 0) / conSacador.length;
  return suyo - medio >= 0.02 ? mejorSacadorBruto : undefined;
})();

/* Su base: de cuántos envíos sale. Con pocos es una tendencia, no un dato. */
const baseSacador = (() => {
  if (!mejorSacador) return "";
  const conSacador = sin().filter((r) => r.sacador);
  const suyas = conSacador.filter((r) => r.sacador === mejorSacador);
  const suyos = suyas.length;
  const xgEnvio = suyos ? suyas.reduce((t, r) => t + r.xg, 0) / suyos : 0;
  const xgMedio = conSacador.length ? conSacador.reduce((t, r) => t + r.xg, 0) / conSacador.length : 0;
  /* 29/10/2026: «goles esperados», no «xG»; con menos de 5, «indicio» como en el resto de la pantalla. */
  return `${dosDecimales(xgEnvio)} goles esperados por envío frente a ${dosDecimales(xgMedio)} de media del equipo · ${suyos} de ${conSacador.length} envíos${
    conSacador.length < 5 ? " · indicio" : ""
  }`;
})();

// Calidad del envío (1-4) frente al peligro que genera
const calidadEnvioData = useMemo(() => {
  const grouped: Record<
    number,
    { total: number; xg: number; remates: number }
  > = {};

  filasCalidad.forEach((r) => {
    if (!r.calidadEnvio) return;

    if (!grouped[r.calidadEnvio]) {
      grouped[r.calidadEnvio] = {
        total: 0,
        xg: 0,
        remates: 0,
      };
    }

    grouped[r.calidadEnvio].total += 1;
    grouped[r.calidadEnvio].xg += r.xg;

    if (
      r.tipoRemate &&
      !["", "No Remate", "No aplica"].includes(r.tipoRemate)
    ) {
      grouped[r.calidadEnvio].remates += 1;
    }
  });

  return Object.entries(grouped)
    .map(([calidad, v]) => ({
      name: `Calidad ${calidad}`,
      total: v.total,
      xg: +v.xg.toFixed(2),
      remates: v.remates,
      pctRemate: +((v.remates / v.total) * 100).toFixed(1),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}, [filasCalidad]);

// Superioridades generadas en el juego en corto (3v2, 2v1...)
const superioridadData = useMemo(() => {
  const grouped: Record<
    string,
    { total: number; xg: number; goles: number }
  > = {};

  filasZonaCaida
    .filter((r) => esSuperioridad(r.zonaCaida))
    .forEach((r) => {
      const k = r.zonaCaida.trim();

      if (!grouped[k]) {
        grouped[k] = { total: 0, xg: 0, goles: 0 };
      }

      grouped[k].total += 1;
      grouped[k].xg += r.xg;

      if (normalizaResultado(r.resultadoFinal) === "Gol") {
        grouped[k].goles += 1;
      }
    });

  return Object.entries(grouped)
    .map(([name, v]) => ({
      name,
      total: v.total,
      xg: +v.xg.toFixed(2),
      goles: v.goles,
    }))
    .sort((a, b) => b.total - a.total);
}, [filasZonaCaida]);

// Estructura de la jugada: atacantes y bloqueadores frente al xG generado
const estructuraData = useMemo(() => {
  const grouped: Record<
    number,
    { total: number; xg: number; bloqueadores: number }
  > = {};

  filasAtacantes.forEach((r) => {
    if (!r.nAtacantes) return;

    if (!grouped[r.nAtacantes]) {
      grouped[r.nAtacantes] = {
        total: 0,
        xg: 0,
        bloqueadores: 0,
      };
    }

    grouped[r.nAtacantes].total += 1;
    grouped[r.nAtacantes].xg += r.xg;
    grouped[r.nAtacantes].bloqueadores += r.nBloqueadores;
  });

  return Object.entries(grouped)
    .map(([atacantes, v]) => ({
      name: `${atacantes} atacantes`,
      total: v.total,
      xgMedio: +(v.xg / v.total).toFixed(3),
      bloqueadoresMedio: +(
        v.bloqueadores / v.total
      ).toFixed(1),
    }))
    .sort(
      (a, b) => parseInt(a.name) - parseInt(b.name)
    );
}, [filasAtacantes]);
const totalTipoCarrera =
  tipoCarrera.reduce(
    (acc, item) => acc + item.total,
    0
  );
  /*
  | Lo que pasa en cada cuarto de hora.
  |
  | Las acciones sin minuto anotado se dejan fuera —si no, todas caerían en el
  | primer tramo y parecería que el equipo saca veinte córners en el minuto 0—
  | y se dice cuántas son, que es lo honesto: el minutaje se está empezando a
  | registrar ahora y media hoja todavía no lo trae.
  |
  | Además del recuento va el **peligro**: un tramo con muchos córners y ningún
  | remate no dice lo mismo que uno con tres y dos ocasiones, y era justo lo
  | que no se podía ver.
  */
  const conMinuto = filasTramo.filter(
    (r) => r.contexto.minuto.tramo !== null
  );

  const sinMinuto =
    filasTramo.length - conMinuto.length;

  const esGol = (r: Row) => normalizaResultado(r.resultadoFinal) === "Gol";

  const esRemate = (r: Row) =>
    Boolean(r.tipoRemate) &&
    !["", "No Remate", "No aplica"].includes(r.tipoRemate);

  const timeline = TRAMOS.map((tramo) => {
    const dentro = conMinuto.filter(
      (r) => r.contexto.minuto.tramo === tramo.key
    );

    return {
      tramo: tramo.label,
      key: tramo.key,
      total: dentro.length,
      remates: dentro.filter(esRemate).length,
      goles: dentro.filter(esGol).length,
      xg: Number(
        dentro.reduce((suma, r) => suma + r.xg, 0).toFixed(2)
      ),
    };
  });

  /*
  | Qué da de sí cada rutina ensayada.
  |
  | La columna «Rutina» de la hoja es el nombre con el que el cuerpo técnico
  | llama a la jugada que se entrena («CORTO PARA GOLPEO DESDE FRONTAL»), y no
  | se miraba en ninguna parte: estaba escrita y no se leía. Aquí se ordenan
  | por peligro, que es lo que decide cuál se repite el jueves.
  */
  const porRutina = useMemo(() => {
    const grupos = new Map<string, Row[]>();

    filasRutina.forEach((r) => {
      if (!r.rutina) return;

      grupos.set(r.rutina, [...(grupos.get(r.rutina) ?? []), r]);
    });

    return [...grupos.entries()]
      .map(([nombre, dentro]) => {
        const remates = dentro.filter(
          (r) =>
            Boolean(r.tipoRemate) &&
            !["", "No Remate", "No aplica"].includes(r.tipoRemate)
        ).length;

        return {
          nombre,
          total: dentro.length,
          remates,
          goles: dentro.filter((r) => normalizaResultado(r.resultadoFinal) === "Gol").length,
          xg: Number(dentro.reduce((suma, r) => suma + r.xg, 0).toFixed(2)),
          rematePct: dentro.length ? (remates / dentro.length) * 100 : 0,
        };
      })
      .sort((a, b) => b.xg - a.xg || b.total - a.total);
  }, [filasRutina]);

  const sinRutina = filasRutina.filter((r) => !r.rutina).length;

  /*
  | Y lo mismo según cómo iba el partido.
  |
  | Es la lectura que abre el marcador: un equipo saca más córners cuando va
  | perdiendo, pero lo que interesa es si además le rinden. Las acciones sin
  | marcador anotado quedan fuera y se cuentan aparte, igual que arriba.
  */
  const conMarcador = filasEstado.filter(
    (r) => r.contexto.marcador.estado !== null
  );

  const sinMarcador = filasEstado.length - conMarcador.length;

  const porMarcador = ESTADOS.map((estado) => {
    const dentro = conMarcador.filter(
      (r) => r.contexto.marcador.estado === estado.key
    );

    return {
      estado: estado.label,
      key: estado.key,
      total: dentro.length,
      remates: dentro.filter(esRemate).length,
      goles: dentro.filter(esGol).length,
      xg: Number(
        dentro.reduce((suma, r) => suma + r.xg, 0).toFixed(2)
      ),
    };
  });
   const pieLegendProps: Partial<LegendProps> = {
  layout: isMobile
    ? "horizontal"
    : "vertical",

  verticalAlign: isMobile
    ? "bottom"
    : "middle",

  align: isMobile
    ? "center"
    : "right",

  iconSize: 10,

  wrapperStyle: {
    fontSize: 11,
    color: "#CBD5E1",
    lineHeight: "18px",
    paddingLeft: 20,
  },
};
/* El PDF captura cada gráfico por su id: con las pestañas, se enseñan todos un momento. */
/*
| En segundo plano (08/11/2026), como las de ABP. Fotografía los gráficos que
| hay en la pantalla (`pantalla: true`): mientras tanto los enlaces esperan, y
| en cuanto están hechas las fotos se suelta la pantalla. La tabla, el pie y
| bajar el fichero siguen aunque se cambie de página; la píldora enseña por
| dónde va y avisa al terminar.
*/
const exportaPDF = () => {
  const titulo = "PDF · ABP ofensivo";

  if (descargaEnMarcha(titulo)) return;

  encargaDescarga({
    titulo,
    vuelta: window.location.pathname + window.location.search,
    pantalla: true,
    tarea: async ({ avanza, sueltaPantalla }) => {
      let soltada = false;

      const suelta = () => {
        if (soltada) return;

        soltada = true;
        setTodoVisible(false);
        sueltaPantalla();
      };

      setTodoVisible(true);

      try {
        avanza("Preparando los gráficos…", 0.02);
        await new Promise((resolve) => setTimeout(resolve, 1400));

        return await downloadPDF({ alFotos: suelta, avanza });
      } finally {
        suelta();
      }
    },
  });
};

const downloadPDF = async ({
  alFotos,
  avanza,
}: {
  alFotos: () => void;
  avanza: (texto: string, fraccion?: number) => void;
}) => {
  /*
  | El motor de PDF llega al pulsar, no al abrir la pantalla.
  |
  | `jspdf` con su `autotable` y `html-to-image` son medio mega de
  | JavaScript que solo hace falta cuando alguien pide el informe. Importados
  | arriba viajaban en el paquete de la pantalla, y había que bajarlos y
  | compilarlos antes de poder pintar la primera tabla.
  */
  const [{ default: jsPDF }, { default: autoTable }, { capturaNodo }] =
    await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
      import("@/lib/export/captura"),
    ]);

  const doc = new jsPDF("l", "mm", "a4");

  const PAGE_W = 297;
  const PAGE_H = 210;

  const paintPage = () => {
    doc.setDrawColor(200, 169, 107);
    doc.setLineWidth(0.5);

    doc.line(
      10,
      10,
      PAGE_W - 10,
      10
    );

    doc.line(
      10,
      PAGE_H - 10,
      PAGE_W - 10,
      PAGE_H - 10
    );
  };

  const logo = await fetch("/logo.png")
    .then((r) => r.blob())
    .then(
      (blob) =>
        new Promise<string>((resolve) => {
          const reader =
            new FileReader();

          reader.onloadend = () =>
            resolve(
              reader.result as string
            );

          reader.readAsDataURL(blob);
        })
    );

  // ===================================================
  // PORTADA
  // ===================================================

  paintPage();

  doc.addImage(
    logo,
    "PNG",
    220,
    20,
    50,
    50
  );
doc.setTextColor(
  120,
  120,
  120
);

doc.setFontSize(10);

doc.text(
  new Date().toLocaleDateString(),
  220,
  78
);

  doc.text(
    "ABP OFENSIVO",
    20,
    30
  );

  doc.setFontSize(14);

  doc.text(
    "Informe Automático",
    20,
    40
  );

  doc.setDrawColor(
    200,
    169,
    107
  );

  doc.line(
    20,
    45,
    120,
    45
  );

  doc.setTextColor(
    120,
    120,
    120
  );

  doc.setFontSize(10);

  doc.text(
    "Real Madrid Castilla · Análisis ABP Ofensivo",
    20,
    52
  );

  // ==========================================
  // KPIs
  // ==========================================

  const cards = [
    [
      "ABP",
      metrics.total.toString(),
    ],
    [
      "xG",
      metrics.xg.toFixed(2),
    ],
    [
      "Remates",
      metrics.shots.toString(),
    ],
    [
      "Goles",
      metrics.goals.toString(),
    ],
    [
      "Conversión",
      `${metrics.conversion.toFixed(
        1
      )}%`,
    ],
  ];

  cards.forEach(
    ([title, value], i) => {
      const x =
        20 + i * 50;

      doc.setFillColor(
        245,
        245,
        245
      );

      doc.roundedRect(
        x,
        70,
        42,
        28,
        3,
        3,
        "F"
      );

      doc.setTextColor(
        120,
        120,
        120
      );

      doc.setFontSize(9);

      doc.text(
        title,
        x + 3,
        79
      );

      doc.setTextColor(
        0,
        0,
        0
      );

      doc.setFontSize(16);

      doc.text(
        value,
        x + 3,
        92
      );
    }
  );
  const miniCards = [
  [
    "xG / Acción",
    metrics.xgAccion.toFixed(2),
  ],
  /* 29/10/2026: sin sacador con dato no hay tarjeta (antes salía «-»). */
  ...(mejorSacador ? [["Sacador con más goles esperados", mejorSacador]] : []),
  [
    "Remates / ABP",
    (
      metrics.shots /
      Math.max(
        metrics.total,
        1
      )
    ).toFixed(2),
  ],
  [
    "Goles / ABP",
    (
      metrics.goals /
      Math.max(
        metrics.total,
        1
      )
    ).toFixed(2),
  ],
];

miniCards.forEach(
  ([title, value], i) => {
    const x =
      20 + i * 63;

    doc.setFillColor(
      250,
      250,
      250
    );

    doc.roundedRect(
      x,
      102,
      55,
      14,
      2,
      2,
      "F"
    );

    doc.setTextColor(
      100,
      100,
      100
    );

    doc.setFontSize(7);

    doc.text(
      title,
      x + 2,
      108
    );

    doc.setTextColor(
      0,
      0,
      0
    );

    doc.setFontSize(8);

    doc.text(
      String(value),
      x + 2,
      113
    );
  }
);

  // ==========================================
  // FILTROS
  // ==========================================

const filtros =
  activeFilters
    .filter(
      (f) => f.value !== "ALL"
    )
    .map(
      (f) =>
        `${f.label}: ${f.value}`
    );

const filtrosTexto =
  filtros.length
    ? filtros
    : [
        "Temporada completa",
        "Todas las ABP ofensivas",
        "Todos los rivales",
        "Todos los jugadores",
      ];

doc.setFillColor(
  248,
  248,
  248
);

doc.roundedRect(
  20,
  118,
  105,
  60,
  3,
  3,
  "F"
);

doc.setTextColor(
  200,
  169,
  107
);

doc.setFontSize(14);

doc.text(
  "Filtros Aplicados",
  25,
  128
);

doc.setTextColor(
  0,
  0,
  0
);

doc.setFontSize(10);

filtrosTexto.forEach(
  (f, i) => {
    doc.text(
      `• ${f}`,
      28,
      138 + i * 6
    );
  }
);

  // ==========================================
  // RESUMEN EJECUTIVO
  // ==========================================

  doc.setFillColor(
  248,
  248,
  248
);

doc.roundedRect(
  145,
  118,
  115,
  60,
  3,
  3,
  "F"
);

doc.setTextColor(
  200,
  169,
  107
);

doc.setFontSize(14);

doc.text(
  "Resumen Ejecutivo",
  150,
  128
);

doc.setTextColor(
  0,
  0,
  0
);

doc.setFontSize(10);

const resumen = [
  `• ${metrics.total} acciones ABP ofensivas analizadas`,
  `• ${metrics.xg.toFixed(2).replace(".", ",")} goles esperados generados`,
  `• Conversión del ${metrics.conversion.toFixed(1)}%`,
  `• ${metrics.shots} remates totales`,
  `• ${metrics.goals} goles obtenidos`,
  ...(mejorSacador ? [`• Sacador con más goles esperados: ${mejorSacador}`] : []),
  `• Goles esperados por acción: ${metrics.xgAccion.toFixed(2).replace(".", ",")}`,
  `• ${tasaPeligro.toFixed(1)}% acaban en gol u ocasión`,
];

resumen.forEach(
  (txt, i) => {
    doc.text(
      txt,
      150,
      138 + i * 6
    );
  }
);

  // ===================================================
  // GRÁFICOS
  // ===================================================
// ==========================================
// MODO EXPORT PDF
// ==========================================

const chartNodes = document.querySelectorAll(
  "#grafico-tipo-accion, \
   #grafico-zona-caida, \
   #grafico-impacto-sacador, \
   #impacto-rematadores, \
   #grafico-xg-envio, \
   #grafico-zona-remate, \
   #grafico-segundo-balón, \
   #grafico-tipo-carrera, \
   #grafico-defensa-rival, \
   #grafico-timeline, \
   #grafico-xg-tipo-accion, \
   #grafico-rivales-xg-concedido, \
   #grafico-xg-caida, \
   #grafico-calidad-envio, \
   #grafico-superioridad, \
   #grafico-estructura, \
   #grafico-conversión"
);

const originalStyles: Array<{
  el: SVGElement;
  fill: string | null;
  estilo: string;
  weight: string | null;
}> = [];

chartNodes.forEach((chart) => {
  chart
    .querySelectorAll(
      ".recharts-cartesian-axis-tick-value, .recharts-legend-item-text, .recharts-label-list text"
    )
    .forEach((el) => {
      const node = el as SVGElement;

      originalStyles.push({
        el: node,
        fill: node.getAttribute("fill"),
        estilo: node.style.fill,
        weight:
          node.getAttribute(
            "font-weight"
          ),
      });

      node.setAttribute(
        "fill",
        "#000000"
      );

      /* Las cifras junto a la barra llevan el color en `style`, que gana al
         atributo: sin esto salían blancas sobre el blanco del PDF (19/10/2026). */
      node.style.fill = "#000000";

      node.setAttribute(
        "font-weight",
        "700"
      );
    });
});
  const charts = [
    {
      id: "grafico-tipo-accion",
      title: "Tipo acción",
    },
    {
      id: "grafico-zona-caida",
      title: "Zona caída",
    },
    {
      id: "grafico-impacto-sacador",
      title: "Impacto sacador",
    },
    {
      id: "impacto-rematadores",
      title: "Rematadores",
    },
    {
      id: "grafico-xg-envio",
      title: "xG envío",
    },
    {
      id: "grafico-zona-remate",
      title: "Zona remate",
    },
    {
      id: "grafico-segundo-balón",
      title: "Segundo balón",
    },
    {
      id: "grafico-tipo-carrera",
      title: "Carrera",
    },
    {
      id: "grafico-defensa-rival",
      title: "Defensa rival",
    },
    {
      id: "grafico-timeline",
      title: "Timeline",
    },
    {
      id: "grafico-xg-tipo-accion",
      title: "xG acción",
    },
    {
      id: "grafico-rivales-xg-concedido",
      title: "Rivales xG",
    },
    {
      id: "grafico-xg-caida",
      title: "Zona caída",
    },
    {
      id: "grafico-zone-map",
      title: "Mapa de zonas",
    },
    {
      id: "grafico-calidad-envio",
      title: "Calidad envío",
    },
    {
      id: "grafico-superioridad",
      title: "Superioridad en corto",
    },
    {
      id: "grafico-estructura",
      title: "Estructura jugada",
    },
    {
      id: "grafico-conversión",
      title: "Resultado final",
    },
  ];

  const positions = [
  { x: 10, y: 28 },
  { x: 104, y: 28 },
  { x: 198, y: 28 },

  { x: 57, y: 112 },
  { x: 151, y: 112 },
];

  let index = 0;

while (index < charts.length) {
  doc.addPage();

  paintPage();

  for (
    let slot = 0;
    slot < 5 &&
    index < charts.length;
    slot++, index++
  ) {
    const chart =
      charts[index];

    avanza(`Gráfico ${index + 1} de ${charts.length}…`, 0.05 + (index / charts.length) * 0.8);

    const element =
      document.getElementById(
        chart.id
      );

    if (!element)
      continue;

    /* Por `capturaNodo`: en Safari la primera pasada salía sin la
       gráfica y en un iPad el lienzo a 3× se pasaba del tope. */
    const { dataUrl: image } =
      await capturaNodo(
        element,
        {
          backgroundColor:
            "#ffffff",
          pixelRatio: 3,
          cacheBust: true,
        }
      );

    const pos =
      positions[slot];

    doc.setFillColor(
      250,
      250,
      250
    );

    doc.roundedRect(
      pos.x - 2,
      pos.y - 10,
      92,
      82,
      3,
      3,
      "F"
    );

    doc.setTextColor(
      60,
      60,
      60
    );

    doc.setFontSize(10);

    doc.text(
      chart.title,
      pos.x,
      pos.y - 3
    );

    doc.addImage(
      image,
      "PNG",
      pos.x,
      pos.y,
      88,
      68
    );
  }
}

  /* Las fotos están hechas: los textos vuelven a su color y la pantalla queda
     libre. Lo que sigue (tabla, pie) ya no la mira. */
  originalStyles.forEach(({ el, fill, estilo, weight }) => {
    if (fill) el.setAttribute("fill", fill);

    el.style.fill = estilo;

    if (weight) el.setAttribute("font-weight", weight);
  });

  alFotos();
  avanza("Montando la tabla…", 0.9);

  // ===================================================
  // TABLA
  // ===================================================

  doc.addPage();

  paintPage();

  doc.setTextColor(
    200,
    169,
    107
  );

  doc.setFontSize(18);

  doc.text(
    "Detalle de Acciones",
    15,
    20
  );

  autoTable(doc, {
    startY: 28,
  pageBreak: "auto",

  rowPageBreak: "auto",
    didDrawPage: () => {
      paintPage();
    },

    head: [[
      "Rival",
      "Sacador",
      "Acción",
      "Zona",
      "Remate",
      "xG",
    ]],

    body: filtered.map((r) => [
  r.rival,
  r.sacador,
  r.tipoAccion,
  r.zonaCaida,
  r.tipoRemate,
  r.xg.toFixed(2),
]),

    theme: "striped",

   styles: {
  textColor:[30,30,30],
  fontSize:8,
  cellPadding:3,
  overflow:"linebreak",
},

    headStyles: {
      fillColor: [
        200,
        169,
        107,
      ],
      textColor: [0,0,0],
      fontStyle: "bold",
    },
    columnStyles: {
  0: { cellWidth: 45 }, // Rival
  1: { cellWidth: 35 }, // Sacador
  2: { cellWidth: 40 }, // Acción
  3: { cellWidth: 40 }, // Zona
  4: { cellWidth: 35 }, // Remate
  5: { cellWidth: 15 }, // xG
}, 
    alternateRowStyles: {
      fillColor: [
        245,
        245,
        245,
      ],
    },
  });

  // ===================================================
  // FOOTER
  // ===================================================

  const pages =
    doc.getNumberOfPages();

  for (
    let i = 1;
    i <= pages;
    i++
  ) {
    doc.setPage(i);

    doc.setTextColor(
      120,
      120,
      120
    );

    doc.setFontSize(8);

    doc.text(
      `Real Madrid Castilla · ABP Ofensivo · Página ${i}/${pages}`,
      PAGE_W / 2,
      PAGE_H - 4,
      {
        align: "center",
      }
    );
  }
  /* La fecha del nombre, la de aquí: con `toISOString` a pelo, un PDF
     sacado pasada la medianoche llevaba la del día anterior (19/10/2026). */
  const ahora = new Date();

  return {
    blob: doc.output("blob"),
    nombre: `ABP_Ofensivo_${new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10)}.pdf`,
  };
};

/*
| Las conclusiones de arriba: qué dice lo que se está viendo, no cómo se ha
| hecho. Salen de `filtered`, las mismas filas que pintan los gráficos, así
| que cambian con cada filtro.
*/
const textosExplicativos = useTextosExplicativos();

/*
| Cinco vistas (14/10/2026), las mismas en ofensivo y defensivo: el resumen,
| dónde cae y se remata, cómo se ejecuta, quién y contra quién, y cuándo. Los
| paneles se esconden (no se desmontan): el filtro cruzado sigue valiendo y,
| al descargar el PDF, se enseñan todos para que se capture cada gráfico.
*/
const [vista, setVista] = usePestanaUrl<"resumen" | "donde" | "como" | "quien" | "cuando" | "clips" | "opta">("vista", ["resumen", "donde", "como", "quien", "cuando", "clips", "opta"], "resumen");
const [todoVisible, setTodoVisible] = useState(false);
const oculto = (clave: string) => (todoVisible || vista === clave ? "" : "hidden");
/*
| VISUAL / DETALLE (16/11/2026, petición del analista). «Visual» (lo que se
| abre): cómo acaban, jornada a jornada, el mapa del área y la categoría, cada
| uno con su conclusión en el título (components/abp/VisualAbp.tsx). «Detalle»
| son las pestañas de siempre. Al descargar el PDF se enseña el detalle entero.
*/
const [vistaPantalla, setVistaPantalla] = useVistaAnalisis("setpieces");
const enVisual = vistaPantalla === "visual";
const soloVisual = enVisual && !todoVisible;

/* Las jornadas anteriores a la elegida, para atar la tarea a un dato. */
const anterioresConclusion = jornada !== "ALL" && comparativa ? comparativa.filasAnteriores : null;
const nAnterioresConclusion = comparativa?.anteriores ?? 0;

const conclusiones = (() => {
  if (!filtered.length) return [];

  const resultado = (r: Row) => normalizaResultado(r.resultadoFinal);
  const tasaPeligroDe = (grupo: Row[]) =>
    grupo.filter(LECTOR.peligro).length / grupo.length;

  const goles = filtered.filter((r) => resultado(r) === "Gol").length;
  const ocasiones = filtered.filter((r) => resultado(r) === "Ocasión").length;
  const xg = filtered.reduce((a, r) => a + r.xg, 0);
  const remates = filtered.filter(LECTOR.remate).length;

  /*
  | 07/11/2026 (jueces): la primera frase dice qué se lanzó (córners y
  | faltas, con su base), qué salió y explica «goles esperados» la primera
  | vez. Antes era «4 ABP: 0 ocasiones y 0 goles, 0 goles esperados».
  */
  const corners = filtered.filter((r) => /c[oó]rner/i.test(r.tipoAccion)).length;
  const faltas = filtered.filter((r) => /falta/i.test(r.tipoAccion)).length;
  const tipos = [corners ? plural(corners, "córner", "córners") : "", faltas ? plural(faltas, "falta", "faltas") : ""].filter(Boolean).join(" y ");
  const peligroN = ocasiones + goles;

  const frases: (string | null)[] = [
    `${plural(filtered.length, "ABP", "ABP")}${tipos ? ` (${tipos})` : ""}: ${
      peligroN === 0 ? "ninguna acaba en gol u ocasión" : `${peligroN} en gol u ocasión (${plural(goles, "gol", "goles")})`
    }, ${plural(remates, "remate", "remates")} y ${cifra(xg, 2)} goles esperados, la medida de la calidad de esos remates.`,
  ];

  /* El patrón de ejecución que domina, si lo hay, y qué dio antes. */
  const porPatron = new Map<string, Row[]>();

  filtered.forEach((r) => {
    const p = patronDeEnvio(r);

    if (p) porPatron.set(p, [...(porPatron.get(p) ?? []), r]);
  });

  const patrones = [...porPatron.entries()].sort((a, b) => b[1].length - a[1].length);
  const dominante =
    patrones[0] && patrones[0][1].length >= 2 && patrones[0][1].length * 2 > filtered.length && (patrones[1]?.[1].length ?? 0) < patrones[0][1].length
      ? { nombre: patrones[0][0], filas: patrones[0][1] }
      : null;
  const antesMismo = dominante && anterioresConclusion ? anterioresConclusion.filter((r) => patronDeEnvio(r) === dominante.nombre) : [];
  const antesRemate = antesMismo.filter(LECTOR.remate).length;

  if (dominante) {
    const conRemate = dominante.filas.filter(LECTOR.remate).length;

    frases.push(
      `${dominante.filas.length} de ${filtered.length} fueron ${dominante.nombre}${
        conRemate === 0 ? " y ninguna llegó a remate" : `; ${conRemate} con remate`
      }${
        antesMismo.length >= 3
          ? `. En las ${nAnterioresConclusion} jornadas anteriores, ese mismo patrón llegó a remate en ${antesRemate} de ${antesMismo.length}`
          : ""
      }.`,
    );
  }

  const zona = mejorGrupo(
    filtered,
    (r) => (esSuperioridad(r.zonaCaida) ? "" : r.zonaCaida),
    tasaPeligroDe,
  );

  /*
  | 20/11/2026 (jueces, ronda 4): «3 de 3» se leía como la lectura principal.
  | Con menos de 10 casos dice «tendencia» y va detrás de lo que tiene muestra.
  */
  const zonaCorta = zona && zona.valor > 0 && zona.n < 10;
  const fraseZona =
    zona && zona.valor > 0
      ? zonaCorta
        ? `Tendencia, ${zona.n} ${zona.n === 1 ? "caso" : "casos"}: cayendo en ${hablado(zona.nombre)}, ${Math.round(zona.valor * zona.n)} de ${zona.n} en gol u ocasión.`
        : `Más peligro cayendo en ${hablado(zona.nombre)}: ${Math.round(zona.valor * zona.n)} de ${zona.n} en gol u ocasión.`
      : null;

  if (fraseZona && !zonaCorta) frases.push(fraseZona);

  /* La rutina dice más que la intención; si no hay ninguna con muestra, la
     intención. */
  const rutina = mejorGrupo(filtered, (r) => r.rutina, tasaPeligroDe);
  const intencion = rutina && rutina.valor > 0
    ? null
    : mejorGrupo(filtered, (r) => r.intencion, tasaPeligroDe);

  /* 29/10/2026: «NADA» es el valor crudo de la hoja: se dice en llano. */
  const sinRutina = rutina ? /^(nada|ninguna|ninguno|sin rutina)?$/i.test(rutina.nombre.trim()) : false;

  if (rutina && rutina.valor > 0) {
    frases.push(
      sinRutina
        ? `Lo que más rinde es el envío sin rutina marcada (balón directo): ${Math.round(rutina.valor * rutina.n)} de ${rutina.n} en gol u ocasión${rutina.n < 10 ? " (indicio)" : ""}.`
        : rutina.n < MUESTRA_FIRME
          ? /* 20/11/2026 (jueces, ronda 5): con menos de 15 no es «la que más rinde», es una tendencia. */
            `Tendencia (pocas acciones): ${rutina.nombre.toLocaleLowerCase("es-ES")}, ${Math.round(rutina.valor * rutina.n)} de ${rutina.n} en gol u ocasión.`
          : `Rutina que más rinde: ${rutina.nombre}, ${Math.round(rutina.valor * rutina.n)} de ${rutina.n} en gol u ocasión.`,
    );
  } else if (intencion && intencion.valor > 0) {
    frases.push(
      `Intención más eficaz: ${intencion.nombre.toLowerCase()}, ${Math.round(intencion.valor * intencion.n)} de ${intencion.n} en gol u ocasión${intencion.n < 10 ? " (indicio)" : ""}.`,
    );
  }

  const lanzador = mejorGrupo(
    filtered,
    (r) => r.sacador,
    (grupo) => grupo.reduce((a, r) => a + r.xg, 0) / grupo.length,
  );

  const xgMedioEnvio = filtered.length ? xg / filtered.length : 0;

  if (lanzador && lanzador.valor > 0 && lanzador.valor - xgMedioEnvio >= 0.02) {
    frases.push(
      `Más goles esperados por envío: ${lanzador.nombre} (${cifra(lanzador.valor, 2)} en ${lanzador.n} envíos${lanzador.n < 5 ? ", tendencia" : ""}).`,
    );
  }

  const ganados = filtered.filter((r) => /gan/i.test(r.segundoBalon)).length;
  const perdidos = filtered.filter((r) => /perd/i.test(r.segundoBalon)).length;

  const minutosPerdidos = filtered
    .filter((r) => /perd/i.test(r.segundoBalon))
    .map((r) => r.contexto.minuto.minuto)
    .filter((m): m is number => m != null)
    .sort((a, b) => a - b);

  if (ganados + perdidos >= 3) {
    frases.push(
      perdidos >= ganados
        ? `Segundo balón: perdemos ${perdidos} de ${ganados + perdidos} segundos balones (${Math.round((perdidos / (ganados + perdidos)) * 100)} %)${minutosPerdidos.length ? `; al vídeo, minutos ${minutosPerdidos.map((m) => `${m}′`).join(", ")}` : ""}.`
        : `Segundo balón: ganamos ${ganados} de ${ganados + perdidos} segundos balones (${Math.round((ganados / (ganados + perdidos)) * 100)} %).`,
    );
  }

  const transiciones = filtered.filter(
    (r) => resultado(r) === "Transición Rival",
  ).length;

  if (transiciones > 0) {
    frases.push(
      `${plural(transiciones, "acción acaba", "acciones acaban")} en transición rival.`,
    );
  }

  /* Las conclusiones acaban en tarea: qué jugadas se ven en el vídeo de la
     semana. Con peligro, las que lo crearon; sin él, las que llegaron sin
     remate. Va fuera del recorte a cinco para que no se pierda. */
  const conPeligro = filtered.filter((r) => LECTOR.peligro(r) || LECTOR.remate(r));
  const paraVideo = conPeligro.length > 0 ? conPeligro : filtered;
  const minutosVideo = paraVideo
    .map((r) => r.contexto.minuto.minuto)
    .filter((m): m is number => m != null)
    .sort((a, b) => a - b);
  const cierre =
    minutosVideo.length > 0
      ? conPeligro.length > 0
        ? `Al vídeo de la semana: ${plural(conPeligro.length, "jugada", "jugadas")} con remate o peligro (${minutosVideo.map((m) => `${m}′`).join(", ")}), para repetir lo que funcionó.`
        : `Al vídeo de la semana: las ${filtered.length} acciones sin remate (${minutosVideo.map((m) => `${m}′`).join(", ")}).`
      : null;

  /*
  | La tarea, atada a un dato (07/11/2026, jueces): qué se entrena, qué se
  | cuenta en la tarea y el criterio, sacado de las jornadas anteriores. Con
  | menos de 15 acciones se dice «tendencia» y no se ordena.
  */
  const criterioRemate =
    anterioresConclusion && anterioresConclusion.length
      ? Math.round((anterioresConclusion.filter(LECTOR.remate).length / anterioresConclusion.length) * 100)
      : null;
  /*
  | 16/11/2026 (jueces): sin un patrón que pase de la mitad (2 córners cortos
  | de 5), la tarea sale igual del más repetido si nadie lo empata: «córner
  | corto (2 de 5) que acabe en centro al área». Y también cuando hubo
  | remates pero por debajo de la media de las jornadas anteriores.
  */
  const moda =
    dominante ??
    (patrones[0] && patrones[0][1].length >= 2 && (patrones[1]?.[1].length ?? 0) < patrones[0][1].length
      ? { nombre: patrones[0][0], filas: patrones[0][1] }
      : null);
  const tasaRemateHoy = filtered.length ? Math.round((remates / filtered.length) * 100) : 0;
  const tarea =
    moda && criterioRemate !== null && (remates === 0 || tasaRemateHoy < criterioRemate)
      ? `Qué entrenamos${filtered.length < MUESTRA_FIRME ? " (tendencia que vigilar)" : ""}: ${moda.nombre} (${moda.filas.length} de ${filtered.length}) ${/\bcort|\d+v\d+/i.test(moda.nombre) ? "que acabe en centro al área en dos toques" : "con desmarque y llegada al remate"}; se cuentan las acciones que acaban en remate · objetivo: ${criterioRemate} % con remate (media de las ${nAnterioresConclusion} jornadas anteriores; en esta jornada ${tasaRemateHoy} %).`
      : null;

  return [...[...frases, zonaCorta ? fraseZona : null].filter(Boolean).slice(0, 4), cierre, tarea].filter(Boolean);
})();

/* Las cuatro tarjetas de arriba (02/11/2026): qué funciona, qué falla y qué
   entrenar, cortando por lo que el cuerpo técnico puede cambiar en la
   semana —zona, rutina, envío—. Mismas filas filtradas que los gráficos. */
const lectura = useMemo(
  () =>
    lecturaRapida({
      filas: filtered,
      acierto: LECTOR.peligro,
      mejorAlto: true,
      jornada: LECTOR.jornada,
      dimensiones: [
        {
          nombre: "zona de caída",
          categoria: (r) => (esSuperioridad(r.zonaCaida) ? "" : r.zonaCaida),
          rotulo: hablado,
          entrenar: (v) => `Envíos a ${v}: precisión del envío y llegada al remate`,
        },
        {
          nombre: "rutina",
          categoria: (r) => r.rutina,
          rotulo: (v) => (/^(nada|ninguna|ninguno|sin rutina)$/i.test(v) ? "sin rutina (balón directo)" : v),
          /* 20/11/2026 (jueces, ronda 4): «Rutina sin rutina (balón directo)» no decía nada. */
          entrenar: (v) =>
            /^(nada|ninguna|ninguno|sin rutina)/i.test(v.trim()) || /^sin rutina/i.test(v)
              ? "Balón directo sin rutina: montar una rutina para ese envío"
              : `Rutina ${v}: repetir los movimientos o cambiarla`,
        },
        {
          nombre: "tipo de envío",
          categoria: (r) => r.tipoEnvio,
          entrenar: (v) => `Envío ${v.toLowerCase()}: ejecución del sacador`,
        },
        { nombre: "tipo de acción", categoria: (r) => r.tipoAccion, rotulo: hablado },
      ],
    }),
  [filtered],
);

/*
| 10/11/2026 (jueces): las conclusiones abren con un titular con verbo y
| dato, y cierran siempre en «Qué entrenamos» atado a la cifra: si la tarea
| del patrón dominante no sale, la toma de lo que falla en las tarjetas.
*/
/*
| 20/11/2026 (jueces, ronda 5): el titular repetía el recuento («94 acciones:
| 25 acaban…»). Cuando la tarea sale de lo que falla en las tarjetas, abre con
| la decisión y su base: «Balón directo sin rutina: 4 de 31 en gol u ocasión
| (13 %) frente a 21 de 62 (34 %) en el resto → montar una rutina…».
*/
const titularDecision = (() => {
  if (!filtered.length || !lectura?.entrenar) return undefined;
  if (conclusiones.some((c) => typeof c === "string" && c.startsWith("Qué entrenamos"))) return undefined;

  const h = lectura.entrenar.hallazgo;

  if (!h.n || !h.resto) return undefined;

  const pc = (k: number, n: number) => Math.round((k / n) * 100);
  const [que, ...accion] = lectura.entrenar.titulo.split(": ");

  /*
  | 27/11/2026 (jueces, ronda 10): «Tipo de acción: 13 de 59 … → Córner» se
  | leía como que el córner es lo mejor. Ahora la idea en vestuario y la base
  | aparte: «El córner rinde menos que el resto: 22 % (13 de 59) frente a 38 %
  | (15 de 40) → tarea de córner · base: 59 acciones frente a 40 del resto».
  | Con menos de 15 acciones en el grupo o en el resto, no se afirma: tendencia.
  */
  const sinTarea = que.trim().toLocaleLowerCase("es-ES") === h.dimension.trim().toLocaleLowerCase("es-ES");
  const sujeto = sinTarea ? h.valor : que;
  /*
  | 14/12/2026 (jueces, segunda vuelta, fútbol): con un título sin «: »
  | («Córner») la tarea quedaba vacía y la conclusión se cortaba sin flecha.
  | Entonces cierra con la zona de donde más gol u ocasión sale (la misma
  | regla que el mapa de «¿Dónde cae?»), con su base.
  */
  /*
  | 27/12/2026 (jueces, fútbol): la zona se buscaba en TODAS las acciones (faltas
  | incluidas) y la base decía «en el córner». Ahora sólo en las filas del
  | titular (las del córner, si el titular es el córner); sin zona clara ahí,
  | no hay orden.
  */
  const categoriaTitular: Partial<Record<string, (r: Row) => string>> = {
    "zona de caída": (r) => (esSuperioridad(r.zonaCaida) ? "" : r.zonaCaida),
    rutina: (r) => r.rutina,
    "tipo de envío": (r) => r.tipoEnvio,
    "tipo de acción": (r) => r.tipoAccion,
  };
  const delTitular = (() => {
    const cat = categoriaTitular[h.dimension];
    return cat && h.bruto ? filtered.filter((r) => (cat(r) || "").trim() === h.bruto) : filtered;
  })();
  const cierreZona = (() => {
    const conZona = delTitular
      .filter(LECTOR.peligro)
      .map((r) => zonaDelArea(r.zonaCaida, "offensive"))
      .filter((z): z is string => Boolean(z));
    if (conZona.length < 3) return null;
    const cuenta = new Map<string, number>();
    for (const z of conZona) cuenta.set(z, (cuenta.get(z) ?? 0) + 1);
    const [primera, segunda] = [...cuenta.entries()].sort((a, b) => b[1] - a[1]);
    if (!primera || (segunda && segunda[1] === primera[1]) || primera[1] < 2) return null;
    const z = primera[0].toLocaleLowerCase("es-ES");
    const zonaFrase = /frontal/.test(z) ? "la frontal" : /6 ?m|penalti/.test(z) ? "el punto de penalti" : `el ${z}`;
    const dondeTipo = /^c[oó]rner$/i.test(sujeto.trim()) ? " en el córner" : "";
    /* 17/12/2026 (estilo visual común, 2.ª vuelta): la base de la zona («9 de las 17…»), al ⓘ; en el titular, sólo la orden. */
    return { frase: `cargar ${zonaFrase}`, base: `${primera[1]} de las ${conZona.length} en gol u ocasión que caen en zona, en ${zonaFrase}${dondeTipo}.` };
  })();
  const tareaDada = sinTarea ? "" : accion.join(": ").replace(/^./, (c) => c.toLocaleLowerCase("es-ES"));
  const tarea = tareaDada || cierreZona?.frase || `tarea de ${sujeto.toLocaleLowerCase("es-ES")}`;
  const sujetoFrase = `${sujeto.charAt(0).toLocaleUpperCase("es-ES")}${sujeto.slice(1)}`;
  const firme = h.n >= MUESTRA_FIRME && h.resto >= MUESTRA_FIRME;
  /*
  | 27/12/2026 (jueces, fútbol; ya pedido en la ronda anterior para el
  | objetivo): «Córner 18 %, frente a 40 % del resto» comparaba el córner con
  | las faltas, otra acción. Si el titular es el córner, se compara con el
  | córner del grupo (Opta, el mismo dato de «¿Y frente a la categoría?»).
  */
  const opCorner = h.dimension === "tipo de acción" && /c[oó]rner/i.test(h.bruto ?? h.valor) ? deltaGrupo("CrnrRemate%") : null;
  const comparacion = opCorner
    ? `; en córners con remate, ${opCorner.puesto}.º de ${opCorner.de} (Opta)`
    : `, frente a ${pc(h.aciertosResto, h.resto)} % del resto`;

  return {
    /* 17/12/2026 (estilo visual común, 2.ª vuelta, jueces): una línea («Córner: 18 % en gol u ocasión (14 de 77), frente a 39 % del resto → cargar el segundo palo»); las bases, al ⓘ. */
    titular: `${firme ? "" : "Tendencia · "}${sujetoFrase}: ${pc(h.aciertos, h.n)} % en gol u ocasión (${h.aciertos} de ${h.n})${comparacion}${tarea ? ` → ${tarea}` : ""}`,
    /* 14/12/2026 (jueces, tercera vuelta, análisis): la base frente a las acciones de la barra, para que 77 + 46 no parezcan otra cuenta. */
    base: `Base: ${h.n} ${h.n === 1 ? "acción" : "acciones"} de ${sujeto.toLocaleLowerCase("es-ES")} frente a ${h.resto} del resto${
      h.n + h.resto >= filtered.length
        ? `: son las ${filtered.length} de la barra, todas con el dato apuntado`
        : `, de las ${filtered.length} de la barra (${filtered.length - h.n - h.resto} sin el dato apuntado)`
    }${firme ? "" : `; con menos de ${MUESTRA_FIRME} en un lado, se lee como tendencia`}. El resto: ${h.aciertosResto} de ${h.resto} en gol u ocasión.${
      opCorner
        ? ` Frente al grupo (Opta, sin penaltis): córners que acaban en remate en la primera jugada, el Castilla ${opCorner.valorTexto}, mediana ${opCorner.enGrupo ? "del grupo" : "de la categoría"} ${opCorner.medianaTexto} (${opCorner.puesto}.º de ${opCorner.de}).`
        : ""
    }${!tareaDada && cierreZona ? ` Zona: ${cierreZona.base}` : ""}`,
    opCorner,
  };
})();

const titularConclusiones = titularDecision?.titular ?? (filtered.length
  ? (() => {
      const conRemate = filtered.filter(LECTOR.remate).length;
      const peligro = filtered.filter(LECTOR.peligro).length;
      const base = `${filtered.length} ${filtered.length === 1 ? "acción" : "acciones"}`;

      if (conRemate === 0) return `${base} y ninguna acaba en remate`;
      if (peligro === 0) return `${base}: ${conRemate} con remate y ninguna en gol u ocasión`;

      return `${base}: ${peligro} ${peligro === 1 ? "acaba" : "acaban"} en gol u ocasión y ${conRemate} en remate`;
    })()
  : undefined);

const conclusionesVista = (() => {
  if (conclusiones.some((c) => typeof c === "string" && c.startsWith("Qué entrenamos"))) return conclusiones;
  if (!lectura?.entrenar) return conclusiones;

  /*
  | 17/11/2026 (jueces, ronda 20): «15 de 58» frente a «15 de 38» no decía cuál
  | era el objetivo. Ahora en %, con su base y una flecha al objetivo:
  | «Córner: 15 de 58 acaban en gol u ocasión (26 %); el resto, 15 de 38 (39 %) → objetivo 39 %».
  */
  const h = lectura.entrenar.hallazgo;
  const pcH = (k: number, n: number) => (n ? Math.round((k / n) * 100) : 0);
  const mediaAntes =
    anterioresConclusion && anterioresConclusion.length ? pcH(anterioresConclusion.filter(LECTOR.peligro).length, anterioresConclusion.length) : null;
  const objetivo =
    mediaAntes !== null
      ? `→ objetivo ${mediaAntes} % (media de las ${nAnterioresConclusion} jornadas anteriores, la misma cuenta)`
      : `; el resto, ${h.aciertosResto} de ${h.resto} (${pcH(h.aciertosResto, h.resto)} %) → objetivo ${pcH(h.aciertosResto, h.resto)} %`;

  /* Con la decisión ya en el titular, la tarea no repite las cifras: sólo el objetivo. */
  if (titularDecision) {
    /*
    | 20/11/2026 (ronda 7, fútbol): «Qué entrenamos» repetía la frase del
    | titular. Ahora dice la tarea (lo que se hace, no lo que falla), qué se
    | cuenta en ella y el objetivo con su base («34 %, 21 de 62»). Con el
    | balón directo, la tarea parte de la rutina que mejor rinde, si la hay.
    */
    const [que, ...resto] = lectura.entrenar.titulo.split(": ");
    const accion = resto.join(": ");
    const sinRutinaAhora = /sin rutina|balón directo/i.test(que);
    const mejorRutina = sinRutinaAhora
      ? mejorGrupo(
          filtered.filter((r) => !/^(nada|ninguna|ninguno|sin rutina)?$/i.test((r.rutina || "").trim())),
          (r) => r.rutina,
          (g) => g.filter(LECTOR.peligro).length / g.length,
        )
      : null;
    const tareaTexto = sinRutinaAhora
      ? `rutina para el envío directo${mejorRutina && mejorRutina.valor > 0 ? `, partiendo de la que mejor rinde (${mejorRutina.nombre.toLocaleLowerCase("es-ES")}: ${Math.round(mejorRutina.valor * mejorRutina.n)} de ${mejorRutina.n}${mejorRutina.n < MUESTRA_FIRME ? ", tendencia" : ""})` : ""}`
      : accion
        ? `${accion.charAt(0).toLocaleLowerCase("es-ES")}${accion.slice(1)} (${que.toLocaleLowerCase("es-ES")})`
        : que.toLocaleLowerCase("es-ES");
    const opC = titularDecision.opCorner;
    const objetivoTexto =
      mediaAntes !== null
        ? `${mediaAntes} %, la media de las ${nAnterioresConclusion} jornadas anteriores`
        : opC
          ? /* 27/12/2026 (jueces, fútbol): el córner, con el córner del grupo, no con las faltas. */
            `córners con remate, de ${opC.valorTexto} a ${opC.medianaTexto}, la mediana ${opC.enGrupo ? "del grupo" : "de la categoría"} (Opta)`
          : `${pcH(h.aciertosResto, h.resto)} % (${h.aciertosResto} de ${h.resto}), lo que da el resto de nuestro balón parado`;
    return [
      ...conclusiones,
      `Qué entrenamos${h.n < MUESTRA_FIRME ? " (tendencia que vigilar)" : ""}: tarea de ${tareaTexto}. Se cuenta, en cada serie, cuántos envíos acaban en gol u ocasión · objetivo ${objetivoTexto}.`,
    ];
  }

  return [
    ...conclusiones,
    `Qué entrenamos${h.n < MUESTRA_FIRME ? " (tendencia que vigilar)" : ""}: ${lectura.entrenar.titulo}. ${jornada === "ALL" ? "En la temporada" : "En esta jornada"}, ${h.aciertos} de ${h.n} ${h.aciertos === 1 ? "acaba" : "acaban"} en gol u ocasión (${pcH(h.aciertos, h.n)} %)${objetivo}.`,
  ];
})();

/* La temporada, debajo de cada tarjeta: sólo si lo de arriba es una parte de ella. */
const temporada =
  comparables.length > filtered.length && comparables.length > 0
    ? {
        n: comparables.length,
        jornadas: new Set(comparables.map((r) => r.contexto.jornada.clave)).size,
        xgAccion: comparables.reduce((a, r) => a + r.xg, 0) / comparables.length,
        remates: comparables.filter(LECTOR.remate).length,
        goles: comparables.filter((r) => normalizaResultado(r.resultadoFinal) === "Gol").length,
        peligro: comparables.filter(LECTOR.peligro).length,
      }
    : null;

/*
| El pie de lectura de cada sección.
|
| Se llama como una función y no se usa como componente a propósito: así el
| bloque se pinta con lo que ya hay calculado arriba —`filtered` contra
| `rows`— sin que ningún panel tenga que volver a filtrar por su cuenta.
*/
const pie = (
  opciones: {
    metrica?: ClaveMetrica;
    dimension?: string;
    /* Agrupar por resultado y medir producción es circular: ver el pie. */
    dimensionDerivada?: boolean;
    categoria?: (fila: Row) => string;
    destacado?: boolean;
  } = {},
) => (
  <AnalisisSeccion
    filas={filtered}
    todas={comparables}
    /* Con una jornada elegida, la lectura de cabecera se mide contra las
       mismas jornadas anteriores que la tabla del partido (30/10/2026). */
    referencia={
      opciones.destacado && jornada !== "ALL" && comparativa && comparativa.anteriores > 0
        ? {
            filas: comparativa.filasAnteriores,
            rotulo: comparativa.anteriores === 1 ? "la jornada anterior" : `la media de las ${comparativa.anteriores} jornadas anteriores`,
          }
        : null
    }
    lector={LECTOR}
    sentido="ofensivo"
    unidad="acciones"
    {...opciones}
  />
);


/* 17/11/2026 (ronda 19): los goles de la hoja en la temporada, para cuadrarlos con Opta en «¿Y frente a la categoría?». */
const ligaHoja = rows.filter((r) => r.contexto.jornada.competicion === "liga");
const golesHoja = ligaHoja.length
  ? { goles: ligaHoja.filter(LECTOR.gol).length, acciones: ligaHoja.length, jornadas: new Set(ligaHoja.map((r) => r.contexto.jornada.clave)).size }
  : null;

/*
| 14/12/2026 (jueces, segunda vuelta, marketing): la suma que iba bajo la barra
| de «¿Cómo acaban?», ahora como una lectura más (plegada). Dos cifras con la
| misma base y, si las hay, las ocasiones que se quedan sin remate (en la hoja
| una ocasión puede quedarse sin remate: el balón muerto que nadie toca).
*/
const sumaPeligro = (() => {
  if (!metrics.total) return "";
  const sinRemate = filtered.filter((r) => LECTOR.peligro(r) && !LECTOR.remate(r)).length;
  return `Gol u ocasión: ${accionesPeligrosas} de ${metrics.total} (${cifra(tasaPeligro, 0)} %)${
    metrics.shots > 0 ? ` · con remate: ${metrics.shots} de ${metrics.total} (${cifra((metrics.shots / Math.max(1, metrics.total)) * 100, 0)} %)` : ""
  }${sinRemate > 0 ? `; ${sinRemate === 1 ? "1 ocasión acaba" : `${sinRemate} ocasiones acaban`} sin remate (el balón muerto en el área que nadie toca)` : ""}.`;
})();

/* Las filas de «Visual» y sus colores: las comparten la conclusión (la barra de cómo acaban) y las láminas. */
const filasVisual: FilaVisualAbp[] = filtered.map((r) => {
  const res = normalizaResultado(r.resultadoFinal);
  return {
    jornada: r.contexto.jornada,
    cat: res === "Gol" ? "gol" : res === "Ocasión" ? "ocasion" : LECTOR.remate(r) ? "remate" : "sin",
    exito: LECTOR.peligro(r),
    /* 17/11/2026 (ronda 20): la misma regla que el mapa, para que titular y pie den la misma base. */
    zona: zonaDelArea(r.zonaCaida, "offensive"),
    tipo: r.tipoAccion ? hablado(r.tipoAccion.trim()) : "",
  };
});
const categoriasVisual: CategoriaVisual[] = [
  { clave: "gol", rotulo: "Gol", color: COLOR_DESENLACE.oro },
  { clave: "ocasion", rotulo: "Ocasión", color: COLOR_DESENLACE.mejor },
  { clave: "remate", rotulo: "Remate sin ocasión", color: COLOR_DESENLACE.remate },
  { clave: "sin", rotulo: "Sin remate", color: COLOR_DESENLACE.nada },
];

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">

  <Sidebar />


        <div className="min-w-0 flex-1">
          <Topbar />

          {/* 17/12/2026 (estilo visual común, 2.ª vuelta): margen derecho reservado para el ⋮ flotante, que tapaba leyendas y barras. */}
          <section className="laminas-quietas pl-4 pr-12 sm:pl-8 sm:pr-[72px] pb-8 sm:pb-12 pt-6 sm:pt-10">

  <AbpHeader
    area="RMCF Castilla · Colectivo"
    title="ABP a favor"
    lead={
      textosExplicativos
        ? "Córners y faltas a favor: qué se lanza, dónde cae el balón, quién remata y cuánto peligro acaba generando cada rutina."
        : undefined
    }
  />
  {/* 01/12/2026 (S23): en el móvil el PDF va aquí, como botón normal; el redondo flotante, sólo desde sm. */}
  <button type="button" onClick={() => void exportaPDF()} className="mt-3 inline-flex items-center gap-1.5 sm:hidden rounded-full border border-[#C8A96B]/50 bg-[#C8A96B]/15 px-4 py-2 text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] transition hover:bg-[#C8A96B]/25">
    <FileDown size={14} aria-hidden /> Exportar · PDF
  </button>

  {/* 17/11/2026: las jornadas que salen de Opta (aún sin etiquetar en la hoja). */}
  <SelloOpta
    resto="el resto, de la hoja"
    className="mt-3"
    partidos={rows
      .filter((r) => r.fuente === "opta" && (jornada === "ALL" || r.contexto.jornada.clave === jornada))
      .map((r) => ({ jornada: r.contexto.jornada.corto, rival: r.rival }))}
  />

  {cargando ? (
    <div className="mt-6">
      <EsqueletoPantalla titulo="ABP a favor" />
    </div>
  ) : error && rows.length === 0 ? (
    <div className="mt-6">
      <EstadoError titulo="No se ha podido cargar la hoja de ABP ofensivo" error={error} onReintentar={reintenta} />
    </div>
  ) : (
    <>

  {/* 16/11/2026 (jueces, ronda 18): el rival del partido y el de la semana, a
      un toque (su ABP, sus goles en vídeo, la pizarra, el plan), y el aviso
      si el último partido jugado aún no está en la hoja. */}
  <RelacionadoAbp
    pantalla="setpieces"
    rival={rivalAnalizado}
    etiqueta={etiquetaAnalizada}
    numeroEnHoja={numeroEnHoja}
    marcado={jornada === "ALL" && rival === "ALL"}
    className="mt-6"
    compacto
  />


  {/* Selector + KPIs */}
  <div className="mt-6 min-w-0">{/* 14/12/2026 (jueces, tercera vuelta, marketing): sin tarjeta contenedora: la conclusión ya lleva su marco; plana como el resto. */}

    {/* 29/10/2026: 40 px a la derecha en el móvil para el botón flotante, que tapaba la tarjeta de la esquina. */}
    {/* Las conclusiones antes que las tarjetas, también en el ordenador y con
        un titular con verbo y dato (10/11/2026, jueces). */}
    {/* 17/11/2026 (jueces, ronda 19): en Visual, primero el gráfico de cómo
        acaban, luego el titular y la orden; el resto de frases, plegado. */}
    {enVisual ? (
      <>
      <ConclusionPlegada
        items={[sumaPeligro, ...conclusionesVista]}
        titular={titularConclusiones}
        base={titularDecision?.base}
        marca={filtered.length && filtered.length < MUESTRA_FIRME ? `tendencia · ${filtered.length} acciones` : undefined}
        grafico={
          filasVisual.length ? (
            <>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">
                {/* 20/11/2026 (ronda 7, análisis): la base en el título. */}
                ¿Cómo acaban? · {jornada === "ALL" ? "la temporada" : etiquetaAnalizada ?? "lo filtrado"} · {filasVisual.length} {filasVisual.length === 1 ? "acción" : "acciones"}
              </p>
              {/* 20/11/2026 (ronda 7, análisis): el gol (1 de 94) no se veía en la barra: rótulo encima. */}
              <BarraReparto filas={filasVisual} categorias={categoriasVisual} rotulosFuera compacta />
              {/* 14/12/2026 (jueces, segunda vuelta, marketing): la línea «Gol u ocasión: 32 de 123… N ocasiones acaban sin remate» pasa a las lecturas plegadas (`sumaPeligro`): aquí, sólo la barra y la conclusión. */}
            </>
          ) : null
        }
        /* 14/12/2026 (jueces, tercera vuelta, fútbol): la tarea ya creada en el microciclo (sólo con «Qué entrenar y microciclo»). */
        enlace={enlaceTareaAbp(aspectoDeTexto(titularConclusiones ?? ""), "ofensivo")}
        /* 20/11/2026 (ronda 7, análisis y marketing): titular + «Qué entrenamos» a la vista; las demás lecturas, todas tras un solo botón. */
        aLaVista={0}
        className="mt-5"
      />
      <PeligroPorJornada filas={filasVisual} marca={jornada === "ALL" ? jornadaMarca : null} todas={jornada === "ALL" && rival === "ALL" ? jornadas : []} />
      </>
    ) : vista === "resumen" ? (
      <Conclusiones
        items={conclusionesVista}
        titular={titularDecision ? `${titularDecision.titular} · ${titularDecision.base.replace(/^Base/, "base").replace(/\.$/, "")}` : titularConclusiones}
        enlace={{ href: "/abp-microciclo", rotulo: "Ver la tarea en el microciclo de ABP" }}
        className="mt-5"
      />
    ) : null}
    {/* 11/12/2026 (jueces, semana3): el mismo orden en las cuatro pantallas de ABP del partido: «¿Cómo acaban?» y la conclusión arriba; los filtros y los rivales, plegados, debajo (como en banda). */}
    <div className="mt-5 min-w-0">
    {/* Los cinco desplegables iban sueltos y sin etiqueta: sólo se sabía qué
        filtraba cada uno abriéndolo. Ahora van plegados y rotulados. */}
    <FilterDrawer
      activeCount={chips.length}
      summary="8 filtros disponibles"
    >
      {/*
        La competición va la primera porque es la que cambia de qué se está
        hablando: un córner de un amistoso de julio contra un juvenil y uno de
        la jornada 1 no son la misma muestra, y hasta ahora se sumaban.
      */}
      {/* Por defecto sin pretemporada: los amistosos de julio se miran
          a propósito, no se cuelan en todo. */}
      {(competiciones.length > 1 || hayPretemporada) && (
        <Select
          label="Competición"
          value={competicionFilter}
          onChange={elegirCompeticion}
          options={[
            { value: SIN_PRETEMPORADA, label: `${rotuloOficial} (sin pretemporada)` },
            ...COMPETICIONES.filter((una) =>
              competiciones.includes(una.key),
            ).map((una) => ({ value: una.key, label: una.label })),
            { value: "ALL", label: "Liga y pretemporada" },
          ]}
        />
      )}

      <Select
        label="Jornada"
        value={jornada}
        onChange={setJornada}
        options={[
          { value: "ALL", label: "Todas" },
          ...jornadas.map((una) => ({
            value: una.clave,
            label: una.etiqueta,
          })),
        ]}
      />

      {/* Cómo iba el partido: sale de «Resultado RMC» y «Resultado RIVAL». */}
      <Select
        label="Marcador"
        value={estadoFilter}
        onChange={setEstadoFilter}
        options={[
          { value: "ALL", label: "Cualquier marcador" },
          ...ESTADOS.map((uno) => ({ value: uno.key, label: uno.label })),
        ]}
      />

      <Select
        label="Tramo de 15'"
        value={tramoFilter}
        onChange={setTramoFilter}
        options={[
          { value: "ALL", label: "Todo el partido" },
          ...TRAMOS.map((uno) => ({ value: uno.key, label: uno.label })),
        ]}
      />

      {rutinas.length > 0 && (
        <Select
          label="Rutina"
          value={rutinaFilter}
          onChange={setRutinaFilter}
          options={[
            { value: "ALL", label: "Todas las rutinas" },
            ...rutinas.map((una) => ({ value: una, label: una })),
          ]}
        />
      )}

      {/* Los rivales como chips, con su escudo, por la jornada en que se les
          jugó y con ella puesta; pulsar el elegido lo quita. Ocupa la fila
          entera del cajón (11/10/2026). */}
      <div className="min-w-0 sm:col-span-2 lg:col-span-3 xl:col-span-4">
        <span className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-white/40">
          Rival · por jornada
        </span>

        <TeamPicker
          teams={rivales}
          value={rival === "ALL" ? "" : rival}
          onChange={elegirRival}
          todos="Todos los rivales"
          countOf={(nombre) => rivalesPorJornada.find((uno) => uno.rival === nombre)?.acciones ?? 0}
          escudoDe={escudoDe}
          jornadaDe={(nombre) => rivalesPorJornada.find((uno) => uno.rival === nombre)?.chapa}
        />
      </div>

      <Select
        label="Sacador"
        value={sacador}
        onChange={setSacador}
        options={[{ value: "ALL", label: "Todos los sacadores" }, ...sacadores]}
      />

      <Select
        label="Tipo de acción"
        value={tipoAccionFilter}
        onChange={setTipoAccionFilter}
        options={[{ value: "ALL", label: "Todas las acciones" }, ...tiposAccion]}
      />

    </FilterDrawer>
{/* 14/12/2026 (jueces, segunda vuelta, marketing): «Rivales (16) ›» iba suelto bajo los filtros y repetía el selector «Rival · por jornada» que ya está dentro de «Filtros» (plegado, con escudo y jornada): queda sólo ése. */}
    </div>
    {/* 30/10/2026 (expertos): cada fila de tarjetas se llena entera —la
        última no deja hueco a la derecha—: dos por fila en el móvil y las que
        quepan de 200 px en adelante, estiradas, en el ordenador. */}
    {/* 16/11/2026 (jueces): en el móvil, una tarjeta por fila (dos columnas de
        alto desigual dejaban la última sola y estrecha).
        27/11/2026 (jueces, ronda 11): la misma rejilla que ABP defensivo, dos
        por fila en el móvil; si queda una sola al final, ocupa la fila entera. */}
    {/* 28/11/2026 (jueces, estilo): cada tarjeta, con su cifra por partido junto al total (los partidos de lo filtrado). */}
    {/* 05/12/2026 (jueces): con tres tarjetas en Visual quedaba «Goles» sola y un hueco a la derecha: desde lg, las que haya llenan la fila. */}
    <div className="mt-5 grid min-w-0 grid-cols-2 gap-3 sm:mt-6 sm:gap-5 lg:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] [&>*]:min-w-0 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1">
      <Card
        title="Acciones lanzadas"
        value={metrics.total}
        serie={serieTarjeta((f) => f.length, (v) => `${v} acciones`)}
        hint={partidosVistos > 1 ? `Córners y faltas a favor · ${cifra(metrics.total / partidosVistos, 1)} por partido en ${partidosVistos}` : "Córners y faltas a favor"}
        referencia={temporada ? `Temporada: ${temporada.n} en ${temporada.jornadas} ${temporada.jornadas === 1 ? "jornada" : "jornadas"} (${cifra(temporada.n / Math.max(1, temporada.jornadas), 1)} por partido)` : undefined}
      />

      {/*
      | 16/11/2026 (jueces): sin un solo remate, tres tarjetas repetían «0 ·
      | tendencia» (remates, goles esperados y gol u ocasión). Van en una sola,
      | «Sin remate: 5 de 5», y el titular de Conclusiones dice el resto.
      */}
      {metrics.total > 0 && metrics.shots === 0 && accionesPeligrosas === 0 ? (
        <Card
          title="Sin remate"
          value={`${metrics.total} de ${metrics.total}`}
          hint="Ninguna acción acaba en remate ni en ocasión: 0 goles esperados"
          muestra={{ n: metrics.total, de: metrics.total, unidad: "acciones", soloBase: true }}
          referencia={temporada ? `Temporada, ${temporada.n} acciones: ${temporada.remates} con remate (${Math.round((temporada.remates / Math.max(1, temporada.n)) * 100)} %) y ${temporada.peligro} en gol u ocasión (${Math.round((temporada.peligro / Math.max(1, temporada.n)) * 100)} %)` : undefined}
        />
      ) : (
        <>
      <Card
        title="Goles esperados"
        fuente="Hoja del vídeo"
        value={unDecimal(metrics.xg)}
        serie={serieTarjeta((f) => f.reduce((a, r) => a + r.xg, 0), (v) => `${unDecimal(v)} goles esperados`)}
        delta={deltaOpta("xGSetPly")}
        hint={partidosVistos > 1 ? `Acumulados · ${dosDecimales(metrics.xg / partidosVistos)} por partido en ${partidosVistos}` : "Acumulados en todas las acciones"}
        muestra={{ n: metrics.total, de: metrics.total, unidad: "acciones", soloBase: true }}
        referencia={temporada ? `Temporada, ${temporada.n} acciones: ${cifra(temporada.xgAccion, 2)} por acción` : undefined}
      />

      {/* 17/11/2026 (jueces, ronda 20): en Visual, remates y gol u ocasión van con la barra de la conclusión: no se repiten. */}
      {!enVisual && (
      <Card
        title="Remates"
        value={metrics.shots}
        hint="Acciones que acaban en remate"
        muestra={{ n: metrics.shots, de: metrics.total, unidad: "acciones" }}
        referencia={temporada ? `Temporada, ${temporada.n} acciones: ${temporada.remates} con remate (${Math.round((temporada.remates / Math.max(1, temporada.n)) * 100)} %)` : undefined}
      />
      )}
        </>
      )}

      <Card
        title="Goles"
        fuente="Hoja del vídeo"
        value={metrics.goals}
        serie={serieTarjeta((f) => f.filter((r) => normalizaResultado(r.resultadoFinal) === "Gol").length, (v) => `${v} ${v === 1 ? "gol" : "goles"}`)}
        delta={deltaOpta("GoalSetPly")}
        /* 20/11/2026 (ronda 7, marketing): en Visual, la misma base que la barra (de las acciones), sin una segunda (de los remates). */
        hint="Marcados a balón parado"
        /* 16/11/2026 (jueces): la misma base que las demás tarjetas. 17/11 (ronda 20): con menos de 5 goles, tendencia. */
        muestra={{ n: metrics.goals, de: metrics.total, unidad: "acciones" }}
        pocosCasos
        activo={resultadoFilter === "Gol"}
        onClick={() => pulsa("resultado", "Gol")}
        /* 10/12/2026 (jueces): la hoja decía 1 gol y Opta, en «¿Y frente al rival?», 0. Se dice qué gol es y por qué Opta puede no contarlo (no cuenta penaltis ni las jugadas de estrategia que no acaban en el saque). */
        referencia={[
          temporada ? `Temporada: ${temporada.goles} en ${temporada.n} acciones` : "",
          (() => {
            const goles = filtered.filter(LECTOR.gol);
            if (!goles.length || goles.length > 4) return "";
            const lista = goles.map((r) => [r.contexto.jornada.corto, r.tipoAccion ? hablado(r.tipoAccion.trim()).toLowerCase() : ""].filter(Boolean).join(", ")).join(" · ");
            const penalti = goles.some((r) => /penal/i.test(r.tipoAccion));
            /* 11/12/2026 (jueces, semana3): «Opta sólo cuenta el gol de córner…» se contradecía con un gol que ES de córner. Sólo se explica la diferencia cuando se sabe: penalti, o gol de la segunda jugada (segundo balón ganado), que Opta apunta como jugada abierta. */
            const segunda = goles.some((r) => /gan/i.test(r.segundoBalon));
            const porQue = penalti
              ? " Opta no cuenta penaltis en «goles a balón parado»."
              : segunda
                ? ` Llegó en la segunda jugada (segundo balón ganado): Opta lo apunta como jugada abierta, por eso en «¿Y frente al rival?» no cuenta como gol de ${goles.length === 1 ? "córner o falta" : "balón parado"}.`
                : "";
            return `${goles.length === 1 ? "El gol" : "Los goles"}: ${lista}.${porQue}`;
          })(),
        ]
          .filter(Boolean)
          .join(" ") || undefined}
      />
      {/* Con menos de 5 remates, «0,0 % · 0 de 2» no dice nada: la tarjeta no sale (30/10/2026). */}
      {metrics.shots >= 5 && !enVisual && (
      <Card
  pocosCasos
  title="Conversión"
  value={`${metrics.conversion.toFixed(1).replace(".", ",")} %`}
  hint="Goles sobre remates"
  muestra={{ n: metrics.goals, de: metrics.shots, unidad: "remates" }}
/>
      )}
{/* Con pocas acciones repetía la de goles esperados (06/11/2026). */}
{/* 05/12/2026 (jueces): también en Visual, que la barra no la repite: cuánto vale de media cada envío. */}
{metrics.total >= 15 && (
<Card
  /* 11/12/2026 (jueces, semana3): «Goles esperados por ABP 0,02» se leía como el total y chocaba con el 2,1 de al lado; ahora por cada 100 lanzamientos y con un decimal. */
  /* 27/12/2026 (jueces, marketing): el rótulo se cortaba a 390 px; más corto, y la cuenta entera en el ⓘ. */
  title="Goles esperados por 100"
  value={unDecimal(metrics.xgAccion * 100)}
  serie={serieTarjeta((f) => (f.length ? (f.reduce((a, r) => a + r.xg, 0) / f.length) * 100 : 0), (v) => `${unDecimal(v)} cada 100`)}
  /* 10/12/2026 (jueces): «0,02» suelto no se leía; con la cuenta de la que sale. */
  hint={`Peligro medio por lanzamiento: ${unDecimal(metrics.xg)} goles esperados en ${metrics.total} lanzamientos`}
  muestra={{ n: metrics.total, de: metrics.total, unidad: "acciones", soloBase: true }}
  /* 14/12/2026 (jueces, tercera vuelta, análisis): «1,9» sin referencia no decía si es bueno; la del grupo, de Opta, por partido. */
  referencia={referenciaGrupo("xGSetPly", "goles esperados a balón parado") || undefined}
/>
)}

{/* 16/11/2026 (jueces): la población en el rótulo; la media de las 10
    jornadas anteriores (29,8 %) es la de la tabla de abajo, y ésta es la de
    la temporada entera. */}
{!(metrics.total > 0 && metrics.shots === 0 && accionesPeligrosas === 0) && !enVisual && (
<Card
  title="Gol u ocasión"
  value={`${tasaPeligro === 0 ? "0" : tasaPeligro.toFixed(1).replace(".", ",")} %`}
  hint="Acciones que acaban en gol u ocasión"
  muestra={{ n: accionesPeligrosas, de: metrics.total, unidad: "acciones" }}
  referencia={temporada ? `Temporada, ${temporada.n} acciones: ${temporada.peligro} (${Math.round((temporada.peligro / Math.max(1, temporada.n)) * 100)} %)` : undefined}
/>
)}

{/* 29/10/2026: la tarjeta del sacador sólo sale si hay uno con dato o uno filtrado; sin él, la rejilla se queda en las demás sin hueco ni «-». */}
{(mejorSacador || sacador !== "ALL") && (
<button
  type="button"
  title={PULSA}
  disabled={!mejorSacador && sacador === "ALL"}
  onClick={() =>
    mejorSacador || sacador !== "ALL"
      ? pulsa("sacador", sacador !== "ALL" ? sacador : mejorSacador!)
      : undefined
  }
  className={`rounded-2xl md:rounded-3xl border bg-white/[0.03] p-4 md:p-6 text-left transition hover:bg-white/[0.05] ${
    sacador !== "ALL" ? "border-[#C8A96B]" : "border-white/10"
  }`}
>
  <p className="text-sm text-zinc-400">
    Sacador con más goles esperados
  </p>
  <h3
    className="
      mt-4
      text-lg
      md:text-xl
      font-semibold
      text-[#C8A96B]
      leading-tight
      break-words
    "
  >
    {sacador !== "ALL" ? sacador : mejorSacador}
  </h3>
  {baseSacador && (
    <p className="mt-2 text-[11px] leading-snug text-white/35">{baseSacador}</p>
  )}
</button>
)}
    </div>

  </div>

            {/* La tira de filtros va fuera de la tarjeta de arriba: un `sticky`
                sólo se pega dentro de su padre, y dentro de la tarjeta dejaba
                de verse en cuanto se bajaba a los gráficos. */}
<BarraFiltros
  chips={chips}
  onQuitarTodo={quitaFiltros}
  cuenta={{ vistas: filtered.length, total: totalCompeticion, unidad: "acciones" }}
  antes={
    competicionFilter === SIN_PRETEMPORADA || competicionFilter === "ALL" ? (
      <AvisoPretemporada
        fuera={competicionFilter === SIN_PRETEMPORADA}
        hayPretemporada={hayPretemporada}
        rotulo={rotuloOficial}
        onCambia={(incluir) =>
          elegirCompeticion(incluir ? "ALL" : SIN_PRETEMPORADA)
        }
      />
    ) : null
  }
/>

{vacioSinPretemporada && (
  <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/60">
    No hay acciones de liga con estos filtros ·{" "}
    <button
      type="button"
      onClick={() => setCompeticionFilter("ALL")}
      className="text-[#C8A96B] underline-offset-2 hover:underline"
    >
      incluir pretemporada
    </button>
  </p>
)}

            {/* Lo primero: este partido frente a la media de los anteriores.
                Con «Todas» elegido se compara la última jornada igualmente. */}
            {/* Las conclusiones en pocas frases, antes de los gráficos. */}
            <div className="mt-6 flex justify-end lg:px-2">
              <ConmutadorVista vista={vistaPantalla} onCambia={setVistaPantalla} />
            </div>

            {soloVisual && (
              <VisualAbp
                /* 27/11/2026 (jueces, ronda 11): «remates tras córner» es ya la misma cifra aquí y en «¿Y frente a la categoría?» (CrnrOnTgt + CrnrOffTgt, lib/opta-abp-dia.ts): fuera la nota que explicaba por qué no coincidían. */
                /* 17/12/2026 (estilo visual común, 2.ª vuelta): `compacto`, titular de una línea; bases y párrafos, al ⓘ. */
                frente={<FrenteAlRival area="abp-of" golesHoja={golesHoja} rivalFiltro={rival !== "ALL" ? rival : ""} rivalPartido={rivalAnalizado} compacto />}
                compacto
                filas={filasVisual}
                categorias={categoriasVisual}
                marca={jornada === "ALL" ? jornadaMarca : null}
                repartoArriba
                tipoFrenteAlResto
                /* 27/11/2026 (jueces, ronda 11): el partido a partido ya va arriba («Gol u ocasión, partido a partido»); «¿Va a mejor?» sólo dice la tendencia. */
                tendenciaEnUnaLinea
                /* 14/12/2026 (jueces, segunda vuelta, análisis): «El último partido» y «¿Es lo de siempre?», una sola tarjeta. */
                accionesConComparativa
                unidad={{ uno: "acción", varios: "acciones", genero: "f" }}
                exito={{ uno: "acaba en gol u ocasión", varios: "acaban en gol u ocasión", mejorAlto: true }}
                fuente="Hoja de ABP ofensivo · con los filtros de arriba"
                mapa={{
                  pregunta: "¿Dónde cae?",
                  porPeligro: true,
                  /* 14/12/2026 (jueces, segunda vuelta, análisis): una sola base en el titular («segundo palo recibe 22 de las 69…»); de dónde nace el peligro, al pie. */
                  unaBase: true,
                  /* 30/11/2026 (jueces): la frontal no es área; la base son las cuatro zonas (las tres del área y la frontal). */
                  ambito: { dentro: "caen en las cuatro zonas", fuera: "fuera de ellas" },
                  nodo: (
                    <ABPZoneMap
                      mode="offensive"
                      /* 20/11/2026 (ronda 7, fútbol y análisis): abre en «Envíos recibidos», la capa de la que habla el titular; césped claro en modo día y el campo recortado al área. */
                      metricaInicial="caidas"
                      claroEnDia
                      zonaFiltro={zonaAreaFilter === "ALL" ? null : zonaAreaFilter}
                      onZonaFiltro={(zona) => setZonaAreaFilter(zona ?? "ALL")}
                      rows={sin("zonaArea").map((r) => ({
                        zonaCaida: r.zonaCaida,
                        zonaRemate: r.zonaRemate,
                        xg: r.xg,
                        resultadoFinal: r.resultadoFinal,
                        tipoRemate: r.tipoRemate,
                        oc1P: r.oc1P,
                        ocCentral: r.ocCentral,
                        oc2P: r.oc2P,
                        ocFrontal: r.ocFrontal,
                      }))}
                    />
                  ),
                }}
                acciones={
                  accionesLista.length
                    ? {
                        titulo: `${listaDeLaMarca && etiquetaAnalizada ? `El último partido · ${etiquetaAnalizada}${rivalAnalizado ? ` · ${nombreCorto(rivalAnalizado)}` : ""} · ` : ""}Acción a acción · ${accionesLista.length === 1 ? "la acción" : `las ${accionesLista.length}`}${(() => {
                          /* 14/12/2026 (jueces, segunda vuelta): «con su vídeo» sólo si lo tienen; si no, no se promete. */
                          const conVideo = accionesLista.filter((a) => a.clave && enlacesVistos.has(a.clave)).length;
                          return conVideo === 0 ? "" : conVideo === accionesLista.length ? " con su vídeo" : ` · ${conVideo} con su vídeo`;
                        })()}`,
                        nodo: (
                          <>
                            <AccionesDelPartido
                              acciones={accionesLista}
                              enlaces={enlacesVistos}
                              fichaDe={fichaNuestra}
                              enlacesVisibles
                              videoPorMinuto={videoAccion}
                              /* 27/11/2026 (jueces, ronda 10): de cada fila a la pizarra ABP con el rival ya elegido. */
                              pizarra={rivalAnalizado && new Set(accionesLista.map((a) => a.rival)).size <= 1 ? { rival: rivalAnalizado, texto: "En la pizarra" } : undefined}
                            />
                            {/* 20/11/2026 (ronda 7, fútbol): del rival del partido, a sus goles encajados (Análisis de goles, en contra). */}
                            {rivalAnalizado && new Set(accionesLista.map((a) => a.rival)).size <= 1 ? (
                              <Link
                                href={urlGolesDelEquipo(rivalAnalizado, "contra")}
                                className="mr-2 mt-3 inline-flex min-h-9 items-center rounded-full border border-white/10 px-3 py-1.5 text-[12px] font-semibold hover:bg-white/[0.05]"
                                style={{ color: "var(--rmcf-gold-ink)" }}
                              >
                                Los goles que encaja {nombreCorto(rivalAnalizado)} →
                              </Link>
                            ) : null}
                            {listaDeLaMarca && jornadaMarca ? (
                              <button
                                type="button"
                                onClick={() => setJornada(jornadaMarca)}
                                className="mt-3 inline-flex min-h-9 items-center rounded-full border border-white/10 px-3 py-1.5 text-[12px] font-semibold text-white/80 hover:bg-white/[0.05]"
                              >
                                Ver toda la página sólo con {etiquetaAnalizada ?? "ese partido"}
                              </button>
                            ) : null}
                          </>
                        ),
                      }
                    : null
                }
                comparativa={
                  comparativa
                    ? {
                        partido: comparativa.partido,
                        rotuloMedia: comparativa.anteriores === 1 ? "la jornada anterior" : `la media de las ${comparativa.anteriores} jornadas anteriores`,
                        metricas: comparativa.metricas,
                        muestraMinima: MUESTRA_FIRME,
                      }
                    : null
                }
                liga={<OptaAbpDia lado="favor" hoja={golesHoja} />}
              />
            )}

            <div className={soloVisual ? "hidden" : ""}>
            <div className="mt-6 lg:px-2">
              <Pestanas
                etiqueta="Vistas del balón parado ofensivo"
                valor={vista}
                onCambia={setVista}
                opciones={[
                  { clave: "resumen", label: "Resumen", icono: PestanaLayoutDashboard },
                  { clave: "donde", label: "Dónde cae", icono: PestanaCrosshair },
                  { clave: "como", label: "Cómo lo sacamos", icono: PestanaWorkflow },
                  { clave: "quien", label: "Quién", icono: PestanaUsers },
                  { clave: "cuando", label: "Cuándo", icono: PestanaClock },
                  { clave: "clips", label: "Clips de la jornada", icono: PestanaFilm },
                  { clave: "opta", label: "Categoría · Opta", corto: "Opta", icono: PestanaDatabase },
                ]}
              />
            </div>

            {/* Coding de nuestro ABP (05/11/2026): los clips de la jornada anterior que vienen en la carpeta del rival («… CASTILLA»). Misma criba, etiquetas y texto que el del rival. */}
            {!enVisual && vista === "clips" && (
              <div className="mt-5 lg:px-2">
                <CodingAbpRival equipo={null} lado="propio" />
              </div>
            )}

            {/* Opta (10/11/2026): el Castilla frente a la categoría y cada saque de la temporada. Sólo se monta (y se pide) en su pestaña. */}
            {!enVisual && vista === "opta" && (
              <div className="mt-5 lg:px-2">
                <OptaAbpDia lado="favor" hoja={golesHoja} />
              </div>
            )}

            <div className={oculto("resumen")}>
            <LecturaRapida
              lectura={lectura}
              unidad="acciones"
              acierto="en gol u ocasión"
              objetivo={
                comparativa && comparativa.filasAnteriores.length
                  ? {
                      tasa: comparativa.filasAnteriores.filter(LECTOR.peligro).length / comparativa.filasAnteriores.length,
                      fuente: comparativa.anteriores === 1 ? "la jornada anterior" : `media de las ${comparativa.anteriores} jornadas anteriores`,
                    }
                  : null
              }
              tarea={{ href: "/abp-microciclo", rotulo: "Ver la tarea en el microciclo de ABP" }}
              className="mt-6"
            />
            {comparativa && (
    <ComparativaPartido
      partido={comparativa.partido}
      /* 16/11/2026 (jueces): la población dicha, para no confundirla con la temporada de las tarjetas. */
      anteriores={{ n: comparativa.anteriores, rotulo: comparativa.anteriores === 1 ? "la jornada anterior" : `la media de las ${comparativa.anteriores} jornadas anteriores` }}
      metricas={comparativa.metricas}
      tira={comparativa.tira}
      /* 16/11/2026 (jueces): con menos de 15 acciones la fila no se juzga (sin verde ni «peor»). */
      muestraMinima={MUESTRA_FIRME}
      nota={
        jornada === "ALL"
          ? "Con «Todas» las jornadas elegidas, aquí se compara la última; el resto de la página suma todos los partidos. La media es por partido, con los mismos filtros. Verde: mejor que la media; naranja: peor."
          : "La media es por partido, con los mismos filtros que el resto de la página menos el de jornada. Verde: mejor que la media; naranja: peor."
      }
      className="mt-6"
    />
  )}


            {/* La lectura de cabecera: lo que dicen los KPI de arriba puestos
                al lado del global y de las jornadas anteriores. */}
            <div className="mt-6">
              {/* Por cómo se saca (envío y destino), no por tipo de acción: con
                  un partido, «falta lateral interior Z1: 1 de 4» no decía nada
                  y «3 de 4 en corto, 2v1» sí (07/11/2026, jueces). */}
              {pie({ destacado: true, dimension: "envío", categoria: patronDeEnvio })}
            </div>

            {accionesLista.length > 0 && (
              <Panel title="Acción a acción" className="mt-6">
                <AccionesDelPartido acciones={accionesLista} enlaces={enlacesVistos} fichaDe={fichaNuestra} enlacesVisibles videoPorMinuto={videoAccion} />
              </Panel>
            )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6 mt-8 md:mt-10">

<div className={`md:col-span-2 ${oculto("donde")}`}>
<Panel title="Mapa de zonas del área" analisis={pie({ dimension: "zona de caída", categoria: (r) => r.zonaCaida })}>
  <div id="grafico-zone-map">
    <ABPZoneMap
      mode="offensive"
      zonaFiltro={zonaAreaFilter === "ALL" ? null : zonaAreaFilter}
      onZonaFiltro={(zona) => setZonaAreaFilter(zona ?? "ALL")}
      rows={sin("zonaArea").map((r) => ({
        zonaCaida: r.zonaCaida,
        zonaRemate: r.zonaRemate,
        xg: r.xg,
        resultadoFinal: r.resultadoFinal,
        tipoRemate: r.tipoRemate,
        oc1P: r.oc1P,
        ocCentral: r.ocCentral,
        oc2P: r.oc2P,
        ocFrontal: r.ocFrontal,
      }))}
    />
  </div>
</Panel>
</div>

{/* Con menos de 15 acciones repetía «Acción a acción» (06/11/2026). */}
<div className={`md:col-span-2 ${oculto("resumen")} ${metrics.total < 15 ? "hidden" : ""}`}>
<Panel title="Situación Global" analisis={pie({})}>
  <div id="grafico-abp-flow">
    <ABPFlowField
  seleccion={{
    tipoAccion: tipoAccionFilter === "ALL" ? undefined : tipoAccionFilter,
    zonaRemate:
      zonaRemateFilter === "ALL"
        ? undefined
        : (zonaRemateDelCampo(zonaRemateFilter) ?? zonaRemateFilter),
  }}
  onFiltra={(filtro, valor) =>
    (filtro === "tipoAccion" ? setTipoAccionFilter : setZonaRemateFilter)(
      valor ?? "ALL",
    )
  }
  rows={sin("tipoAccion", "zonaRemate").map((r) => ({
    jornada: r.contexto.jornada.corto,
    rival: r.rival,
    minuto: r.minuto,
    tipoAccion: r.tipoAccion,
    perfil: r.perfil,
    tipoEnvio: r.tipoEnvio,
    zonaCaida: r.zonaCaida,
    zonaRemate: r.zonaRemate,
    xG: Number(r.xg ?? 0),
    rematador: r.rematador,
    tipoRemate: r.tipoRemate,
    resultadoFinal: r.resultadoFinal,
  }))}
/>
  </div>
</Panel>
</div>

<div className={`md:col-span-2 ${oculto("como")}`}>
<Panel title="Flujo ofensivo" analisis={pie({ dimension: "intención", categoria: (r) => r.intencion })}>
  <div id="grafico-abp-objective-flow">
   <ABPObjectiveFlow
  mode="offensive"
  seleccion={{
    accion: tipoAccionFilter === "ALL" ? undefined : tipoAccionFilter,
    medio: intencionFilter === "ALL" ? undefined : intencionFilter,
    /* El valor tal cual: con «3v2» el flujo resalta su nodo de
       superioridades pero sólo cuenta los 3v2, como el resto de la página. */
    zona: zonaCaidaFilter === "ALL" ? undefined : zonaCaidaFilter,
    resultado: resultadoFilter === "ALL" ? undefined : resultadoFilter,
  }}
  onSeleccion={(col: ABPFlowCol, valor) =>
    ({
      accion: setTipoAccionFilter,
      medio: setIntencionFilter,
      zona: setZonaCaidaFilter,
      resultado: setResultadoFilter,
    })[col](valor ?? "ALL")
  }
  rows={sin("tipoAccion", "intencion", "zonaCaida", "resultado").map((r) => ({
    jornada: r.contexto.jornada.corto,
    rival: r.rival,
    minuto: r.minuto,
    tipoAccion: r.tipoAccion,
    perfil: r.perfil,
    tipoEnvio: r.tipoEnvio,
    intencion: r.intencion,
    zonaCaida: r.zonaCaida,
    zonaRemate: r.zonaRemate,
    xG: Number(r.xg ?? 0),
    rematador: r.rematador,
    tipoRemate: r.tipoRemate,
    resultadoFinal: r.resultadoFinal,
  }))}
/>
  </div>
</Panel>
</div>


              <Panel className={oculto("como")} title="Tipo de acción">
                <div id="grafico-tipo-accion">
  <Chart>
    <BarChart
      data={tipoAccion}
      onClick={pulsaIndice(tipoAccion, (d) => pulsa("tipoAccion", d.name))}
      style={{ cursor: "pointer" }}
margin={{
  top: 10,
  right: 24,
  left: 10,
  bottom: 10,
}}
    >
      <CartesianGrid
        stroke="#1E232A"
        vertical={false}
      />

      <XAxis
        dataKey="name"
        domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
        tick={{
          fill: "#94A3B8",
          fontSize: 11,
        }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        tick={{
          fill: "#94A3B8",
          fontSize: 11,
        }}
        axisLine={false}
        tickLine={false}
      />

      <Tooltip />

      <Bar
        dataKey="total"
        fill={COLORS.gold}
        radius={[8, 8, 0, 0]}
      >
        {tipoAccion.map((d) => (
          <Cell key={d.name} fill={COLORS.gold} {...pinta("tipoAccion", d.name)} />
        ))}
        <LabelList
          dataKey="total"
          position="top"
          formatter={(v) =>
            typeof v === "number"
              ? v
              : ""
          }
          style={{
            fill: "var(--foreground)",
            fontWeight: 600,
            fontSize: 12,
          }}
        />
      </Bar>
    </BarChart>
  </Chart>
  </div>
</Panel>
<Panel className={oculto("donde")} title="Zona de caída">
  <div id="grafico-zona-caida">

  <Chart>
    <PieChart
  margin={{
    top: 20,
    right: isMobile ? 10 : 140,
    bottom: isMobile ? 80 : 20,
    left: isMobile ? 10 : 20,
  }}
>
  <Pie
    data={zonaCaida}
    dataKey="total"
    nameKey="name"
    cx={isMobile ? "50%" : "50%"}
  cy="50%"
    innerRadius={isMobile ? 65 : 95}
    outerRadius={isMobile ? 90 : 120}
    paddingAngle={4}
    cornerRadius={8}
    stroke="transparent"
    onClick={(_, i) => zonaCaida[i] && pulsa("zonaCaida", zonaCaida[i].name)}
  ><Label
  value={zonaCaida.reduce((suma, d) => suma + d.total, 0)}
  position="center"
  fill="#F4F4F5"
  fontSize={isMobile ? 22 : 30}
/>

    {zonaCaida.map((d, i) => (
      <Cell
        key={i}
        fill={
          PIE_COLORS[
            i % PIE_COLORS.length
          ]
        }
        {...pinta("zonaCaida", d.name)}
      />
    ))}

    <LabelList
  dataKey="total"
  position="inside"
  fill="#fff"
  fontSize={12}
  
/>{!isMobile && (
  <LabelList
    dataKey="total"
    position="inside"
    fill="#fff"
    fontSize={12}
  />
)}
  </Pie>

  <Tooltip />

<Legend
  layout="horizontal"
  verticalAlign="bottom"
  align="center"
  onClick={(e) => pulsa("zonaCaida", String(e.value))}
  wrapperStyle={{
    fontSize: 10,
    lineHeight: "14px",
    cursor: "pointer",
  }}
/>
</PieChart>
  </Chart></div>
</Panel>
<Panel className={oculto("quien")} title="Impacto sacador" analisis={pie({ metrica: "xg", dimension: "sacador", categoria: (r) => r.sacador })}>
  <div id="grafico-impacto-sacador">

  <Chart>
    <BarChart
      data={sacadorData}
      layout="vertical"
      onClick={pulsaIndice(sacadorData, (d) => pulsa("sacador", d.name))}
      style={{ cursor: "pointer" }}
margin={{
  top: 10,
  right: 24,
  left: 10,
  bottom: 10,
}}
    >
      <CartesianGrid
        stroke="#1E232A"
        horizontal={false}
      />

      <XAxis
        type="number"
        domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        type="category"
        dataKey="name"
       width={
  isNarrow
    ? 160
    : 220
}
        tick={{
          fill: "#CBD5E1",
          fontSize: 11,
        }}
        axisLine={false}
        tickLine={false}
      />

      <Tooltip />

      <Bar
        dataKey="xg"
        fill={COLORS.blue}
        radius={[0, 8, 8, 0]}
      >
        {sacadorData.map((d) => (
          <Cell key={d.name} fill={COLORS.blue} {...pinta("sacador", d.name)} />
        ))}
        <LabelList
          dataKey="xg"
          position="right"
          formatter={(v) =>
            typeof v === "number"
              ? v.toFixed(2)
              : ""
          }
          style={{
            fill: "rgb(var(--rmcf-ink-rgb))",
            fontWeight: 600,
          }}
        />
      </Bar>
    </BarChart>
  </Chart></div>
</Panel>
<Panel className={oculto("quien")} title="Impacto rematadores" analisis={pie({ dimension: "rematador", categoria: (r) => r.rematador })}>
  <div id="impacto-rematadores">

  <Chart>
    <BarChart
      data={rematadoresData}
      layout="vertical"
      onClick={pulsaIndice(rematadoresData, (d) => pulsa("rematador", d.name))}
      style={{ cursor: "pointer" }}
margin={{
  top: 10,
  right: 24,
  left: 10,
  bottom: 10,
}}
    >
      <CartesianGrid
        stroke="#1E232A"
        horizontal={false}
      />

      <XAxis
        type="number"
        domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        type="category"
        dataKey="name"
        width={
  isNarrow
    ? 160
    : 220
}
        axisLine={false}
        tickLine={false}
        tick={{
          fill: "#CBD5E1",
          fontSize: 11,
        }}
      />

      <Tooltip />

      <Bar
        dataKey="xg"
        fill={COLORS.gold}
        radius={[0, 8, 8, 0]}
      >
        {rematadoresData.map((d) => (
          <Cell key={d.name} fill={COLORS.gold} {...pinta("rematador", d.name)} />
        ))}
        <LabelList
          dataKey="xg"
          position="right"
          style={{
            fill: "rgb(var(--rmcf-ink-rgb))",
            fontWeight: 600,
          }}
        />
      </Bar>
    </BarChart>
  </Chart></div>
</Panel>
<Panel className={oculto("como")} title="Goles esperados por tipo de envío" analisis={pie({ metrica: "xg", dimension: "tipo de envío", categoria: (r) => r.tipoEnvio })}>
  <div id="grafico-xg-envio">

  <Chart>
    <BarChart
      data={tipoEnvioData}
      layout="vertical"
      onClick={pulsaIndice(tipoEnvioData, (d) => pulsa("tipoEnvio", d.name))}
      style={{ cursor: "pointer" }}
margin={{
  top: 10,
  right: 24,
  left: 10,
  bottom: 10,
}}
    >
      <CartesianGrid
        stroke="#1E232A"
        horizontal={false}
      />

      <XAxis
        type="number"
        domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        type="category"
        dataKey="name"
        width={
  isNarrow
    ? 160
    : 220
}
        axisLine={false}
        tickLine={false}
        tick={{
          fill: "#CBD5E1",
          fontSize: 11,
        }}
      />

      <Tooltip />

      <Bar
        dataKey="total"
        fill={COLORS.purple}
        radius={[0, 8, 8, 0]}
      >
        {tipoEnvioData.map((d) => (
          <Cell key={d.name} fill={COLORS.purple} {...pinta("tipoEnvio", d.name)} />
        ))}
        <LabelList
          dataKey="total"
          position="right"
          style={{
            fill: "rgb(var(--rmcf-ink-rgb))",
            fontWeight: 600,
          }}
        />
      </Bar>
    </BarChart>
  </Chart></div>
</Panel>
<Panel className={oculto("donde")} title="Zona remate" analisis={pie({ metrica: "xg", dimension: "zona de remate", categoria: (r) => r.zonaRemate })}>
  <div id="grafico-zona-remate">

  <Chart>
    <PieChart
  margin={{
    top: 20,
    right: isMobile ? 10 : 140,
    bottom: isMobile ? 80 : 20,
    left: isMobile ? 10 : 20,
  }}
>
      
    <Pie
    onClick={(_, i) =>
      zonaRemateData[i] && pulsa("zonaRemate", zonaRemateData[i].name)
    }
  data={zonaRemateData}
  dataKey="total"
  nameKey="name"
  cx={isMobile ? "50%" : "50%"}
  cy="50%"
innerRadius={
  isMobile ? 65 : 95
}

outerRadius={
  isMobile ? 90 : 120
}
  paddingAngle={4}
  cornerRadius={8}
  stroke="transparent"
>
        {zonaRemateData.map(
          (d, i) => (
            <Cell
              key={i}
              fill={
                PIE_COLORS[
                  i %
                    PIE_COLORS.length
                ]
              }
              {...pinta("zonaRemate", d.name)}
            />
          )
        )}
        <Label
value={totalZonaRemate}
  position="center"
  fill="#F4F4F5"
  fontSize={isMobile ? 22 : 30}
/>
       <LabelList
  dataKey="total"
  position="inside"
  fill="#fff"
  fontSize={12}
/>{!isMobile && (
  <LabelList
    dataKey="total"
    position="inside"
    fill="#fff"
    fontSize={12}
  />
)}
      </Pie>

      <Tooltip />

<Legend
  {...pieLegendProps}
  onClick={(e) => pulsa("zonaRemate", String(e.value))}
/>
 </PieChart>
  </Chart></div>
</Panel>
<Panel className={oculto("donde")} title="Segundo balón" analisis={pie({ dimension: "segundo balón", categoria: (r) => r.segundoBalon })}>
  <div id="grafico-segundo-balón">

  <Chart>
    <PieChart
  margin={{
    top: 20,
    right: isMobile ? 10 : 140,
    bottom: isMobile ? 80 : 20,
    left: isMobile ? 10 : 20,
  }}
>
      
      <Pie
      onClick={(_, i) =>
        segundoBalonData[i] && pulsa("segundoBalon", segundoBalonData[i].name)
      }
  data={segundoBalonData}
  dataKey="total"
  nameKey="name"
 cx={isMobile ? "50%" : "50%"}
  cy="50%"
  innerRadius={
  isMobile ? 65 : 95
}
  outerRadius={
  isMobile ? 90 : 120
}
  paddingAngle={4}
  cornerRadius={8}
  stroke="transparent"
>
        {segundoBalonData.map(
          (d, i) => (
            <Cell
              key={i}
              fill={
                PIE_COLORS[
                  i %
                    PIE_COLORS.length
                ]
              }
              {...pinta("segundoBalon", d.name)}
            />
          )
        )}        <Label
value={totalSegundoBalon}
  position="center"
  fill="#F4F4F5"
  fontSize={isMobile ? 22 : 30}
/>
       <LabelList
  dataKey="total"
  position="inside"
  fill="#fff"
  fontSize={12}
/>{!isMobile && (
  <LabelList
    dataKey="total"
    position="inside"
    fill="#fff"
    fontSize={12}
  />
)}
      </Pie>

      <Tooltip />

<Legend
  {...pieLegendProps}
  onClick={(e) => pulsa("segundoBalon", String(e.value))}
/>
    </PieChart>
  </Chart></div>
</Panel>

<Panel className={oculto("como")} title="Tipo carrera" analisis={pie({ dimension: "tipo de carrera", categoria: (r) => r.tipoCarrera })}>
  <div id="grafico-tipo-carrera">

  <Chart>
    <PieChart
  margin={{
    top: 20,
    right: isMobile ? 10 : 140,
    bottom: isMobile ? 80 : 20,
    left: isMobile ? 10 : 20,
  }}
>
      
      <Pie
  onClick={(_, i) =>
    tipoCarrera[i] && pulsa("tipoCarrera", tipoCarrera[i].name)
  }
  data={tipoCarrera}
  dataKey="total"
  nameKey="name"
 cx={isMobile ? "50%" : "50%"}
  cy="50%"
  innerRadius={
  isMobile ? 65 : 95
}
  outerRadius={
  isMobile ? 90 : 120
}
  paddingAngle={4}
  cornerRadius={8}
  stroke="transparent">
        {tipoCarrera.map(
          (d, i) => (
            <Cell
              key={i}
              fill={
                PIE_COLORS[
                  i %
                    PIE_COLORS.length
                ]
              }
              {...pinta("tipoCarrera", d.name)}
            />
          )
        )} <Label
value={totalTipoCarrera}
  position="center"
  fill="#F4F4F5"
  fontSize={isMobile ? 22 : 30}
/>
       <LabelList
  dataKey="total"
  position="inside"
  fill="#fff"
  fontSize={12}
/>{!isMobile && (
  <LabelList
    dataKey="total"
    position="inside"
    fill="#fff"
    fontSize={12}
  />
)}
      </Pie>

      <Tooltip />

 <Legend
  {...pieLegendProps}
  onClick={(e) => pulsa("tipoCarrera", String(e.value))}
/>
    </PieChart>
  </Chart></div>
</Panel>
<Panel className={oculto("quien")} title="Defensa rival" analisis={pie({ dimension: "defensa del rival", categoria: (r) => r.defensaRival })}>
  <div id="grafico-defensa-rival">

  <Chart>
    <BarChart
      data={defensa}
      onClick={pulsaIndice(defensa, (d) => pulsa("defensa", d.name))}
      style={{ cursor: "pointer" }}
margin={{
  top: 10,
  right: 24,
  left: 10,
  bottom: 10,
}}
    >
      <CartesianGrid
        stroke="#1E232A"
        vertical={false}
      />

      <XAxis
        dataKey="name"
        domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
        tick={{
          fill: "#94A3B8",
        }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        axisLine={false}
        tickLine={false}
        tick={{
          fill: "#94A3B8",
        }}
      />

      <Tooltip />

      <Bar
        dataKey="total"
        fill={COLORS.purple}
        radius={[8, 8, 0, 0]}
      >
        {defensa.map((d) => (
          <Cell key={d.name} fill={COLORS.purple} {...pinta("defensa", d.name)} />
        ))}
        <LabelList
          dataKey="total"
          position="top"
          style={{
            fill: "rgb(var(--rmcf-ink-rgb))",
            fontWeight: 600,
          }}
        />
      </Bar>
    </BarChart>
  </Chart></div>
</Panel>
<Panel className={oculto("cuando")} title="Momento del partido" analisis={pie({ metrica: "volumen", dimension: "tramo", categoria: (r) => TRAMOS.find((uno) => uno.key === r.contexto.minuto.tramo)?.label ?? "" })}>
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Acciones y remates por tramos de 15&apos;.
    {sinMinuto > 0 &&
      ` ${sinMinuto} acciones quedan fuera por no tener minuto registrado.`}
  </p>

  </Explicativo>

  <div id="grafico-timeline">

  <Chart>
    <ComposedChart
      data={timeline}
      onClick={pulsaIndice(timeline, (d) => pulsa("tramo", d.key))}
      style={{ cursor: "pointer" }}
margin={{
  top: 10,
  right: 24,
  left: 10,
  bottom: 10,
}}
    >
      <CartesianGrid
        stroke="#1E232A"
        vertical={false}
      />

      {/*
        `interval={0}` obliga a pintar los seis tramos.

        Sin él, en un móvil recharts se comía una etiqueta de cada dos y la
        gráfica quedaba con el primer pico sin nombre: se veía que había un
        pico, pero no en qué cuarto de hora.
      */}
      <XAxis
        dataKey="tramo"
        interval={0}
        tick={{
          fill: "#94A3B8",
          fontSize: 11,
        }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        axisLine={false}
        tickLine={false}
        tick={{
          fill: "#94A3B8",
        }}
      />

      <Tooltip />

      <Legend />

      {/* Las barras son los remates: es lo que separa un tramo con muchos
          córners de uno que además hizo daño. */}
      <Bar
        name="Remates"
        dataKey="remates"
        fill={COLORS.gold}
        radius={[6, 6, 0, 0]}
        maxBarSize={38}
      >
        {timeline.map((d) => (
          <Cell key={d.key} fill={COLORS.gold} {...pinta("tramo", d.key)} />
        ))}
      </Bar>

      <Line
        name="Acciones"
        dataKey="total"
        stroke={COLORS.green}
        strokeWidth={3}
        dot={{
          r: 5,
          fill: COLORS.green,
        }}
        activeDot={{
          r: 7,
        }}
      >
        <LabelList
          dataKey="total"
          position="top"
          style={{
            fill: "rgb(var(--rmcf-ink-rgb))",
            fontSize: 11,
          }}
        />
      </Line>
    </ComposedChart>
  </Chart></div>
</Panel>

{/*
  Lo que rinde cada rutina ensayada, ordenadas por xG.

  Va en tabla y no en barras porque el nombre de una rutina es una frase
  entera («AMPLIAR ESPACIO DE Z2 Y BLOQUE PARA LIBERAR REMATADOR»): en un eje
  no se lee ninguna.
*/}
<Panel className={oculto("como")} title="Rutinas" analisis={pie({ dimension: "rutina", categoria: (r) => r.rutina })}>
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Lo que produce cada jugada ensayada, de más a menos xG.
    {sinRutina > 0 &&
      ` ${sinRutina} acciones no llevan rutina anotada.`}
  </p>

  </Explicativo>

  {porRutina.length === 0 ? (
    <p className="py-10 text-center text-sm text-zinc-500">
      Todavía no hay ninguna acción con rutina anotada.
    </p>
  ) : (
    <>
      {/*
        En un móvil la tabla no cabe y las cuatro columnas de números se
        quedaban a la derecha, fuera de la pantalla: se veían los nombres de
        las rutinas y había que arrastrar para saber si alguna había producido
        algo. Por debajo de `sm` va en fichas, con las cifras debajo del
        nombre.
      */}
      <ul className="space-y-2 sm:hidden">
        {porRutina.map((fila) => (
          <li
            key={fila.nombre}
            role="button"
            tabIndex={0}
            title={PULSA}
            onClick={() => pulsa("rutina", fila.nombre)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                pulsa("rutina", fila.nombre);
              }
            }}
            className={`cursor-pointer rounded-xl border bg-white/[0.02] p-3 transition hover:bg-white/[0.04] ${
              rutinaFilter === fila.nombre
                ? "border-[#C8A96B]"
                : rutinaFilter !== "ALL"
                  ? "border-white/10 opacity-40"
                  : "border-white/10"
            }`}
          >
            <p className="text-sm text-zinc-200">{fila.nombre}</p>

            <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums text-zinc-400">
              <span>{fila.total} ABP</span>
              <span>
                {fila.remates} remate{fila.remates === 1 ? "" : "s"} ·{" "}
                {fila.rematePct.toFixed(0)}%
              </span>
              <span style={{ color: fila.goles > 0 ? COLORS.green : undefined }}>
                {fila.goles} gol{fila.goles === 1 ? "" : "es"}
              </span>
              <span className="text-[#C8A96B]">{fila.xg.toFixed(2).replace(".", ",")} goles esperados</span>
            </p>
          </li>
        ))}
      </ul>

    <div className="hidden overflow-x-auto sm:block">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead className="text-[11px] uppercase tracking-wide text-zinc-500">
          <tr>
            <th className="py-2 pr-3 font-medium">Rutina</th>
            <th className="py-2 px-3 text-right font-medium">ABP</th>
            <th className="py-2 px-3 text-right font-medium">Remate</th>
            <th className="py-2 px-3 text-right font-medium">Goles</th>
            <th className="py-2 pl-3 text-right font-medium" title="Goles esperados">G. esp.</th>
          </tr>
        </thead>

        <tbody className="divide-y divide-white/5">
          {porRutina.map((fila) => (
            <tr
              key={fila.nombre}
              title={PULSA}
              onClick={() => pulsa("rutina", fila.nombre)}
              className={`cursor-pointer transition hover:bg-white/[0.03] ${
                rutinaFilter === fila.nombre
                  ? "bg-[#C8A96B]/10"
                  : rutinaFilter !== "ALL"
                    ? "opacity-40"
                    : ""
              }`}
            >
              <td className="py-2.5 pr-3 text-zinc-200">{fila.nombre}</td>
              <td className="py-2.5 px-3 text-right tabular-nums text-zinc-300">
                {fila.total}
              </td>
              <td className="whitespace-nowrap py-2.5 px-3 text-right tabular-nums text-zinc-300">
                {fila.remates} · {fila.rematePct.toFixed(0)}%
              </td>
              <td
                className="py-2.5 px-3 text-right tabular-nums"
                style={{ color: fila.goles > 0 ? COLORS.green : undefined }}
              >
                {fila.goles}
              </td>
              <td className="py-2.5 pl-3 text-right tabular-nums text-[#C8A96B]">
                {fila.xg.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  )}
</Panel>

{/*
  Cómo se comporta el equipo a balón parado según cómo vaya el marcador.

  Sale de «Resultado RMC» y «Resultado RIVAL», que la hoja escribe en cada
  acción: son los goles de cada uno **en ese momento**, así que se puede
  separar lo que se lanza yendo por delante de lo que se lanza remando.
*/}
<Panel className={oculto("cuando")} title="Según el marcador" analisis={pie({ dimension: "marcador", categoria: (r) => ESTADOS.find((uno) => uno.key === r.contexto.marcador.estado)?.label ?? "" })}>
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Acciones, remates y goles según cómo iba el partido.
    {sinMarcador > 0 &&
      ` ${sinMarcador} acciones quedan fuera por no tener marcador anotado.`}
  </p>

  </Explicativo>

  {/* Sin una sola acción con marcador, tres barras a cero parecían un fallo
      (19/10/2026): se dice qué falta. */}
  {filasEstado.length > 0 && conMarcador.length === 0 ? (
    <EstadoVacio
      className="mb-4"
      titulo="Ninguna de estas acciones tiene el marcador anotado"
      texto="Sale de las columnas «Resultado RMC» y «Resultado RIVAL» de la hoja de córners a favor. Rellénalas en estas filas y aparecerán aquí."
    />
  ) : null}

  <div id="grafico-abp-marcador">

  <Chart>
    <ComposedChart
      data={porMarcador}
      onClick={pulsaIndice(porMarcador, (d) => pulsa("estado", d.key))}
      style={{ cursor: "pointer" }}
      margin={{ top: 10, right: 24, left: 10, bottom: 10 }}
    >
      <CartesianGrid stroke="#1E232A" vertical={false} />

      {/* Igual aquí: en el móvil desaparecía «Empatando», que es justo la
          barra más alta. */}
      <XAxis
        dataKey="estado"
        interval={0}
        tick={{ fill: "#94A3B8", fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis axisLine={false} tickLine={false} tick={{ fill: "#94A3B8" }} />

      <Tooltip />

      <Legend />

      {/* El `fill` no se ve —cada barra lleva su `Cell`— pero es el color que
          la leyenda usa para su cuadradito: sin él salía negro. */}
      <Bar
        name="Acciones"
        dataKey="total"
        fill="#8A8370"
        radius={[6, 6, 0, 0]}
        maxBarSize={54}
      >
        {porMarcador.map((fila) => (
          <Cell
            key={fila.key}
            fill={ESTADO_COLOR[fila.key]}
            {...pinta("estado", fila.key)}
          />
        ))}

        <LabelList
          dataKey="total"
          position="top"
          style={{ fill: "rgb(var(--rmcf-ink-rgb))", fontSize: 11 }}
        />
      </Bar>

      <Line
        name="Remates"
        dataKey="remates"
        stroke={COLORS.gold}
        strokeWidth={3}
        dot={{ r: 5, fill: COLORS.gold }}
      />
    </ComposedChart>
  </Chart></div>

  <div className="mt-4 grid grid-cols-3 gap-2">
    {porMarcador.map((fila) => (
      <button
        key={fila.key}
        type="button"
        title={PULSA}
        onClick={() => pulsa("estado", fila.key)}
        className={`rounded-xl border bg-white/[0.02] p-3 text-center transition hover:bg-white/[0.04] ${
          estadoFilter === fila.key
            ? "border-[#C8A96B]"
            : estadoFilter !== "ALL"
              ? "border-white/10 opacity-40"
              : "border-white/10"
        }`}
      >
        <p
          className="text-[11px] uppercase tracking-[0.16em]"
          style={{ color: chipInk(ESTADO_COLOR[fila.key]) }}
        >
          {fila.estado}
        </p>

        <p className="mt-1 text-lg font-semibold text-white">
          {fila.goles} gol{fila.goles === 1 ? "" : "es"}
        </p>

        <p className="text-[11px] text-zinc-500">
          {fila.total
            ? `${Math.round((fila.remates / fila.total) * 100)}% remate · xG ${fila.xg.toFixed(2)}`
            : "Sin acciones"}
        </p>
      </button>
    ))}
  </div>
</Panel>
<Panel className={oculto("como")} title="Goles esperados por tipo de acción" analisis={pie({ metrica: "xg", dimension: "tipo de acción", categoria: (r) => r.tipoAccion })}>
  <div id="grafico-xg-tipo-accion">

  <Chart>
    <BarChart
      data={xgByTipoAccion}
      layout="vertical"
      onClick={pulsaIndice(xgByTipoAccion, (d) => pulsa("tipoAccion", d.name))}
      style={{ cursor: "pointer" }}
margin={{
  top: 10,
  right: 24,
  left: 10,
  bottom: 10,
}}
    >
      <CartesianGrid
        stroke="#1E232A"
        horizontal={false}
      />

      <XAxis
        type="number"
        domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
        axisLine={false}
        tickLine={false}
        tick={{
          fill: "#94A3B8",
        }}
      />

      <YAxis
        type="category"
        dataKey="name"
        width={
  isNarrow
    ? 160
    : 220
}
        axisLine={false}
        tickLine={false}
        tick={{
          fill: "#CBD5E1",
          fontSize: 11,
        }}
      />

      <Tooltip />

      <Bar
        dataKey="total"
        fill={COLORS.green}
        radius={[0, 8, 8, 0]}
      >
        {xgByTipoAccion.map((d) => (
          <Cell key={d.name} fill={COLORS.green} {...pinta("tipoAccion", d.name)} />
        ))}
        <LabelList
          dataKey="total"
          position="right"
          formatter={(v) =>
            typeof v === "number"
              ? v.toFixed(2)
              : ""
          }
          style={{
            fill: "rgb(var(--rmcf-ink-rgb))",
            fontWeight: 600,
          }}
        />
      </Bar>
    </BarChart>
  </Chart></div>
</Panel>

<Panel className={oculto("quien")} title="Goles esperados generados contra cada rival" analisis={pie({ metrica: "xg", dimension: "rival", categoria: (r) => r.rival })}>
  <div id="grafico-rivales-xg-concedido">

  <Chart>
    <BarChart
      data={rivalesData}
      onClick={pulsaIndice(rivalesData, (d) => pulsa("rival", d.name))}
      style={{ cursor: "pointer" }}
    >
      <CartesianGrid
        stroke="#1E232A"
        vertical={false}
      />

      <XAxis
  dataKey="name"
  domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
  interval={0}
  height={70}
  axisLine={false}
  tickLine={false}
  tick={{
    fill: "#CBD5E1",
    fontSize: 11,
  }}
  angle={-25}
  textAnchor="end"
/>

      <YAxis
        axisLine={false}
        tickLine={false}
      />

      <Tooltip />

      <Bar
        dataKey="total"
        fill={COLORS.blue}
        radius={[8, 8, 0, 0]}
      >
        {rivalesData.map((d) => (
          <Cell key={d.name} fill={COLORS.blue} {...pinta("rival", d.name)} />
        ))}
        <LabelList
          dataKey="total"
          position="top"
        />
      </Bar>
    </BarChart>
  </Chart></div>
</Panel>
<Panel className={oculto("donde")} title="Goles esperados por zona de caída" analisis={pie({ metrica: "xg", dimension: "zona de caída", categoria: (r) => r.zonaCaida })}>
  <div id="grafico-xg-caida">

  <Chart>
 <BarChart
  data={xgZonaCaida}
  layout="vertical"
  onClick={pulsaIndice(xgZonaCaida, (d) => pulsa("zonaCaida", d.name))}
  style={{ cursor: "pointer" }}
  barCategoryGap={20}
  margin={{
    top: 10,
    right: 24,
    left: 10,
    bottom: 10,
  }}
>
      <CartesianGrid
        stroke="#1E232A"
        horizontal={false}
      />
      <XAxis
  type="number"
  domain={[0, (dataMax: number) => Math.ceil(dataMax * 1.15)]}
  axisLine={false}
  tickLine={false}
  tick={{
    fill: "#94A3B8",
  }}
/>

      <YAxis
  type="category"
  dataKey="name"
  width={
    isNarrow
      ? 220
      : 330
  }
  interval={0}
  axisLine={false}
  tickLine={false}
  tickMargin={10}
  tick={(props) => {
  const {
    x,
    y,
    payload,
  } = props;

  const label =
  String(payload.value);

const words =
  label.length > 18
    ? label.split(" ")
    : [label];

  return (
    <text
      x={x}
      y={y}
      fill="#CBD5E1"
      fontSize="11"
      textAnchor="end"
    >
      {words.map(
        (word, index) => (
          <tspan
            key={index}
            x={x}
            dy={
              index === 0
                ? -(words.length - 1) * 6
                : 12
            }
          >
            {word}
          </tspan>
        )
      )}
    </text>
  );
}}
/>

      <Tooltip />

      <Bar
        dataKey="total"
        fill={COLORS.green}
        radius={[0, 8, 8, 0]}
      >
        {xgZonaCaida.map((d) => (
          <Cell key={d.name} fill={COLORS.green} {...pinta("zonaCaida", d.name)} />
        ))}
        <LabelList
          dataKey="total"
          position="right"
        />
      </Bar>
    </BarChart>
  </Chart></div>
</Panel>
<Panel className={oculto("cuando")} title="Resultado final" analisis={pie({ dimension: "resultado", dimensionDerivada: true, categoria: (r) => normalizaResultado(r.resultadoFinal) })}>
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    {peligrosasResultado} de {filasResultado.length} acciones acaban en gol u
    ocasión ({tasaPeligroResultado.toFixed(1)}%). Pulsa un sector para filtrar.
  </p>

  </Explicativo>

  <div id="grafico-conversión">

  <Chart>
    <PieChart
  margin={{
    top: 20,
    right: isMobile ? 10 : 140,
    bottom: isMobile ? 80 : 20,
    left: isMobile ? 10 : 20,
  }}
>

      <Pie
       onClick={(_, i) =>
         resultadoData[i] && pulsa("resultado", resultadoData[i].name)
       }
  data={resultadoData}
  dataKey="total"
  nameKey="name"
  cx={isMobile ? "50%" : "50%"}
  cy="50%"
innerRadius={
  isMobile ? 65 : 95
}

outerRadius={
  isMobile ? 90 : 120
}
  paddingAngle={4}
  cornerRadius={8}
  stroke="transparent"
>
        {resultadoData.map((entry) => (
          <Cell
            key={entry.name}
            fill={
              RESULTADO_COLORS[entry.name] ||
              "#475569"
            }
            {...pinta("resultado", entry.name)}
          />
        ))}
   <Label
value={`${tasaPeligroResultado.toFixed(0)}%`}
  position="center"
  fill="#F4F4F5"
  fontSize={isMobile ? 22 : 30}
/>
    <LabelList
  dataKey="total"
  position="inside"
  fill="#fff"
  fontSize={12}
/>
      </Pie>

      <Tooltip />

      <Legend
        {...pieLegendProps}
        onClick={(e) => pulsa("resultado", String(e.value))}
      />
    </PieChart>
  </Chart></div>
</Panel>

<Panel className={oculto("como")} title="Calidad del envío" analisis={pie({ metrica: "xg", dimension: "calidad de envío", categoria: (r) => (r.calidadEnvio ? "Calidad " + r.calidadEnvio : "") })}>
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Escala 1-4 valorada por el cuerpo técnico: volumen de envíos y
    porcentaje que termina en remate.
  </p>

  </Explicativo>

  <div id="grafico-calidad-envio">
  <Chart>
    <ComposedChart
      data={calidadEnvioData}
      onClick={pulsaIndice(calidadEnvioData, (d) => pulsa("calidad", d.name))}
      style={{ cursor: "pointer" }}
      margin={{
        top: 10,
        right: 24,
        left: 10,
        bottom: 10,
      }}
    >
      <CartesianGrid
        stroke="#1E232A"
        vertical={false}
      />

      <XAxis
        dataKey="name"
        tick={{ fill: "#94A3B8", fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        yAxisId="left"
        tick={{ fill: "#94A3B8", fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        yAxisId="right"
        orientation="right"
        unit="%"
        domain={[0, 100]}
        tick={{ fill: "#94A3B8", fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />

      <Tooltip />

      <Legend {...pieLegendProps} />

      <Bar
        yAxisId="left"
        dataKey="total"
        name="Envíos"
        fill={COLORS.gold}
        radius={[8, 8, 0, 0]}
      >
        {calidadEnvioData.map((d) => (
          <Cell key={d.name} fill={COLORS.gold} {...pinta("calidad", d.name)} />
        ))}
        <LabelList dataKey="total" position="top" />
      </Bar>

      <Line
        yAxisId="right"
        type="monotone"
        dataKey="pctRemate"
        name="% que acaba en remate"
        stroke={COLORS.green}
        strokeWidth={2.5}
        dot={{ r: 4 }}
      />
    </ComposedChart>
  </Chart></div>
</Panel>

<Panel className={oculto("donde")} title="Superioridad en corto" analisis={pie({ dimension: "superioridad", categoria: (r) => (esSuperioridad(r.zonaCaida) ? r.zonaCaida : "") })}>
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Ventajas numéricas creadas antes del envío al área. Estos valores no
    son zonas de caída, por eso se analizan aparte.
  </p>

  </Explicativo>

  <div id="grafico-superioridad">
  <Chart>
    <BarChart
      data={superioridadData}
      onClick={pulsaIndice(superioridadData, (d) => pulsa("zonaCaida", d.name))}
      style={{ cursor: "pointer" }}
      margin={{
        top: 10,
        right: 24,
        left: 10,
        bottom: 10,
      }}
    >
      <CartesianGrid
        stroke="#1E232A"
        vertical={false}
      />

      <XAxis
        dataKey="name"
        tick={{ fill: "#94A3B8", fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        tick={{ fill: "#94A3B8", fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />

      <Tooltip />

      <Legend {...pieLegendProps} />

      <Bar
        dataKey="total"
        name="Acciones"
        fill={COLORS.blue}
        radius={[8, 8, 0, 0]}
      >
        {superioridadData.map((d) => (
          <Cell key={d.name} fill={COLORS.blue} {...pinta("zonaCaida", d.name)} />
        ))}
        <LabelList dataKey="total" position="top" />
      </Bar>

      <Bar
        dataKey="goles"
        name="Goles"
        fill={COLORS.green}
        radius={[8, 8, 0, 0]}
      >
        {superioridadData.map((d) => (
          <Cell key={d.name} fill={COLORS.green} {...pinta("zonaCaida", d.name)} />
        ))}
      </Bar>
    </BarChart>
  </Chart></div>
</Panel>

<Panel className={oculto("como")} title="Estructura de la jugada" analisis={pie({ dimension: "atacantes en el área", categoria: (r) => (r.nAtacantes ? r.nAtacantes + " atacantes" : "") })}>
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Número de atacantes implicados frente al xG medio generado y a los
    bloqueadores utilizados.
  </p>

  </Explicativo>

  <div id="grafico-estructura">
  <Chart>
    <ComposedChart
      data={estructuraData}
      onClick={pulsaIndice(estructuraData, (d) => pulsa("atacantes", d.name))}
      style={{ cursor: "pointer" }}
      margin={{
        top: 10,
        right: 24,
        left: 10,
        bottom: 10,
      }}
    >
      <CartesianGrid
        stroke="#1E232A"
        vertical={false}
      />

      <XAxis
        dataKey="name"
        tick={{ fill: "#94A3B8", fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        yAxisId="left"
        tick={{ fill: "#94A3B8", fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        yAxisId="right"
        orientation="right"
        tick={{ fill: "#94A3B8", fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />

      <Tooltip />

      <Legend {...pieLegendProps} />

      <Bar
        yAxisId="left"
        dataKey="total"
        name="Acciones"
        fill="#66758A"
        radius={[8, 8, 0, 0]}
      >
        {estructuraData.map((d) => (
          <Cell key={d.name} fill="#66758A" {...pinta("atacantes", d.name)} />
        ))}
        <LabelList dataKey="total" position="top" />
      </Bar>

      <Line
        yAxisId="right"
        type="monotone"
        dataKey="xgMedio"
        name="xG medio"
        stroke={COLORS.gold}
        strokeWidth={2.5}
        dot={{ r: 4 }}
      />

      <Line
        yAxisId="right"
        type="monotone"
        dataKey="bloqueadoresMedio"
        name="Bloqueadores (media)"
        stroke={COLORS.purple}
        strokeWidth={2}
        strokeDasharray="5 4"
        dot={{ r: 3 }}
      />
    </ComposedChart>
  </Chart></div>
</Panel>

            </div>
            </div>
    </>
  )}

          </section>
        </div>
      </div>
      <button
  onClick={() => void exportaPDF()}
  aria-label="Exportar · PDF"
  title="Exportar · PDF"
  className="
    hidden sm:flex fixed
    top-24
    right-5
    z-50

    h-12
    w-12

    rounded-full
    bg-[#C8A96B]
    text-black
    items-center
    justify-center

    shadow-xl
    hover:scale-105
    transition-all
  "
>
  <FileDown size={18} />
</button>
    </main>
  );
}

function Chart({
  children,
}: {
  children: React.ReactElement;
}) {
  return (
    <div
  title={PULSA}
  className="
h-[360px]
    sm:h-[450px]
    md:h-[420px]
    w-full
  "
>
      <ResponsiveConVistas
        width="100%"
        height="100%"
      >
        {children}
      </ResponsiveConVistas>
    </div>
  );
}

/**
 * Tarjeta de indicador.
 *
 * `hint` no es decorativo: "Conversión" o "xG / ABP" no se interpretan igual
 * según quién mire la página, y la definición corta debajo del número evita
 * que cada uno la entienda a su manera.
 */
function Card({
  title,
  value,
  hint,
  muestra,
  onClick,
  activo = false,
  referencia,
  pocosCasos = false,
  serie,
  delta,
  fuente,
}: {
  /** 27/12/2026 (jueces): de dónde sale la cifra grande («Hoja del vídeo»), bajo ella, cuando la pantalla mezcla fuentes. */
  fuente?: string;
  /** 17/12/2026 (estilo visual común, 2.ª vuelta): la serie partido a partido (`Micro` del kit) y el cambio frente a la mediana del grupo (Opta). */
  serie?: { serie: PuntoMini[]; media: number | null };
  delta?: React.ReactNode;
  /** 17/11/2026 (jueces, ronda 20): un suceso raro (goles) con menos de 5 casos es tendencia aunque la base sea larga. */
  pocosCasos?: boolean;
  title: string;
  value: React.ReactNode;
  hint?: string;
  /** De cuántas acciones sale la cifra: con menos de 10 va en gris, con «tendencia». */
  muestra?: { n: number; de: number; unidad: string; soloBase?: boolean };
  /** Las tarjetas que son un valor concreto («Goles») filtran por él. */
  onClick?: () => void;
  activo?: boolean;
  /** 10/11/2026 (jueces): la cifra de la temporada, para que un «0» tenga contra qué leerse. */
  referencia?: string;
}) {
  /*
  | 17/12/2026 (estilo visual común, jueces): la tarjeta, con la forma de `Heroe`
  | del kit: etiqueta en versalitas mono, la cifra grande en Geist Mono, la base
  | en mono con la Pastilla gris «tendencia» cuando es corta, y la
  | explicación y la referencia de la temporada o de Opta, al ⓘ.
  */
  /* Un solo umbral y una sola palabra en toda la pantalla (10/11/2026): «tendencia» por debajo de MUESTRA_FIRME. */
  const corta = Boolean(muestra && (muestra.de < MUESTRA_FIRME || (pocosCasos && muestra.n < 5)));
  const explicacion = hint ?? "";
  const info = explicacion || referencia ? (
    <>
      {explicacion ? <span className="block">{explicacion}{/[.!?»]$/.test(explicacion) ? "" : "."}</span> : null}
      {referencia ? <span className={`block ${explicacion ? "mt-1.5" : ""}`}>{referencia}</span> : null}
    </>
  ) : null;

  return (
    <div
      {...(onClick
        ? {
            role: "button",
            tabIndex: 0,
            onClick,
            title: PULSA,
            "aria-pressed": activo,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            },
          }
        : {})}
      className={`relative flex min-w-0 flex-col gap-1.5 rounded-2xl border bg-white/[0.03] p-3 text-left sm:p-4 ${activo ? "border-[#C8A96B]" : "border-white/10"} ${
        onClick ? "cursor-pointer transition hover:bg-white/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]" : ""
      }`}
    >
      <div className="flex min-w-0 items-center gap-1">
        {/* 17/12/2026 (2.ª vuelta, jueces): a dos líneas, no cortada («ACCIONES LAN…» a 390 px). */}
        <span className="line-clamp-2 min-w-0 break-words font-mono text-[10px] font-bold uppercase leading-tight tracking-[0.14em] text-white/50 sm:tracking-[0.2em]" title={title}>
          {title}
        </span>
        {info ? (
          <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <InfoTip etiqueta={`Cómo se lee: ${title}`}>{info}</InfoTip>
          </span>
        ) : null}
      </div>

      <p
        className="break-words font-mono text-2xl font-bold leading-none tabular-nums tracking-tight sm:text-3xl xl:text-4xl"
        style={{ color: corta ? "rgb(var(--rmcf-ink-rgb) / .55)" : undefined }}
      >
        {value}
      </p>
      {fuente ? <p className="-mt-0.5 text-[11px] text-white/55">{fuente}</p> : null}
      {delta ? <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">{delta}</div> : null}
      {serie && serie.serie.length > 1 ? (
        <div className="pt-0.5">
          <Micro serie={serie.serie} media={serie.media} ancho={140} alto={26} etiqueta={`${title}, partido a partido`} />
        </div>
      ) : null}

      {(muestra && (!muestra.soloBase || corta)) || corta ? (
        <div className="mt-auto flex min-w-0 flex-wrap items-center gap-1.5 pt-0.5 text-[12px] text-white/60">
          {muestra && (!muestra.soloBase || corta) ? (
            <span className="font-mono tabular-nums">{muestra.soloBase ? `${muestra.de} ${muestra.unidad}` : `${muestra.n} de ${muestra.de} ${muestra.unidad}`}</span>
          ) : null}
          {corta ? <Pastilla color={ESTADO.neutro}>tendencia</Pastilla> : null}
        </div>
      ) : null}
    </div>
  );
}

function Panel({
  title,
  children,
  className = "",
}: {
  title: string;
  children: React.ReactNode;
  /* Para esconderlo en las pestañas que no son la suya (14/10/2026). */
  className?: string;
  /* Se recibe y no se pinta: así estaba ya, y el pie de cada sección se
     sigue pasando por si un día se vuelve a enseñar. */
  analisis?: React.ReactNode;
}) {
  return (
    <div className={`rounded-2xl md:rounded-3xl border border-white/10 bg-white/[0.03] p-5 md:p-8 shadow-xl overflow-hidden ${className}`}>
      <h2 className="mb-5 md:mb-6 text-lg md:text-2xl font-semibold">
        {title}
      </h2>

      {children}
    </div>
  );
}

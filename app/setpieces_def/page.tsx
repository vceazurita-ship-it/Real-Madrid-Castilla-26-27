"use client";
import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { ResponsiveConVistas } from "@/components/data/visual/ResponsiveConVistas";
import { traeCsv } from "@/lib/hojaCsv";
import Link from "next/link";
import { nombreCorto } from "@/lib/abp/informe-graficos";
import { enlaceAbpRival } from "@/lib/abp/jornada";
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
  Database as PestanaDatabase,
  Film as PestanaFilm,
} from "lucide-react";
import { CodingAbpRival } from "@/components/abp/coding/CodingAbpRival";
import { OptaAbpDia, useDeltaGrupoAbp, useReferenciaGrupoAbp } from "@/components/abp/OptaDia";
import { aspectoDeTexto, enlaceTareaAbp } from "@/lib/abp/enlace-tarea";
import { EnlaceFichaRival } from "@/components/abp/EnlaceFichaRival";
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
import { zonaFaltaEnPalabras } from "@/lib/abp/informe-micro";

/*
| 16/11/2026 (jueces): «falta directa perfilada zona 2» es lenguaje de la
| hoja. Se dice dónde fue, con el glosario de zonas del informe. 16/11/2026
| (jueces, ronda 18): sin el número de zona entre paréntesis, que en la
| charla no se entiende; el campograma ya enseña el sitio.
*/
function accionEnPalabras(tipo: string) {
  const crudo = tipo.trim().toLowerCase();
  const palabras = zonaFaltaEnPalabras(crudo);

  return palabras || hablado(crudo);
}
import { lecturaRapida } from "@/lib/abp/lectura-rapida";
import { zonaLegible } from "@/lib/abp/accionFrase";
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
import { completaMarcador } from "@/lib/abp/marcador-goles";
import { DOC_GOLES, type PartidoGoles } from "@/lib/goles/analisis";
import { AccionesDelPartido, type AccionDeLista } from "@/components/abp/AccionesDelPartido";
import { RelacionadoAbp } from "@/components/abp/RelacionadoAbp";
import { DOC_CORTES_ABP, acabaEnRemate, clavesEnOrden, enlacesDeCortes, filaAbpDeHoja, type DocCortesAbp, type EnlaceAccionAbp } from "@/lib/abp/cortes-abp";
import { ReproductorSeguido } from "@/components/video/ReproductorSeguido";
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
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vS3_1ScOV6sTyEpZSgLgCf2dKbwkLzb3zUEYM-7ZOoMbcFUTp7nvu1pBfGOP7EzppXXQYQhLeVa_SPr/pub?gid=1071911136&single=true&output=csv";

/* La hoja de ABP ofensivo: sólo para saber hasta qué jornada va el resto del área. */
const CSV_URL_OFENSIVO =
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
  "Gol Rival": "#B45454",
  "Ocasión": "#D08A7E",
  "ABP": "#5E7FB8",
  "Nada": "#475569",
  "Transición Ofensiva": "#567A68",
  "Gol RMCF": "#10B981",
};

/** El nodo del flujo que agrupa todas las superioridades. */
const SUPERIORIDAD = "Superioridad en corto";

/**
 * Normaliza el resultado final defensivo al vocabulario cerrado del cuerpo técnico.
 * Ojo al orden: "Gol RMCF" es gol nuestro tras transición, no gol encajado.
 */
function normalizaResultado(v?: string): string {
  const t = (v || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

  if (!t) return "Nada";
  if (t.includes("gol") && t.includes("rmcf")) return "Gol RMCF";
  if (t.includes("gol")) return "Gol Rival";
  if (t.includes("ocas")) return "Ocasión";
  if (t.includes("transici")) return "Transición Ofensiva";
  if (t.includes("abp")) return "ABP";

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

/*
| 10/12/2026 (jueces): «Objetivo: como mucho 0 %» no sirve de meta. El nivel
| de nuestro mejor tercio de partidos (percentil 33 de las tasas por partido,
| ordenadas de menos a más); si da 0 %, la mediana de nuestros partidos; si
| también da 0, no hay objetivo que poner.
*/
function metaDeTasas(tasas: number[]): { pct: number; nivel: string; logrados: number; partidos: number } | null {
  if (tasas.length < 4) return null;
  const corte = (q: number) => {
    const posicion = (tasas.length - 1) * q;
    const bajo = Math.floor(posicion);
    return Math.round(tasas[bajo] + (tasas[Math.min(bajo + 1, tasas.length - 1)] - tasas[bajo]) * (posicion - bajo));
  };
  const tercio = corte(1 / 3);
  const pct = tercio > 0 ? tercio : corte(0.5);
  if (pct <= 0) return null;
  return {
    pct,
    nivel: tercio > 0 ? "el nivel de nuestro mejor tercio de partidos (uno de cada tres)" : "la mediana de nuestros partidos",
    logrados: tasas.filter((t) => t <= pct).length,
    partidos: tasas.length,
  };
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
  /** Competición, jornada, minuto y marcador de la acción. */
  contexto: ContextoAccion;
  rival: string;
  tiempo: string;
  perfil: string;

  tipoAccion: string;
  perfilGolpeo: string;
  tipoEnvio: string;
  zonaCaida: string;
  calidadEnvio: string;

  nAtacantes: number;
  tipoCarrera: string;

  oc1P: string;
  ocCentral: string;
  oc2P: string;
  ocFrontal: string;

  remate: string;
  tipoRemate: string;
  zonaRemate: string;

  xg: number;

  segundoBalon: string;
  resultadoFinal: string;
  /** 17/11/2026: la fila viene de Opta (la jornada aún no está en la hoja); `fila` lleva su instante y su vídeo. */
  fuente?: "opta";
  fila?: Record<string, string>;
};

/** Número tolerante con la coma decimal; 0 cuando la celda no trae nada. */
function num(v?: string) {
  return numero(v) ?? 0;
}

/**
 * Lee la hoja **por el nombre de la columna**, no por su posición.
 *
 * La hoja defensiva ya escribe el minuto en una columna llamada «MINUTO» —en
 * mayúsculas y al final de todo— y va a escribir también el marcador. Leyendo
 * por índice, cualquiera de las dos cosas movía el xG de sitio sin que nada
 * fallara: los números seguían saliendo, sólo que eran otros.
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
    .map((fila) => ({
      contexto: contextoDeFila(fila),
      rival: lee(fila, "Rival"),
      tiempo: lee(fila, "Tiempo"),
      perfil: lee(fila, "Perfil"),

      tipoAccion: lee(fila, "Tipo_Accion", "TipoAccion"),
      perfilGolpeo: lee(fila, "Perfil_Golpeo"),
      tipoEnvio: lee(fila, "Tipo_Envio"),
      zonaCaida: lee(fila, "Zona_Caida"),
      calidadEnvio: lee(fila, "Calidad_Envio"),

      nAtacantes: numero(lee(fila, "N_Atacantes")) ?? 0,

      tipoCarrera: lee(fila, "Tipo_Carrera"),

      oc1P: lee(fila, "Oc_1P"),
      ocCentral: lee(fila, "Oc_Central"),
      oc2P: lee(fila, "Oc_2P"),
      ocFrontal: lee(fila, "Oc_Frontal"),

      remate: lee(fila, "Remate"),
      tipoRemate: lee(fila, "Tipo_Remate"),
      zonaRemate: lee(fila, "Zona_Remate"),

      xg: numero(lee(fila, "xG")) ?? 0,

      segundoBalon: lee(fila, "Segundo_Balon"),
      resultadoFinal: lee(fila, "Resultado_Final"),
      ...(esDeOpta(fila) ? { fuente: "opta" as const, fila } : {}),
    }))
    .filter(
      (r) =>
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
 * Se indexan por `clave` («liga:1», «amistoso:1»): antes se convertía la
 * celda a número y «PRETEMPORADA 01» y «LIGA 01» eran los dos la jornada 1,
 * así que el filtro mezclaba un amistoso de julio con el primer partido de
 * liga sin que nada lo dijera. Va fuera del componente porque hace falta
 * nada más llegar la hoja, para abrir en la última.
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

/* 20/11/2026 (jueces, ronda 5): los goles esperados de un partido o de la temporada, a un decimal. Por acción o por envío siguen con dos (0,05). */
const unDecimal = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Cómo lee el análisis una fila de esta hoja.
 *
 * Aquí el sujeto de la acción es **el rival**: «Ocasión» es ocasión suya y el
 * peligro se cuenta como peligro concedido, no como producción nuestra. Lo
 * nuestro va marcado a mano («Gol RMCF», «Transición Ofensiva») y por eso no
 * entra. Leído como en la hoja ofensiva, todo el peligro del rival se contaría
 * a nuestro favor y el panel saldría a cero sin fallar nada.
 */
const LECTOR: LectorAnalisis<Row> = {
  jornada: (r) => r.contexto.jornada,
  peligro: (r) =>
    ["Gol Rival", "Ocasión"].includes(normalizaResultado(r.resultadoFinal)),
  gol: (r) => normalizaResultado(r.resultadoFinal) === "Gol Rival",
  /* 27/12/2026 (jueces, fútbol): la misma regla que la lista acción a acción (`acabaEnRemate`): remate apuntado, tiro directo de falta o gol del rival. */
  remate: (r) => {
    const si = ["si", "sí"].includes((r.remate || "").trim().toLowerCase());
    return acabaEnRemate({
      remate: si,
      final: r.resultadoFinal,
      tiroDirecto: !si && /falta/i.test(r.tipoAccion) && /no aplica/i.test(r.remate || "") && r.xg > 0,
    });
  },
  xg: (r) => r.xg,
};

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

const [perfil, setPerfil] =
  useState("ALL");

const [tiempo, setTiempo] =
  useState("ALL");

/*
| Los tres filtros de contexto, los mismos que en el ABP ofensivo y en los
| saques de banda: de qué competición es el partido, cómo iba el marcador y en
| qué cuarto de hora pasó. Salen de columnas que la hoja ya trae.
*/
const [competicionFilter, setCompeticionFilter] = useState(SIN_PRETEMPORADA);
const [estadoFilter, setEstadoFilter] = useState("ALL");
const [tramoFilter, setTramoFilter] = useState("ALL");

  /*
  | Lo que se filtra pulsando los gráficos.
  |
  | Antes iba en un objeto aparte (`visualFilters`) que el cajón no veía: ahora
  | cada dimensión tiene su estado, como en el ABP ofensivo, y todas pasan por
  | la misma lista de `dimensiones` de abajo.
  */
  const [tipoAccionFilter, setTipoAccionFilter] = useState("ALL");
  const [zonaCaidaFilter, setZonaCaidaFilter] = useState("ALL");
  const [zonaAreaFilter, setZonaAreaFilter] = useState("ALL");
  const [perfilGolpeoFilter, setPerfilGolpeoFilter] = useState("ALL");
  const [tipoRemateFilter, setTipoRemateFilter] = useState("ALL");
  const [tipoEnvioFilter, setTipoEnvioFilter] = useState("ALL");
  const [zonaRemateFilter, setZonaRemateFilter] = useState("ALL");
  const [segundoBalonFilter, setSegundoBalonFilter] = useState("ALL");
  const [tipoCarreraFilter, setTipoCarreraFilter] = useState("ALL");
  const [resultadoFilter, setResultadoFilter] = useState("ALL");
  const [calidadFilter, setCalidadFilter] = useState("ALL");
  const [atacantesFilter, setAtacantesFilter] = useState("ALL");

  /* Mientras llega la hoja, el esqueleto; si falla, se dice y se puede
     reintentar (11/10/2026). Antes la página se quedaba en blanco y parecía
     que no había acciones. Cambiar `intento` relanza la descarga saltándose
     la copia del aparato. */
  const [cargando, setCargando] = useState(true);
  /* 14/12/2026 (jueces, tercera vuelta, análisis): la referencia del grupo (Opta) para las tarjetas («menos es mejor», ¿frente a qué?). */
  const referenciaGrupo = useReferenciaGrupoAbp("contra");
  const deltaGrupo = useDeltaGrupoAbp("contra");
  const [error, setError] = useState<unknown>(null);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;

    /* La hoja no trae el marcador: sale de los goles de cada partido (lib/abp/marcador-goles.ts). Sin ellos, la página carga igual. */
    const goles = fetch(`/api/docs?key=${encodeURIComponent(DOC_GOLES)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ data?: { partidos?: PartidoGoles[] } | null }>) : null))
      .then((d) => d?.data?.partidos ?? null)
      .catch(() => null);
    /* El corte y el minuto de Hudl de cada acción (`abp:cortes`, scripts/abp-cortes.mjs). */
    const cortes = fetch(`/api/docs?key=${encodeURIComponent(DOC_CORTES_ABP)}`)
      .then((r) => (r.ok ? (r.json() as Promise<{ data?: DocCortesAbp | null }>) : null))
      .then((d) => d?.data ?? null)
      .catch(() => null);

    /* 17/11/2026: el respaldo de Opta (las jornadas que la hoja aún no tiene y el vídeo de cada acción). Sin él, la página carga igual. */
    const opta = traeRespaldoOpta<FilaHojaOpta>("abp-contra");

    /* 27/11/2026: cada fuente secundaria espera como mucho 8 s (sin ella, la página carga con la hoja; antes, una que no contestaba dejaba el esqueleto para siempre). */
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

        const filas = completaMarcador(parseCSV(t, respaldo.filas), partidos);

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

  /*
  | 07/11/2026 (jueces): esta pantalla abría en la J9 y las otras tres de ABP
  | en la J10, sin decir por qué. Se lee la última jornada de la hoja de ABP
  | ofensivo (de la copia del aparato si ya se abrió) y, si ésta va por
  | detrás, el título de la tabla lo dice: «Último partido cargado: J9».
  */
  const [ultimaOfensiva, setUltimaOfensiva] = useState<JornadaAbp | null>(null);

  useEffect(() => {
    let vivo = true;

    traeCsv(CSV_URL_OFENSIVO)
      .then((t) => {
        if (!vivo) return;

        const lista = jornadasDe(parseCSV(t));
        const clave = ultimaJornada(lista);

        setUltimaOfensiva(lista.find((una) => una.clave === clave) ?? null);
      })
      .catch(() => {});

    return () => {
      vivo = false;
    };
  }, []);

  /* Las jornadas, cada una con su competición: ver `jornadasDe`. */
  const jornadas = useMemo(() => jornadasDe(rows), [rows]);

  /* La clave de cada fila para encontrar su corte (`claveAccionAbp`): en el orden de la hoja, antes de filtrar. */
  const claveDe = useMemo(() => {
    const claves = clavesEnOrden(rows, (r) =>
      r.contexto.jornada.competicion === "liga" && r.contexto.jornada.numero != null && r.contexto.minuto.minuto != null
        ? { lado: "contra", jornada: r.contexto.jornada.numero, minuto: r.contexto.minuto.minuto, accion: r.tipoAccion }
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
  const escudoDe = useEscudos();

  /* Los rivales por la jornada en que se les jugó, con sus acciones y su
     chapa de jornada: ver `lib/abp/rivales-por-jornada.ts`. */
  const rivalesPorJornada = useMemo(() => rivalesPorJornadaDe(rows), [rows]);
  const rivales = useMemo(() => rivalesPorJornada.map((uno) => uno.rival), [rivalesPorJornada]);

const perfiles = useMemo(
  () =>
    [...new Set(rows.map(r => r.perfil))]
      .filter(Boolean)
      .sort(),
  [rows]
);
/*
| Todo lo que se puede filtrar, en un sitio.
|
| Cada dimensión lleva su estado (los del cajón y los de los clics son los
| mismos) y cómo se compara una fila con lo elegido. De aquí salen
| `filtered`, las versiones «sin esta dimensión» con las que se pinta cada
| gráfico y la tira de «Filtrando: …».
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
    clave: "rival",
    etiqueta: "Rival",
    valor: rival,
    poner: setRival,
    coincide: (r, v) => r.rival === v,
  },
  {
    clave: "perfil",
    etiqueta: "Perfil",
    valor: perfil,
    poner: setPerfil,
    coincide: (r, v) => r.perfil === v,
  },
  {
    /* La parte, comparada por el número y no por el texto: la hoja escribe
       «1T» y las de banda «T1», y el día que aquí se cambie no debe romperse. */
    clave: "tiempo",
    etiqueta: "Parte",
    valor: tiempo,
    poner: setTiempo,
    coincide: (r, v) => String(r.contexto.minuto.parte ?? "") === v,
    texto: (v) => `${v}ª parte`,
  },
  {
    clave: "tipoAccion",
    etiqueta: "Tipo acción",
    valor: tipoAccionFilter,
    poner: setTipoAccionFilter,
    coincide: (r, v) => igual(r.tipoAccion, v),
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
    coincide: (r, v) =>
      zonasDeAccion(
        { zonaCaida: r.zonaCaida, zonaRemate: r.zonaRemate },
        "defensive",
      ).includes(v),
    texto: (v) => ZONA_AREA_LABEL[v] ?? v,
  },
  {
    clave: "perfilGolpeo",
    etiqueta: "Perfil de golpeo",
    valor: perfilGolpeoFilter,
    poner: setPerfilGolpeoFilter,
    coincide: (r, v) => igual(r.perfilGolpeo, v),
  },
  {
    clave: "tipoRemate",
    etiqueta: "Tipo remate",
    valor: tipoRemateFilter,
    poner: setTipoRemateFilter,
    coincide: (r, v) => igual(r.tipoRemate, v),
  },
  {
    clave: "tipoEnvio",
    etiqueta: "Tipo envío",
    valor: tipoEnvioFilter,
    poner: setTipoEnvioFilter,
    coincide: (r, v) => igual(r.tipoEnvio, v),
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
    coincide: (r, v) => {
      const calidad = num(r.calidadEnvio);
      return Boolean(calidad) && `Calidad ${calidad}` === v;
    },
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
        Tiempo: r.tiempo,
        Tipo_Envio: r.tipoEnvio,
        Zona_Caida: r.zonaCaida,
        Remate: r.remate,
        Tipo_Remate: r.tipoRemate,
        Zona_Remate: r.zonaRemate,
        xG: String(r.xg),
        Segundo_Balon: r.segundoBalon,
        Resultado_Final: r.resultadoFinal,
      },
      "contra",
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
const filasPerfilGolpeo = sin("perfilGolpeo");
const filasTipoAccion = sin("tipoAccion");
const filasTipoRemate = sin("tipoRemate");
const filasEnvio = sin("tipoEnvio");
const filasRival = sin("rival");
const filasZonaCaida = sin("zonaCaida");
const filasResultado = sin("resultado");
const filasCalidad = sin("calidad");
const filasAtacantes = sin("atacantes");
const filasTramo = sin("tramo");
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
|
| Aquí el sujeto es el rival: remates, xG, goles y ocasiones son lo que nos
| hacen, así que menos es mejor. Sólo el «Gol RMCF» (tras transición) es
| nuestro. Del número de acciones no se juzga nada: conceder córners no es
| ni bueno ni malo por sí solo.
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
  const golesRival = (filas: Row[]) => filas.filter(LECTOR.gol).length;
  const golesRmcf = (filas: Row[]) =>
    filas.filter((r) => normalizaResultado(r.resultadoFinal) === "Gol RMCF").length;
  const peligro = (filas: Row[]) => filas.filter(LECTOR.peligro).length;
  const segundosGanados = (filas: Row[]) => filas.filter((r) => /gan/i.test(r.segundoBalon)).length;
  const segundosJugados = (filas: Row[]) => filas.filter((r) => /gan|perd/i.test(r.segundoBalon)).length;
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
      nombre: "Acciones en contra",
      actual: total(actual),
      media: mediaPorPartido(anteriores, total),
      rango: rangoDe(anteriores, total),
      mejorAlto: null,
      pie: "córners y faltas defendidos",
    },
    {
      clave: "remates",
      nombre: "Remates concedidos",
      actual: remates(actual),
      media: mediaPorPartido(anteriores, remates),
      rango: rangoDe(anteriores, remates),
      mejorAlto: false,
      de: total(actual),
    },
    {
      clave: "conRemate",
      nombre: "Acciones con remate",
      actual: porcentajeDe(actual, remates, total),
      media: porcentajeAgregado(anteriores, remates, total),
      rango: rangoDe(anteriores, (filas) => porcentajeDe(filas, remates, total)),
      formato: formatoPorcentaje,
      mejorAlto: false,
      n: remates(actual),
      de: total(actual),
    },
    {
      clave: "xg",
      nombre: "Goles esperados concedidos",
      actual: xg(actual),
      media: mediaPorPartido(anteriores, xg),
      rango: rangoDe(anteriores, xg),
      formato: unDecimal,
      mejorAlto: false,
      de: total(actual),
    },
    {
      clave: "golesRival",
      nombre: "Goles encajados",
      actual: golesRival(actual),
      media: mediaPorPartido(anteriores, golesRival),
      rango: rangoDe(anteriores, golesRival),
      mejorAlto: false,
      de: total(actual),
    },
    {
      clave: "peligro",
      nombre: "Gol u ocasión del rival",
      actual: porcentajeDe(actual, peligro, total),
      media: porcentajeAgregado(anteriores, peligro, total),
      rango: rangoDe(anteriores, (filas) => porcentajeDe(filas, peligro, total)),
      formato: formatoPorcentaje,
      mejorAlto: false,
      n: peligro(actual),
      de: total(actual),
      pie: "menos es mejor",
    },
    /* 30/10/2026 (expertos): fuera las filas sin juicio posible —0 frente a
       0, o segundos balones de menos de 5 disputas—: ocupaban sitio sin decir nada. */
    ...(golesRmcf(actual) > 0 || (mediaPorPartido(anteriores, golesRmcf) ?? 0) > 0
      ? [
          {
            clave: "golesRmcf",
            nombre: "Goles nuestros tras robar su ABP",
            actual: golesRmcf(actual),
            media: mediaPorPartido(anteriores, golesRmcf),
            mejorAlto: true,
          },
        ]
      : []),
    ...(segundosJugados(actual) >= 5 ? [{
      clave: "segundoBalon",
      nombre: "Segundos balones ganados",
      actual: porcentajeDe(actual, segundosGanados, segundosJugados),
      media: porcentajeAgregado(anteriores, segundosGanados, segundosJugados),
      formato: formatoPorcentaje,
      mejorAlto: true,
      n: segundosGanados(actual),
      de: segundosJugados(actual),
      pie: "más es mejor",
    }] : []),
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
| 16/11/2026 (jueces, ronda 18): para la franja de lo relacionado (como en
| ABP ofensivo). Aquí el sacador y el rematador son del rival: van a la
| plantilla de ese rival.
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
const fichaRival = (equipo: string) => (equipo ? `/scout-rival-individual?equipo=${encodeURIComponent(equipo)}` : null);
/* 27/11/2026 (jueces, ronda 10): los rivales con nombre corto y en tipo de título, como en ABP ofensivo («Águilas», no «ÁGUILAS FC»). */
const tituloEquipo = (equipo: string) => {
  const corto = nombreCorto(equipo);
  return corto === corto.toLocaleUpperCase("es-ES")
    ? corto
        .toLocaleLowerCase("es-ES")
        .split(" ")
        .map((palabra) => `${palabra.charAt(0).toLocaleUpperCase("es-ES")}${palabra.slice(1)}`)
        .join(" ")
    : corto;
};

/* La jornada que se compara es la última de esta hoja y la ofensiva ya va por una posterior. */
const jornadaComparadaObj = jornadas.find((una) => una.clave === jornadaComparada);
const vaPorDetras =
  !!ultimaOfensiva &&
  !!jornadaComparadaObj &&
  jornadaComparada === ultimaJornada(jornadas) &&
  ultimaOfensiva.competicion === jornadaComparadaObj.competicion &&
  comparaJornadas(jornadaComparadaObj, ultimaOfensiva) < 0;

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


  /* 17/12/2026 (estilo visual común, 2.ª vuelta, fútbol y marketing): la serie de cada tarjeta, partido a partido (el último, en oro; raya, la media de los demás). */
  const serieTarjeta = (valor: (filas: typeof filtered) => number, texto: (v: number) => string): { serie: PuntoMini[]; media: number | null } => {
    const serie = jornadas
      .map((j) => ({ j, filas: filtered.filter((r) => r.contexto.jornada.clave === j.clave) }))
      .filter((x) => x.filas.length)
      .map(({ j, filas }) => {
        const v = valor(filas);
        return { v, actual: j.clave === jornadaMarca, titulo: `${j.corto}: ${texto(v)}` };
      });
    const otros = serie.filter((x) => !x.actual).map((x) => x.v);
    return { serie, media: otros.length ? otros.reduce((a, b) => a + b, 0) / otros.length : null };
  };
  /* 27/12/2026 (jueces, fútbol y marketing): el «+20 % vs mediana» es de Opta (6 goles) e iba pegado a los 5 de la hoja: ahora con su cifra y su fuente. */
  const deltaOpta = (clave: string) => {
    const d = deltaGrupo(clave);
    if (!d) return null;
    return (
      <>
        <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-white/60">
          Opta, sin penaltis: {d.valorTexto}
          {d.unidad === "por partido" ? " / partido" : ""}
        </span>
        <span className="whitespace-nowrap">
          <Delta pct={d.pct} sentido={d.mejorAlto === true ? "mas" : d.mejorAlto === false ? "menos" : null} sufijo=" vs mediana" />
        </span>
      </>
    );
  };
  const pctDe = (n: number, de: number) => (de ? (n / de) * 100 : 0);
  const pctTxt = (v: number) => `${v.toFixed(1).replace(".", ",")} %`;

  const metrics = {
  total: filtered.length,

  xg: filtered.reduce(
    (a, b) => a + b.xg,
    0
  ),

  shots: filtered.filter(LECTOR.remate).length,

  // Gol que marca el rival (encajado)
  goalsAgainst: filtered.filter((r) => {
    const res = r.resultadoFinal.toLowerCase();
    return res.includes("gol") && !res.includes("gol rmcf");
  }).length,

  // Gol que marca el RMCF tras transición
  goalsRMCF: filtered.filter((r) =>
    r.resultadoFinal.toLowerCase().includes("gol rmcf")
  ).length,
};

  const tipoAccion =
    countBy(sin("tipoAccion"), "tipoAccion");

  const zonaCaida =
    countBy(filasZonaCaida, "zonaCaida");

  const tipoCarrera =
    countBy(sin("tipoCarrera"), "tipoCarrera");
  
  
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
  
const zonaRemateData =
  countBy(
    sin("zonaRemate")
      .filter((r) => r.zonaRemate)
      /* Una sola porción por zona: «Segundo Palo» cuenta en «2P». */
      .map((r) => ({ ...r, zonaRemate: zonaRemateCorta(r.zonaRemate) })),
    "zonaRemate"
  );

const segundoBalonData =
  countBy(
    sin("segundoBalon").filter(
      (r) => r.segundoBalon
    ),
    "segundoBalon"
  );
const sacadorData =
  useMemo(() => {
    const grouped: Record<
      string,
      number
    > = {};

    filasPerfilGolpeo.forEach((r) => {
      if (!r.perfilGolpeo) return;

      grouped[r.perfilGolpeo] =
        (grouped[r.perfilGolpeo] || 0) +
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
  }, [filasPerfilGolpeo]);
  const rematadoresData =
  useMemo(() => {
    const grouped: Record<
      string,
      number
    > = {};

    filasTipoRemate.forEach((r) => {
      if (
        !r.tipoRemate ||
        [
          "no remate",
          "no aplica",
          "no",
          "sin remate",
          "-",
        ].includes(r.tipoRemate.trim().toLowerCase())
      )
        return;

      grouped[r.tipoRemate] =
        (grouped[r.tipoRemate] || 0) +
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
  }, [filasTipoRemate]);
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

// Desglose completo del resultado final
// (Gol Rival / Ocasión / ABP / Nada / Transición Ofensiva / Gol RMCF)
const resultadoData = useMemo(() => {
  const orden = [
    "Gol Rival",
    "Ocasión",
    "ABP",
    "Nada",
    "Transición Ofensiva",
    "Gol RMCF",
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

// Acciones en las que el rival acaba generando peligro (gol u ocasión)
const accionesPeligrosas = filtered.filter((r) => {
  const res = normalizaResultado(r.resultadoFinal);
  return res === "Gol Rival" || res === "Ocasión";
}).length;

const tasaPeligro =
  filtered.length > 0
    ? (accionesPeligrosas / filtered.length) * 100
    : 0;

// Calidad del envío rival (1-4) frente al peligro que nos genera
const calidadEnvioData = useMemo(() => {
  const grouped: Record<
    number,
    { total: number; xg: number; remates: number }
  > = {};

  filasCalidad.forEach((r) => {
    const calidad = num(r.calidadEnvio);
    if (!calidad) return;

    if (!grouped[calidad]) {
      grouped[calidad] = {
        total: 0,
        xg: 0,
        remates: 0,
      };
    }

    grouped[calidad].total += 1;
    grouped[calidad].xg += r.xg;

    if (
      r.tipoRemate &&
      !["", "No Remate", "No aplica"].includes(r.tipoRemate)
    ) {
      grouped[calidad].remates += 1;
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

// Superioridades que el rival genera en el juego en corto (3v2, 2v1...)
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

      if (normalizaResultado(r.resultadoFinal) === "Gol Rival") {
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

// Estructura de la jugada: atacantes rivales frente al xG concedido
// y a la ocupación media que desplegamos dentro del área.
const estructuraData = useMemo(() => {
  const grouped: Record<
    number,
    { total: number; xg: number; ocupacion: number }
  > = {};

  filasAtacantes.forEach((r) => {
    if (!r.nAtacantes) return;

    if (!grouped[r.nAtacantes]) {
      grouped[r.nAtacantes] = {
        total: 0,
        xg: 0,
        ocupacion: 0,
      };
    }

    grouped[r.nAtacantes].total += 1;
    grouped[r.nAtacantes].xg += r.xg;
    grouped[r.nAtacantes].ocupacion +=
      num(r.oc1P) +
      num(r.ocCentral) +
      num(r.oc2P) +
      num(r.ocFrontal);
  });

  return Object.entries(grouped)
    .map(([atacantes, v]) => ({
      name: `${atacantes} atacantes`,
      total: v.total,
      xgMedio: +(v.xg / v.total).toFixed(3),
      ocupacionMedia: +(v.ocupacion / v.total).toFixed(1),
    }))
    .sort(
      (a, b) => parseInt(a.name) - parseInt(b.name)
    );
}, [filasAtacantes]);
  /*
  | Cuándo nos lanzan el balón parado, y cuándo hacen daño.
  |
  | Antes esto eran dos barras —primera parte y segunda— porque era lo único
  | que traía la hoja. Ahora que se anota el minuto se puede ver el cuarto de
  | hora, que es donde se ve de verdad si el equipo se descuelga al final.
  | Las acciones sin minuto se dejan fuera y se dicen.
  */
  const conMinuto = filasTramo.filter(
    (r) => r.contexto.minuto.tramo !== null
  );

  const sinMinuto = filasTramo.length - conMinuto.length;

  /* «Gol Rival», que es lo que devuelve `normalizaResultado`: comparado con
     «Gol» a secas no casaba nunca y los tramos y el marcador decían siempre
     cero encajados. */
  const esGolRival = (r: Row) =>
    normalizaResultado(r.resultadoFinal) === "Gol Rival";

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
      goles: dentro.filter(esGolRival).length,
    };
  });

  /* Y lo mismo según cómo iba el marcador cuando nos lo lanzaron. */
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
      goles: dentro.filter(esGolRival).length,
      xg: Number(dentro.reduce((suma, r) => suma + r.xg, 0).toFixed(2)),
    };
  });
   const pieLegendProps: Partial<LegendProps> = {
  layout: isNarrow
    ? "horizontal"
    : "vertical",

  verticalAlign: isNarrow
    ? "bottom"
    : "middle",

  align: isNarrow
    ? "center"
    : "right",

  wrapperStyle: {
    fontSize: 11,
    color: "#CBD5E1",
    paddingTop: isNarrow
      ? 20
      : 0,
  },
};
const conversion =
  metrics.shots > 0
    ? (metrics.goalsAgainst / metrics.shots) * 100
    : 0;

const xgAccion =
  metrics.total > 0
    ? metrics.xg / metrics.total
    : 0;

/* Lo que se escribe en el PDF como «Filtros aplicados». */
const activeFilters = [
  ...(hayPretemporada && competicionFilter === SIN_PRETEMPORADA
    ? [{ label: "Competición", value: `${rotuloOficial} (sin pretemporada)` }]
    : []),
  ...chips
    .filter((c) => !(c.clave === "competicion" && competicionFilter === SIN_PRETEMPORADA))
    .map((c) => ({ label: c.etiqueta, value: c.texto })),
];

/* El panel de «Resultado final» se pinta sin su propio filtro: su frase y su
   porcentaje central salen de esas mismas filas. */
const peligrosasResultado = filasResultado.filter(LECTOR.peligro).length;
const tasaPeligroResultado = filasResultado.length
  ? (peligrosasResultado / filasResultado.length) * 100
  : 0;

/* El perfil de golpeo que más xG nos genera con lo que se está viendo. */
const mayorPerfil = filtered
  .reduce((acc, r) => {
    if (!r.perfilGolpeo) return acc;
    const previo = acc.find((uno) => uno.name === r.perfilGolpeo);
    if (previo) previo.xg += r.xg;
    else acc.push({ name: r.perfilGolpeo, xg: r.xg });
    return acc;
  }, [] as { name: string; xg: number }[])
  .sort((a, b) => b.xg - a.xg)[0]?.name;
/* El PDF captura cada gráfico por su id: con las pestañas, se enseñan todos un momento. */
/*
| En segundo plano (08/11/2026), como las de ABP. Fotografía los gráficos que
| hay en la pantalla (`pantalla: true`): mientras tanto los enlaces esperan, y
| en cuanto están hechas las fotos se suelta la pantalla. La tabla, el pie y
| bajar el fichero siguen aunque se cambie de página; la píldora enseña por
| dónde va y avisa al terminar.
*/
const exportaPDF = () => {
  const titulo = "PDF · ABP defensivo";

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
    "ABP DEFENSIVO",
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
    "Real Madrid Castilla · Análisis ABP Defensivo",
    20,
    52
  );

  // ==========================================
  // KPIs
  // ==========================================

const cards = [
  ["ABP", metrics.total.toString()],
  ["xG Concedido", metrics.xg.toFixed(2)],
  ["Remates", metrics.shots.toString()],
  ["Gol Rival", metrics.goalsAgainst.toString()],
  ["Gol RMCF", metrics.goalsRMCF.toString()],
  ["Conversión Rival", `${conversion.toFixed(1)}%`],
];

  cards.forEach(([title, value], i) => {
  const x = 18 + i * 44;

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
    "xG / ABP",
    xgAccion.toFixed(2),
  ],
  [
    /* La hoja defensiva no apunta quién saca: lo que se puede decir es el
       perfil de golpeo que más xG nos concede (el mismo que la tarjeta de
       la pantalla). Antes se rotulaba «Peor Sacador Rival» y salía «Cerrado». */
    "Golpeo con más xG",
    mayorPerfil || "-",
  ],
  [
    "Remates / ABP",
    (
      metrics.shots /
      Math.max(metrics.total, 1)
    ).toFixed(2),
  ],
[
  "Gol Rival / ABP",
  (
    metrics.goalsAgainst /
    Math.max(metrics.total, 1)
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
// DATOS RESUMEN
// ==========================================

const resumen = [
  `• ${metrics.total} acciones ABP defensivas analizadas`,
  `• ${metrics.xg.toFixed(2).replace(".", ",")} goles esperados concedidos`,
`• Conversión rival del ${conversion.toFixed(1)}%`,
`• ${metrics.shots} remates recibidos`,
`• ${metrics.goalsAgainst} goles encajados`,
`• ${metrics.goalsRMCF} goles nuestros tras robar su ABP`,
  ...(mayorPerfil ? [`• Golpeo rival con más goles esperados concedidos: ${mayorPerfil}`] : []),
  `• Goles esperados concedidos por acción: ${xgAccion.toFixed(2).replace(".", ",")}`,
  `• ${tasaPeligro.toFixed(1)}% acaban en gol u ocasión del rival`,
];

// ==========================================
// FILTROS
// ==========================================

const filtros =
  activeFilters
    .filter((f) => f.value !== "ALL")
    .map(
      (f) => `${f.label}: ${f.value}`
    );

const filtrosTexto =
  filtros.length
    ? filtros
    : [
        "Temporada completa",
        "Todas las ABP defensivas",
        "Todos los rivales",
        "Todos los jugadores",
      ];

// altura común para ambas tarjetas
const cardHeight = Math.max(
  60,
  20 +
    Math.max(
      filtrosTexto.length,
      resumen.length
    ) *
      6
);

// ---------- FILTROS ----------

doc.setFillColor(
  248,
  248,
  248
);

doc.roundedRect(
  20,
  118,
  105,
  cardHeight,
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
  cardHeight,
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
    title: "xG por perfil de golpeo",
  },
  {
    id: "grafico-impacto-rematadores",
    title: "xG por tipo de remate",
  },
  {
    id: "grafico-tipo-envio",
    title: "xG por envío",
  },
  {
    id: "grafico-zona-remate",
    title: "Zona remate",
  },
  {
    id: "grafico-segundo-balon",
    title: "Segundo balón",
  },
  {
    id: "grafico-tipo-carrera",
    title: "Tipo carrera",
  },
  {
    id: "grafico-distribucion-periodo",
    title: "Distribución temporal",
  },
  {
    id: "grafico-xg-tipo-accion",
    title: "xG por acción",
  },
  {
    id: "grafico-rivales-xg-concedido",
    title: "Rivales xG",
  },
  {
    id: "grafico-xg-zona-caida",
    title: "xG zona caída",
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
    id: "grafico-conversion",
    title: "Resultado final",
  },
];

const chartNodes =
  document.querySelectorAll(
    charts
      .map((c) => `#${c.id}`)
      .join(", ")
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

  margin: {
    left: 10,
    right: 10,
  },

  tableWidth: "auto",

  didDrawPage: () => {
    paintPage();
  },

head: [[
  "Rival",
  "Tipo Acción",
  "Zona Caída",
  "Tipo Remate",
  "xG",
]],

  body: filtered.map((r) => [
    r.rival,
    r.tipoAccion,
    r.zonaCaida,
    r.tipoRemate,
    r.xg.toFixed(2),
  ]),

  theme: "striped",

  styles: {
    textColor: [30, 30, 30],
    fontSize: 8,
    cellPadding: 2.5,
    overflow: "linebreak",
    valign: "middle",
  },

  headStyles: {
    fillColor: [200, 169, 107],
    textColor: [0, 0, 0],
    fontStyle: "bold",
    halign: "center",
  },

  columnStyles: {
    0: { cellWidth: 55 },
    1: { cellWidth: 45 },
    2: { cellWidth: 55 },
    3: { cellWidth: 55 },
    4: { cellWidth: 50 },
    5: {
      cellWidth: 15,
      halign: "center",
    },
  },

  alternateRowStyles: {
    fillColor: [245, 245, 245],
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
      `Real Madrid Castilla · ABP Defensivo · Página ${i}/${pages}`,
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
    nombre: `ABP_Defensivo_${new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10)}.pdf`,
  };
};
/*
| Las conclusiones de arriba: qué dice lo que se está viendo, no cómo se ha
| hecho. Salen de `filtered`, las mismas filas que pintan los gráficos. Aquí
| el sujeto es el rival: lo que nos genera y lo que le concedemos.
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
| abre): cómo acaban sus córners y faltas, jornada a jornada, el mapa de
| nuestra área y la categoría, con su conclusión en el título
| (components/abp/VisualAbp.tsx). «Detalle» son las pestañas de siempre.
*/
const [vistaPantalla, setVistaPantalla] = useVistaAnalisis("setpieces-def");
const enVisual = vistaPantalla === "visual";
const soloVisual = enVisual && !todoVisible;

/* Las jornadas anteriores a la elegida: la media que cita la conclusión de la zona. */
const anterioresConclusion = jornada !== "ALL" && comparativa ? comparativa.filasAnteriores : null;
const nAnterioresConclusion = comparativa?.anteriores ?? 0;

const conclusiones = (() => {
  if (!filtered.length) return [];

  const resultado = (r: Row) => normalizaResultado(r.resultadoFinal);
  const tasaPeligroDe = (grupo: Row[]) =>
    grupo.filter(LECTOR.peligro).length / grupo.length;

  const ocasiones = filtered.filter((r) => resultado(r) === "Ocasión").length;
  const xg = filtered.reduce((a, r) => a + r.xg, 0);

  /*
  | 10/11/2026 (jueces): la misma definición que la tarjeta «Gol u ocasión»
  | —«1 de 7 acaba en gol u ocasión (el gol de falta directa, 86′)»—, y no
  | «0 ocasiones y 1 gol», que chocaba con «1 de 7».
  */
  const peligroN = filtered.filter(LECTOR.peligro).length;
  const golesDichos = filtered
    .filter(LECTOR.gol)
    .map((r) => `${accionEnPalabras(r.tipoAccion)}${r.contexto.minuto.minuto != null ? `, ${r.contexto.minuto.minuto}′` : ""}`);
  /*
  | 27/11/2026 (jueces, ronda 11): el titular ya dice «98 acciones defendidas:
  | 16 acaban en gol u ocasión (3 goles)»; esta lectura no lo repite: cuáles
  | fueron los goles y los goles esperados, con un decimal.
  */
  const frases: (string | null)[] = [
    golesDichos.length
      ? `${golesDichos.length === 1 ? "El gol encajado" : `Los ${golesDichos.length} goles encajados`}: ${golesDichos.join("; ")}; ${cifra(xg, 1)} goles esperados concedidos en ${plural(filtered.length, "acción", "acciones")}.`
      : peligroN
        ? `${plural(ocasiones, "ocasión", "ocasiones")} y ningún gol; ${cifra(xg, 1)} goles esperados concedidos en ${plural(filtered.length, "acción", "acciones")}.`
        : `${cifra(xg, 1)} goles esperados concedidos en ${plural(filtered.length, "acción", "acciones")}.`,
  ];

  /* «Remates concedidos» y «ocasiones» cuentan las mismas jugadas: se dice, y
     se dice cuáles son, que es lo que se entrena. */
  const conRemate = filtered.filter((r) => LECTOR.remate(r) && resultado(r) === "Ocasión");

  if (conRemate.length > 0 && conRemate.length === ocasiones) {
    /* Las jugadas iguales se agrupan y cada una lleva su minuto: es lo que se busca en el vídeo. */
    const zonaDicha = (z: string) => (/^z\d+$/i.test(z.trim()) ? `zona ${z.trim().slice(1)}` : z.trim().toLowerCase());
    const grupos = new Map<string, Row[]>();

    for (const r of conRemate) {
      const clave = `${accionEnPalabras(r.tipoAccion)}${r.zonaCaida ? hablado(` a ${zonaDicha(r.zonaCaida)}`) : ""}`;

      grupos.set(clave, [...(grupos.get(clave) ?? []), r]);
    }

    const jugadas = [...grupos.entries()].map(([clave, filas]) => {
      const detalle = filas
        .map((r) => {
          const minuto = r.contexto.minuto.minuto;

          return `${minuto != null ? `${minuto}′, ` : ""}${cifra(r.xg, 2)} goles esperados`;
        })
        .join("; ");

      return `${filas.length > 1 ? `${filas.length} × ` : ""}${clave} (${detalle})`;
    });

    /* 29/10/2026: los remates se cuentan todos (los de las tarjetas y la
       tabla) y se dice cuántos fueron ocasión; «1 remate concedido y 1
       ocasión: es la misma jugada» contradecía los 3 remates de arriba. */
    const rematesTodos = filtered.filter(LECTOR.remate).length;
    const cuales = jugadas.join("; ");

    frases.push(
      rematesTodos > conRemate.length
        ? `${plural(rematesTodos, "remate concedido", "remates concedidos")}; sólo ${conRemate.length === 1 ? "uno fue ocasión" : `${conRemate.length} fueron ocasión`}: ${cuales}.`
        : `${plural(rematesTodos, "remate concedido", "remates concedidos")}, ${rematesTodos === 1 ? "y fue ocasión" : "todos ocasión"}: ${cuales}.`,
    );
  }

  /*
  | 27/11/2026 (jueces, ronda 10): una sola zona crítica en toda la página. La
  | conclusión decía segundo palo (por tasa, 4 de 17) y «¿Dónde nos cae?»
  | primer palo (6 de 12). Ahora las dos usan el MISMO criterio y la misma
  | muestra que el campo (zonaDelArea): la zona de donde nacen más acciones que
  | acaban en gol u ocasión suya, con su parte del volumen al lado. Sólo si no
  | hay una que mande (empate o menos de 3), la frase de siempre por tasa.
  */
  const conZonaArea = filtered.filter((r) => zonaDelArea(r.zonaCaida, "defensive"));
  const peligroArea = conZonaArea.filter(LECTOR.peligro);
  const zonasPeligro = [...new Set(conZonaArea.map((r) => zonaDelArea(r.zonaCaida, "defensive")))]
    .map((nombre) => {
      const lista = conZonaArea.filter((r) => zonaDelArea(r.zonaCaida, "defensive") === nombre);
      return { nombre, n: lista.length, k: lista.filter(LECTOR.peligro).length };
    })
    .sort((x, y) => y.k - x.k || x.n - y.n);
  const zonaLider =
    peligroArea.length >= 3 &&
    zonasPeligro[0] &&
    zonasPeligro[0].k >= 2 &&
    !(zonasPeligro[1] && zonasPeligro[1].k === zonasPeligro[0].k) &&
    /* Como el titular del campo: sólo si se lleva más peligro del que le toca por volumen. */
    Math.round((zonasPeligro[0].k / peligroArea.length) * 100) > Math.round((zonasPeligro[0].n / conZonaArea.length) * 100)
      ? zonasPeligro[0]
      : null;
  if (zonaLider) {
    const pk = Math.round((zonaLider.k / peligroArea.length) * 100);
    const pn = Math.round((zonaLider.n / conZonaArea.length) * 100);
    const tendenciaZona = peligroArea.length < MUESTRA_FIRME ? ` · tendencia (${peligroArea.length} con peligro)` : "";
    frases.push(
      `Zona que más concede (el mismo criterio que «¿Dónde nos cae?»): ${zonaLider.nombre}, de ahí nacen ${zonaLider.k} de las ${peligroArea.length} acciones que acaban en gol u ocasión suya (${pk} %) con el ${pn} % de los envíos que caen en el área (${zonaLider.n} de ${conZonaArea.length})${tendenciaZona}. ${
        /* 27/11/2026 (jueces, ronda 11): con menos de 15 con peligro, a vigilar en el vídeo; la tarea, cuando se confirme. */
        peligroArea.length < MUESTRA_FIRME ? "Al vídeo del lunes, para vigilarla; la tarea de esa zona, si se confirma." : "Vídeo el lunes y tarea de vigilancia de esa zona y salida del portero el martes."
      } En goles esperados (calidad de los remates) el reparto es otro: lo dice «Ocupación vs. peligro concedido».`,
    );
  }

  const zona = zonaLider
    ? null
    : mejorGrupo(
        filtered,
        (r) => (esSuperioridad(r.zonaCaida) ? "" : r.zonaCaida),
        tasaPeligroDe,
      );

  if (zona && zona.valor > 0) {
    /*
    | 07/11/2026 (jueces): la zona lleva su base, la del filtro y la media de
    | las jornadas anteriores con su fuente. Con menos de 15 acciones es una
    | tendencia que vigilar, no una orden de tarea para el martes.
    */
    const nombreZona = zonaLegible(hablado(zona.nombre)) || hablado(zona.nombre).toLowerCase();
    const media =
      anterioresConclusion && anterioresConclusion.length
        ? ` (media de las ${nAnterioresConclusion} jornadas anteriores: ${cifra((anterioresConclusion.filter(LECTOR.peligro).length / anterioresConclusion.length) * 100, 1)} % en gol u ocasión)`
        : "";
    const base = `${nombreZona}, ${Math.round(zona.valor * zona.n)} de ${zona.n} en gol u ocasión, frente a ${filtered.filter(LECTOR.peligro).length} de ${filtered.length} en todas sus acciones${media}`;

    frases.push(
      filtered.length < 15
        ? `Tendencia (${filtered.length} acciones): la zona que más concede es ${base}. Si se repite, vídeo y tarea de vigilancia de esa zona y salida del portero.`
        : `Zona que más concede: ${base}. Vídeo el lunes y tarea de vigilancia de esa zona y salida del portero el martes.`,
    );
  }

  const envio = mejorGrupo(
    filtered,
    (r) => r.tipoEnvio,
    (grupo) => grupo.reduce((a, r) => a + r.xg, 0) / grupo.length,
  );

  if (envio && envio.valor > 0) {
    /* Se compara con el mismo global que la lectura de abajo (todas las ABP
       defendidas de la competición), para que la media sea una sola. */
    const base = comparables.length ? comparables : filtered;
    const mediaGlobal = base.reduce((a, r) => a + r.xg, 0) / base.length;
    const casiIgual = Math.abs(envio.valor - mediaGlobal) < 0.02;

    /* 29/10/2026: si la diferencia es menor de 0,02 (el mismo umbral que el
       sacador en ofensivo) no lleva a ninguna decisión y no se dice; «0,01
       igual que el resto (0,03)» se leía como un error. Con pocas acciones,
       «parecido», no «igual». */
    if (!casiIgual) {
      frases.push(
        envio.n < 5
          ? `Envío ${envio.nombre.toLowerCase()}: ${cifra(envio.valor, 2)} goles esperados por acción en ${envio.n} acciones, frente a ${cifra(mediaGlobal, 2)} del resto (indicio, pocas acciones).`
          : `Más daño con el envío ${envio.nombre.toLowerCase()}: ${cifra(envio.valor, 2)} goles esperados por acción, sobre ${envio.n} acciones (media de todas las ABP defendidas: ${cifra(mediaGlobal, 2)}).`,
      );
    }
  }

  /* 07/11/2026: fuera «El rival remata el 43 % de sus ABP»: repetía la
     tarjeta «Remate concedido» y la fila de la tabla. */

  const ganados = filtered.filter((r) => /gan/i.test(r.segundoBalon)).length;
  const perdidos = filtered.filter((r) => /perd/i.test(r.segundoBalon)).length;

  if (ganados + perdidos >= 3) {
    const indicio = ganados + perdidos < 5 ? " Indicio: muestra pequeña." : "";

    /* Siempre en el mismo sentido que la tabla: los que ganamos. */
    frases.push(
      `Segundo balón: ganamos ${ganados} de ${ganados + perdidos} segundos balones (${Math.round((ganados / (ganados + perdidos)) * 100)} %)${perdidos > ganados ? ", menos de la mitad" : ""}.${indicio}`,
    );
  }

  /*
  | 20/11/2026 (jueces, ronda 5): «Segundos balones ganados 25 % frente a
  | 47,9 %» del último partido es lo más entrenable y sólo salía en la tabla.
  | Si queda por debajo de la media de antes, va delante, con su base y
  | «tendencia» si son menos de 15.
  */
  const segundoUltimo = comparativa?.metricas.find((m) => m.clave === "segundoBalon");
  const fraseSegundo =
    jornada === "ALL" && segundoUltimo && segundoUltimo.media != null && segundoUltimo.actual != null && segundoUltimo.actual < segundoUltimo.media - 10
      ? `Segundo balón en el último partido (${comparativa?.partido}): ganamos ${segundoUltimo.n} de ${segundoUltimo.de} (${cifra(segundoUltimo.actual, 0)} %) frente al ${cifra(segundoUltimo.media, 1)} % de media de las ${comparativa?.anteriores} jornadas anteriores${(segundoUltimo.de ?? 0) < MUESTRA_FIRME ? " · tendencia" : ""}.`
      : null;

  if (fraseSegundo) frases.unshift(fraseSegundo);

  const contras = filtered.filter((r) =>
    ["Transición Ofensiva", "Gol RMCF"].includes(resultado(r)),
  ).length;

  if (contras > 0) {
    frases.push(
      `Salimos a la contra en ${contras} de ${filtered.length} ABP rivales.`,
    );
  }

  /* Las conclusiones acaban en tarea: qué jugadas se ven en el vídeo de la
     semana. Va fuera del recorte a cinco para que no se pierda. */
  const minutosRemate = filtered
    .filter((r) => LECTOR.remate(r) || LECTOR.peligro(r))
    .map((r) => r.contexto.minuto.minuto)
    .filter((m): m is number => m != null)
    .sort((a, b) => a - b);
  const cierre =
    minutosRemate.length > 0
      ? `Al vídeo de la semana: ${plural(minutosRemate.length, "jugada", "jugadas")} con remate o peligro (${minutosRemate.map((m) => `${m}′`).join(", ")}) y cómo se defendió cada una.`
      : null;

  /*
  | 10/11/2026 (jueces): las conclusiones cierran con «Qué entrenamos» atado
  | al dato, como en banda. Con un gol encajado, la tarea va a esa acción;
  | si no, a lo que más concede en las tarjetas (más abajo, con la lectura).
  */
  const golEncajado = filtered.find(LECTOR.gol);
  /*
  | 20/11/2026 (jueces, ronda 4): con la temporada entera no había objetivo.
  | Entonces, el de nuestros buenos partidos: la tasa de remate que no
  | superamos en uno de cada tres (percentil 33 por partido, con 3 acciones
  | o más), si queda al menos 3 puntos por debajo de hoy.
  | 11/12/2026 (jueces, semana3, regla 13): el «Qué pasa» habla de gol u
  | ocasión del rival y el objetivo iba en % con remate. Ahora el objetivo se
  | pone en la MISMA unidad (gol u ocasión) siempre que haya uno por debajo de
  | hoy; sólo si no lo hay, se queda en remate, y lo dice.
  */
  const metaCon = (mide: (r: Row) => boolean, margen: number) => {
    const hoy = (filtered.filter(mide).length / filtered.length) * 100;
    const porJornada = new Map<string, Row[]>();
    for (const r of filtered) {
      const clave = r.contexto.jornada.clave;
      if (clave) porJornada.set(clave, [...(porJornada.get(clave) ?? []), r]);
    }
    const tasas = [...porJornada.values()]
      .filter((filas) => filas.length >= 3)
      .map((filas) => (filas.filter(mide).length / filas.length) * 100)
      .sort((x, y) => x - y);
    if (tasas.length < 4) return null;
    const meta = metaDeTasas(tasas);
    return meta && meta.pct <= hoy - margen ? meta : null;
  };
  const metaPeligro = metaCon(LECTOR.peligro, 1);
  const enPeligro = Boolean(metaPeligro) || Boolean(anterioresConclusion && anterioresConclusion.length);
  const mideObjetivo = enPeligro ? LECTOR.peligro : LECTOR.remate;
  const unidadObjetivo = enPeligro ? "en gol u ocasión del rival" : "con remate";
  const hoyRemate = Math.round((filtered.filter(mideObjetivo).length / filtered.length) * 100);
  const metaPartidos = metaPeligro ?? metaCon(LECTOR.remate, 3);
  /*
  | 20/11/2026 (jueces, ronda 5): «hoy 30 %» era la temporada (en la J12 fue
  | un 45,5 %). Con la temporada a la vista se dice así, con su base, y al lado
  | el último partido; con una jornada elegida, «en esta jornada».
  */
  const remateTemporada = `en la temporada ${cifra((filtered.filter(mideObjetivo).length / filtered.length) * 100, 1)} % (${filtered.filter(mideObjetivo).length} de ${filtered.length})`;
  const remateUltimo = (() => {
    if (jornada !== "ALL" || !jornadaComparada) return "";
    const filas = filtered.filter((r) => r.contexto.jornada.clave === jornadaComparada);
    if (!filas.length) return "";
    const n = filas.filter(mideObjetivo).length;
    return `; en la ${filas[0].contexto.jornada.corto || "última jornada"}, ${cifra((n / filas.length) * 100, 1)} % (${n} de ${filas.length})`;
  })();
  const objetivoRemate =
    anterioresConclusion && anterioresConclusion.length
      ? `objetivo: como mucho ${Math.round((anterioresConclusion.filter(mideObjetivo).length / anterioresConclusion.length) * 100)} % ${unidadObjetivo} (media de las ${nAnterioresConclusion} jornadas anteriores; en esta jornada ${hoyRemate} %)`
      : metaPartidos
        ? /* 27/11/2026 (jueces, ronda 10): la base del objetivo en la misma frase. 11/12 (semana3): con menos de 8 partidos, tendencia. */
          `objetivo: como mucho ${metaPartidos.pct} % ${unidadObjetivo}, ${metaPartidos.nivel} (lo logramos en ${metaPartidos.logrados} de ${metaPartidos.partidos} partidos con 3 acciones o más${metaPartidos.partidos < 8 ? "; tendencia, pocos partidos" : ""})`
        : "";
  /*
  | 27/11/2026 (jueces, ronda 11, fútbol): el objetivo medía otra cosa (remate
  | en global) que la carencia (la zona de la que nace el peligro). Con zona
  | que manda, se cuenta lo mismo que la carencia: las acciones del rival que
  | caen ahí y acaban en gol u ocasión, con el nivel de nuestro mejor tercio de
  | partidos en esa misma cifra (partidos con 2 o más ahí). Y en tres líneas:
  | la tarea, qué se cuenta y el objetivo con su base.
  */
  const enZonaLider = zonaLider ? (r: Row) => zonaDelArea(r.zonaCaida, "defensive") === zonaLider.nombre : null;
  const metaZona = (() => {
    if (!enZonaLider || !zonaLider) return null;
    const porJornada = new Map<string, Row[]>();
    for (const r of filtered.filter(enZonaLider)) {
      const clave = r.contexto.jornada.clave;
      if (clave) porJornada.set(clave, [...(porJornada.get(clave) ?? []), r]);
    }
    const tasas = [...porJornada.values()]
      .filter((filas) => filas.length >= 2)
      .map((filas) => (filas.filter(LECTOR.peligro).length / filas.length) * 100)
      .sort((x, y) => x - y);
    if (tasas.length < 4) return null;
    const hoy = (zonaLider.k / zonaLider.n) * 100;
    const meta = metaDeTasas(tasas);
    return meta && meta.pct <= hoy - 3 ? meta : null;
  })();
  const cuandoTarea = jornada === "ALL" ? "en la temporada" : "en esta jornada";
  const tarea = golEncajado
    ? `Qué entrenamos${filtered.length < MUESTRA_FIRME ? " (tendencia que vigilar)" : ""}: ${
        /directa/i.test(golEncajado.tipoAccion)
          ? "barrera y colocación del portero en la falta directa"
          : /c[oó]rner/i.test(golEncajado.tipoAccion)
            ? "marcas y primer contacto en el córner defensivo"
            : `defensa de la ${hablado(golEncajado.tipoAccion.trim().toLowerCase())}`
      }${zonaLider && metaZona ? `, con vigilancia de ${zonaLider.nombre.toLowerCase()}` : ""} (gol encajado: ${[golEncajado.contexto.jornada.corto, golEncajado.rival ? tituloEquipo(golEncajado.rival) : "", golEncajado.contexto.minuto.minuto != null ? `${golEncajado.contexto.minuto.minuto}′` : ""].filter(Boolean).join(" · ")}${(() => {
        /* 17/11/2026 (jueces, ronda 20): con el dato que la sostiene, «3 goles de 92 (3,3 %)». */
        const g = filtered.filter(LECTOR.gol).length;
        /* 05/12/2026 (jueces): por qué manda esta acción aunque otra tenga más % de peligro: cuántos de los goles salen de ella. */
      const familia = (t: string) => (/directa/i.test(t) ? "directa" : /c[oó]rner/i.test(t) ? "corner" : t.trim().toLowerCase());
        const deEsta = filtered.filter((r) => LECTOR.gol(r) && familia(r.tipoAccion) === familia(golEncajado.tipoAccion)).length;
        return g > 1 ? `; ${g} goles en ${filtered.length} acciones, ${deEsta} de ellos así` : "";
      })()}).${
        zonaLider && metaZona
          ? `\nSe cuenta: las acciones del rival que caen en ${zonaLider.nombre.toLowerCase()} y acaban en gol u ocasión; ${cuandoTarea}, ${zonaLider.k} de ${zonaLider.n} (${Math.round((zonaLider.k / zonaLider.n) * 100)} %).\nObjetivo: como mucho ${metaZona.pct} %, ${metaZona.nivel} ahí (lo logramos en ${metaZona.logrados} de ${metaZona.partidos} partidos con 2 acciones o más en esa zona${peligroArea.length < MUESTRA_FIRME ? "; tendencia, pocas acciones" : ""}).`
          : `\nSe cuenta: las acciones del rival que acaban ${unidadObjetivo === "con remate" ? "en remate" : "en gol u ocasión"}; ${remateTemporada.replace(/^en la temporada /, `${cuandoTarea}, `)}${remateUltimo}.${objetivoRemate ? `\nObjetivo: ${objetivoRemate.replace(/^objetivo: /, "")}.` : ""}`
      }`
    : null;

  /* 16/11/2026 (jueces): menos párrafos; dos hallazgos, el vídeo y la tarea. */
  return [...frases.filter(Boolean).slice(0, 2), cierre, tarea].filter(Boolean);
})();

/* Las cuatro tarjetas de arriba (02/11/2026). Aquí el acierto es del rival
   —gol u ocasión suya—, así que lo que «funciona» es lo que menos concede. */
const lectura = useMemo(
  () =>
    lecturaRapida({
      filas: filtered,
      acierto: LECTOR.peligro,
      mejorAlto: false,
      jornada: LECTOR.jornada,
      dimensiones: [
        {
          nombre: "zona de caída",
          categoria: (r) => (esSuperioridad(r.zonaCaida) ? "" : r.zonaCaida),
          rotulo: hablado,
          entrenar: (v) => `Defender ${v}: marca, primer contacto y salida del portero`,
        },
        {
          nombre: "tipo de envío",
          categoria: (r) => r.tipoEnvio,
          entrenar: (v) => `Envío ${v.toLowerCase()} del rival: orientación y ajuste de la línea`,
        },
        {
          nombre: "tipo de carrera",
          categoria: (r) => r.tipoCarrera,
          entrenar: (v) => `Carrera ${v.toLowerCase()}: seguimiento del atacante hasta el remate`,
        },
        {
          nombre: "perfil de golpeo",
          categoria: (r) => r.perfilGolpeo,
          entrenar: (v) => `Golpeo ${v.toLowerCase()}: colocación según la trayectoria`,
        },
        { nombre: "tipo de acción", categoria: (r) => r.tipoAccion, rotulo: hablado },
      ],
    }),
  [filtered],
);

/* Sin gol encajado, «Qué entrenamos» sale de lo que más concede en las tarjetas (10/11/2026). */
const conclusionesVista = (() => {
  if (conclusiones.some((c) => typeof c === "string" && c.startsWith("Qué entrenamos")) || !lectura?.entrenar) return conclusiones;

  /* 17/11/2026 (jueces, ronda 20): en %, con su base y el objetivo con la misma unidad que el dato. */
  const h = lectura.entrenar.hallazgo;
  const pcH = (k: number, n: number) => (n ? Math.round((k / n) * 100) : 0);
  const mediaAntes =
    anterioresConclusion && anterioresConclusion.length ? pcH(anterioresConclusion.filter(LECTOR.peligro).length, anterioresConclusion.length) : null;
  const objetivo =
    mediaAntes !== null
      ? `→ objetivo: como mucho ${mediaAntes} % (media de las ${nAnterioresConclusion} jornadas anteriores, la misma cuenta)`
      : `; el resto, ${h.aciertosResto} de ${h.resto} (${pcH(h.aciertosResto, h.resto)} %) → objetivo: como mucho ${pcH(h.aciertosResto, h.resto)} %`;

  return [
    ...conclusiones,
    `Qué entrenamos${h.n < MUESTRA_FIRME ? " (tendencia que vigilar)" : ""}: ${lectura.entrenar.titulo}. ${jornada === "ALL" ? "En la temporada" : "En esta jornada"}, ${h.aciertos} de ${h.n} ${h.aciertos === 1 ? "acaba" : "acaban"} en gol u ocasión del rival (${pcH(h.aciertos, h.n)} %)${objetivo}.`,
  ];
})();

/*
| 17/12/2026 (estilo visual común, 2.ª vuelta, análisis y marketing): una cifra
| en el titular («Córner: 3 de 4 goles encajados»), «tendencia» en la Pastilla
| de la conclusión y la zona que más concede como primera lectura plegada.
*/
const conclusionDef: { titular: string; zona: string; tendencia: boolean; golesTipo?: Row[]; tipoGol?: string } | undefined = filtered.length
  ? (() => {
      const p = filtered.filter(LECTOR.peligro).length;
      const g = filtered.filter(LECTOR.gol).length;
      const base = `${filtered.length} ${filtered.length === 1 ? "acción defendida" : "acciones defendidas"}`;

      if (p === 0) return { titular: `${base} y ninguna acaba en gol u ocasión del rival`, zona: "", tendencia: false };

      /*
      | 10/12/2026 (jueces): el titular describía («122 acciones defendidas: 18
      | acaban…»), no concluía. Ahora abre con la acción de la que salen más goles
      | y la zona que más concede (el mismo criterio que «¿Dónde nos cae?»), con
      | la orden; el recuento queda al final, como base.
      */
      const mayusculaInicial = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
      const familia = (t: string) => (/directa/i.test(t) ? "Falta directa" : /c[oó]rner/i.test(t) ? "Córner" : mayusculaInicial(hablado(t.trim().toLowerCase())));
      const golesPorTipo = new Map<string, number>();
      for (const r of filtered.filter(LECTOR.gol)) golesPorTipo.set(familia(r.tipoAccion), (golesPorTipo.get(familia(r.tipoAccion)) ?? 0) + 1);
      const [tipoGol, nGol] = [...golesPorTipo.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
      const conZona = filtered.filter((r) => zonaDelArea(r.zonaCaida, "defensive"));
      const peligroZona = conZona.filter(LECTOR.peligro);
      const zonas = [...new Set(conZona.map((r) => zonaDelArea(r.zonaCaida, "defensive")))]
        .map((nombre) => ({ nombre, k: peligroZona.filter((r) => zonaDelArea(r.zonaCaida, "defensive") === nombre).length }))
        .sort((x, y) => y.k - x.k);
      const lider = peligroZona.length >= 3 && zonas[0] && zonas[0].k >= 2 && !(zonas[1] && zonas[1].k === zonas[0].k) ? zonas[0] : null;
      const partes = [
        /* 14/12/2026 (jueces, tercera vuelta, análisis): con su base (de cuántas acciones de ese tipo) y, con menos de 5 goles, «tendencia». */
        g >= 2 && nGol >= 2
          ? `${g < 5 ? "Tendencia · " : ""}${tipoGol}: ${nGol} de los ${g} goles (en ${filtered.filter((r) => familia(r.tipoAccion) === tipoGol).length} acciones de ${tipoGol.toLowerCase()})`
          : "",
        lider ? `${String(lider.nombre).toLowerCase()}, ${lider.k} de las ${peligroZona.length} ocasiones que caen en zona → vigilancia de ${String(lider.nombre).toLowerCase()}` : "",
      ].filter(Boolean);
      /* 14/12/2026 (fútbol): una sola idea; el recuento ya está en la barra y no se repite en la cola. */
      if (partes.length >= 2 || (partes.length === 1 && g >= 2 && nGol >= 2)) {
        /*
        | 27/12/2026 (jueces, análisis, fútbol y marketing): «Córner: 4 de 5 goles
        | encajados (95 acciones de córner)» ni comparaba ni acababa en nada que
        | entrenar. Ahora: de qué tipo salen los goles, cuánto peligro da ese tipo
        | (gol u ocasión, con su base) y la zona donde cayeron esos goles con la
        | orden; la comparación con el resto, en la primera lectura plegada.
        */
        const delTipo = filtered.filter((r) => familia(r.tipoAccion) === tipoGol);
        const resto = filtered.filter((r) => familia(r.tipoAccion) !== tipoGol);
        const kTipo = delTipo.filter(LECTOR.peligro).length;
        const kResto = resto.filter(LECTOR.peligro).length;
        const pcT = Math.round((kTipo / Math.max(1, delTipo.length)) * 100);
        const pcR = Math.round((kResto / Math.max(1, resto.length)) * 100);
        const golesTipo = delTipo.filter(LECTOR.gol);
        const zonasGol = new Map<string, number>();
        for (const r of golesTipo) {
          const z = zonaDelArea(r.zonaCaida, "defensive");
          if (z) zonasGol.set(String(z), (zonasGol.get(String(z)) ?? 0) + 1);
        }
        const [zg1, zg2] = [...zonasGol.entries()].sort((a, b) => b[1] - a[1]);
        const zonaGol = zg1 && zg1[1] >= 2 && !(zg2 && zg2[1] === zg1[1]) ? zg1 : null;
        const zonaOrden = zonaGol ? zonaGol[0].toLowerCase() : lider ? String(lider.nombre).toLowerCase() : "";
        const frase = (z: string) => (/frontal/.test(z) ? "la frontal" : /6 ?m|penalti/.test(z) ? "el punto de penalti" : `el ${z}`);
        return {
          titular: `${tipoGol}: ${nGol} de los ${g} goles encajados; ${pcT} % en gol u ocasión (${kTipo} de ${delTipo.length})${zonaOrden ? ` → reforzar ${frase(zonaOrden)}` : ""}`,
          zona: [
            `${tipoGol}: ${kTipo} de ${delTipo.length} (${pcT} %) en gol u ocasión del rival, frente a ${pcR} % del resto (${kResto} de ${resto.length}).`,
            zonaGol ? `${zonaGol[1]} de esos ${nGol} goles caen en ${frase(zonaGol[0].toLowerCase())}.` : "",
            lider ? mayusculaInicial(`${String(lider.nombre).toLowerCase()}: ${lider.k} de las ${peligroZona.length} ocasiones que caen en zona → vigilancia de ${String(lider.nombre).toLowerCase()}.`) : "",
          ]
            .filter(Boolean)
            .join(" "),
          tendencia: g < 5,
          golesTipo,
          tipoGol,
        };
      }
      if (partes.length) return { titular: mayusculaInicial(partes.join("; ")), zona: "", tendencia: false };

      return { titular: `${base}: ${p} ${p === 1 ? "acaba" : "acaban"} en gol u ocasión del rival${g ? ` (${g === 1 ? "1 gol" : `${g} goles`})` : ""}`, zona: "", tendencia: false };
    })()
  : undefined;
const titularConclusiones = conclusionDef?.titular;

/* Bajo cada tarjeta, la media de las jornadas anteriores (10/11/2026, jueces): 42,9 % no se leía sin contexto. */
const mediaAnterior = (clave: string, formato?: (n: number) => string) => {
  const m = jornada !== "ALL" && comparativa && comparativa.anteriores > 0 ? comparativa.metricas.find((x) => x.clave === clave) : undefined;

  if (!m || m.media == null || !comparativa) return undefined;

  return `Media de las ${comparativa.anteriores} jornadas anteriores: ${formato ? formato(m.media) : cifra(m.media, 1)}`;
};
const pctComa = (n: number) => `${n.toFixed(1).replace(".", ",")} %`;

/*
| El pie de lectura de cada sección.
|
| Se llama como función y no se usa como componente: así el bloque se pinta con
| lo que ya hay calculado arriba —`filtered` contra `rows`— sin que ningún panel
| tenga que volver a filtrar por su cuenta.
*/
const pie = (
  opciones: {
    metrica?: ClaveMetrica;
    dimension?: string;
    /* Agrupar por resultado y medir producción es circular: ver el pie. */
    dimensionDerivada?: boolean;
    categoria?: (fila: Row) => string;
    destacado?: boolean;
    motivoFuera?: string;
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
    sentido="defensivo"
    unidad="acciones"
    {...opciones}
  />
);


/* 17/11/2026 (ronda 19): los goles de la hoja en la temporada, para cuadrarlos con Opta en «¿Y frente a la categoría?». */
const ligaHoja = rows.filter((r) => r.contexto.jornada.competicion === "liga");
const golesHoja = ligaHoja.length
  ? { goles: ligaHoja.filter(LECTOR.gol).length, acciones: ligaHoja.length, jornadas: new Set(ligaHoja.map((r) => r.contexto.jornada.clave)).size }
  : null;

/** Cuánta gente ponemos en una zona para lo que concede: ocupación (parte del total) menos goles esperados (parte del total). */
const z2 = (z: { gente: number; xg: number }, gente: number, xg: number) => z.gente / gente - z.xg / xg;

/*
| «¿DÓNDE NOS CAE?», CRUZANDO ENVÍOS Y OCUPACIÓN (11/12/2026, jueces, semana3).
| Las dos capas ya estaban en el mapa, en pestañas distintas, y la conclusión
| útil no se veía: la zona que más envíos recibe es la que menos gente
| defiende. Con la misma regla que el mapa (ocupación media de las acciones
| con estructura apuntada; envíos por zona de caída), si la zona con más
| envíos es también la de menos ocupación, el titular lo dice con la orden.
| Si no se da, se queda el titular de siempre (el del peligro).
*/
const tituloCruceZonas = (() => {
  const filas = sin("zonaArea");
  const claves = ["1P", "central", "2P", "frontal"] as const;
  const campo = { "1P": "oc1P", central: "ocCentral", "2P": "oc2P", frontal: "ocFrontal" } as const;
  const conEstructura = filas.filter((r) => claves.some((z) => num(r[campo[z]]) > 0));
  if (conEstructura.length < MUESTRA_FIRME) return undefined;
  const zonas = claves.map((z) => {
    const nombre = ZONA_AREA_LABEL[z].toLowerCase();
    const caen = filas.filter((r) => zonaDelArea(r.zonaCaida, "defensive") === nombre);
    return {
      nombre,
      envios: caen.length,
      peligro: caen.filter(LECTOR.peligro).length,
      xg: caen.reduce((t, r) => t + r.xg, 0),
      gente: conEstructura.reduce((t, r) => t + num(r[campo[z]]), 0) / conEstructura.length,
    };
  });
  const enArea = zonas.reduce((t, z) => t + z.envios, 0);
  if (enArea < MUESTRA_FIRME) return undefined;
  const masEnvios = [...zonas].sort((a, b) => b.envios - a.envios)[0];
  const menosGente = [...zonas].sort((a, b) => a.gente - b.gente)[0];
  /*
  | 14/12/2026 (jueces, segunda vuelta, fútbol y análisis): si la zona con más
  | envíos no es la de menos gente, se mira la zona de donde más gol u ocasión
  | suya nace (la que manda el titular del peligro). Si ésa es la de menos
  | gente, el titular lo cruza con una sola base y una orden concreta; el
  | desglose del peligro baja al pie. Si no lo es, esa parte no se añade.
  */
  if (masEnvios.nombre !== menosGente.nombre || masEnvios.envios === 0) {
    const porPeligro = [...zonas].sort((a, b) => b.peligro - a.peligro);
    const lider = porPeligro[0];
    const peligroZonas = zonas.reduce((t, z) => t + z.peligro, 0);
    if (!lider || lider.peligro < 2 || (porPeligro[1] && porPeligro[1].peligro === lider.peligro) || lider.nombre !== menosGente.nombre) return undefined;
    const peligroTotal = filas.filter(LECTOR.peligro).length;
    const fuera = peligroTotal - peligroZonas;
    const nombreL = lider.nombre.charAt(0).toUpperCase() + lider.nombre.slice(1);
    const tendencia = peligroZonas < MUESTRA_FIRME;
    /* 17/12/2026 (estilo visual común, jueces): titular de una línea con la cifra; la frase entera y la base, al ⓘ. */
    return {
      titulo: `${tendencia ? "Tendencia · " : ""}${nombreL}: ${lider.envios} de ${enArea} envíos con ${cifra(lider.gente, 1)} de los nuestros → un hombre más`,
      /* 14/12/2026 (jueces, tercera vuelta, análisis): una sola línea de base, bajo el mapa, que ata las tres cuentas (acciones, envíos al área y ocupación). */
      pie: `${nombreL} recibe ${lider.envios} de los ${enArea} envíos que caen en el área (${Math.round((lider.envios / enArea) * 100)} %) y es la zona con menos gente, ${cifra(lider.gente, 1)} jugadores de media → ${tendencia ? "vigilarla: " : ""}meter un hombre más en el ${lider.nombre}. Base: ${filas.length} acciones del rival. ${enArea} caen en las cuatro zonas del área (las ${filas.length - enArea} restantes, fuera: en corto, a la barrera o sin zona apuntada); la ocupación, en las ${conEstructura.length} con la estructura apuntada. De las ${peligroTotal} en gol u ocasión suya, ${peligroZonas} caen en las zonas y ${lider.peligro} en ${lider.nombre}${fuera > 0 ? ` (${fuera === 1 ? "la restante" : `las ${fuera} restantes`}, fuera)` : ""}.`,
    };
  }
  const nombre = masEnvios.nombre.charAt(0).toUpperCase() + masEnvios.nombre.slice(1);
  const peligroTotal = filas.filter(LECTOR.peligro).length;
  /*
  | 27/12/2026 (jueces, fútbol): «Primer palo → un hombre más» se decidía por
  | envíos y gente, y el panel de al lado decía que el 44 % de los goles
  | esperados concedidos nace en 6 m / penalti. Si la zona de más peligro no es
  | la de más envíos, se dicen las dos y de dónde sale ese hombre (la zona con
  | más gente para lo poco que concede).
  */
  const xgArea = zonas.reduce((t, z) => t + z.xg, 0);
  const masXg = [...zonas].sort((a, b) => b.xg - a.xg)[0];
  const pcXg = (z: (typeof zonas)[number]) => (xgArea > 0 ? Math.round((z.xg / xgArea) * 100) : 0);
  if (xgArea > 0 && masXg && masXg.nombre !== masEnvios.nombre && pcXg(masXg) > pcXg(masEnvios)) {
    const gente = zonas.reduce((t, z) => t + z.gente, 0);
    const sobra = [...zonas]
      .filter((z) => z.nombre !== masEnvios.nombre && z.nombre !== masXg.nombre && gente > 0)
      .sort((a, b) => z2(b, gente, xgArea) - z2(a, gente, xgArea))[0];
    const al = (z: string) => (/frontal/.test(z) ? "a la frontal" : /6 ?m|penalti/.test(z) ? "a 6 m / penalti" : `al ${z}`);
    const en = (z: string) => (/frontal/.test(z) ? "en la frontal" : /6 ?m|penalti/.test(z) ? "en 6 m / penalti" : `en el ${z}`);
    const de = (z: string) => (/frontal/.test(z) ? "de la frontal" : /6 ?m|penalti/.test(z) ? "de 6 m / penalti" : `del ${z}`);
    return {
      titulo: `Más envíos ${al(masEnvios.nombre)} (${masEnvios.envios} de ${enArea}); más peligro ${en(masXg.nombre)} (${pcXg(masXg)} %)${sobra ? ` → el hombre más, ${de(sobra.nombre)}` : ""}`,
      pie: `${nombre} recibe ${masEnvios.envios} de los ${enArea} envíos que caen en el área y la defendemos con ${cifra(masEnvios.gente, 1)} jugadores de media, la zona con menos gente; pero el ${pcXg(masXg)} % de los goles esperados concedidos en el área nace ${en(masXg.nombre)} (${pcXg(masEnvios)} % ${en(masEnvios.nombre)}).${
        sobra ? ` El hombre más sale ${de(sobra.nombre)}: ${cifra(sobra.gente, 1)} jugadores de media para el ${pcXg(sobra)} % de los goles esperados.` : ""
      }` as string | undefined,
    };
  }
  return {
    titulo: `${nombre}: ${masEnvios.envios} de ${enArea} envíos con ${cifra(masEnvios.gente, 1)} de los nuestros → un hombre más`,
    pie: `${nombre}: recibe ${masEnvios.envios} de los ${enArea} envíos que caen en el área (${Math.round((masEnvios.envios / enArea) * 100)} %) y la defendemos con ${cifra(masEnvios.gente, 1)} jugadores de media, la zona con menos gente${
      masEnvios.peligro && peligroTotal ? `; ahí nacen ${masEnvios.peligro} de las ${peligroTotal} que acaban en gol u ocasión suya` : ""
    } → un jugador más en ${masEnvios.nombre}.` as string | undefined,
  };
})();

/* Las filas de «Visual» y sus colores: las comparten la conclusión (la barra de cómo acaban) y las láminas. */
const filasVisual: FilaVisualAbp[] = filtered.map((r) => {
  const res = normalizaResultado(r.resultadoFinal);
  return {
    jornada: r.contexto.jornada,
    cat:
      res === "Gol Rival"
        ? "gol"
        : res === "Ocasión"
          ? "ocasion"
          : LECTOR.remate(r)
            ? "remate"
            : res === "Gol RMCF" || res === "Transición Ofensiva"
              ? "nuestra"
              : "sin",
    exito: LECTOR.peligro(r),
    /* 17/11/2026 (ronda 20): la misma regla que el mapa, para que titular y pie den la misma base. */
    zona: zonaDelArea(r.zonaCaida, "defensive"),
    tipo: r.tipoAccion ? hablado(r.tipoAccion.trim()) : "",
  };
});
const categoriasVisual: CategoriaVisual[] = [
  { clave: "gol", rotulo: "Gol del rival", color: COLOR_DESENLACE.peor },
  { clave: "ocasion", rotulo: "Ocasión del rival", color: COLOR_DESENLACE.peorSuave },
  { clave: "remate", rotulo: "Remate sin ocasión", color: COLOR_DESENLACE.remate },
  { clave: "sin", rotulo: "Sin remate", color: COLOR_DESENLACE.nada },
  { clave: "nuestra", rotulo: "Salimos a la contra o marcamos", color: COLOR_DESENLACE.mejor },
];

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">

  <Sidebar />


        <div className="min-w-0 flex-1">
          <Topbar />

          {/* 17/12/2026 (estilo visual común, 2.ª vuelta): margen derecho reservado para el ⋮ flotante, que tapaba leyendas y barras. */}
          <section className="laminas-quietas pl-4 pr-12 sm:pl-8 sm:pr-[72px] pb-8 sm:pb-12 pt-3 sm:pt-5">

  <AbpHeader
    area="RMCF Castilla · Colectivo"
    title="ABP en contra"
    lead={
      textosExplicativos
        ? "Córners y faltas en contra: cómo defiende el Castilla el balón parado y qué le acaban generando desde cada tipo de acción."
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
      <EsqueletoPantalla titulo="ABP en contra" />
    </div>
  ) : error && rows.length === 0 ? (
    <div className="mt-6">
      <EstadoError titulo="No se ha podido cargar la hoja de ABP defensivo" error={error} onReintentar={reintenta} />
    </div>
  ) : (
    <>

  {/* 16/11/2026 (jueces, ronda 18): el rival del partido y el de la semana, a un toque. */}
  <RelacionadoAbp
    pantalla="setpieces_def"
    rival={rivalAnalizado}
    etiqueta={etiquetaAnalizada}
    numeroEnHoja={numeroEnHoja}
    marcado={jornada === "ALL" && rival === "ALL"}
    className="mt-6"
  />


  {/* Selector + KPIs */}
  <div className="mt-6 min-w-0">{/* 14/12/2026 (jueces, tercera vuelta, marketing): sin tarjeta contenedora: la conclusión ya lleva su marco; plana como el resto. */}

    {/* Las conclusiones antes que las tarjetas, también en el ordenador (10/11/2026, jueces). */}
    {/* 17/11/2026 (jueces, ronda 19): en Visual, primero el gráfico de cómo
        acaban, luego el titular y la orden; el resto de frases, plegado. */}
    {enVisual ? (
      <>
      <ConclusionPlegada
        items={[conclusionDef?.zona, ...conclusionesVista]}
        titular={titularConclusiones}
        marca={filtered.length && filtered.length < MUESTRA_FIRME ? `tendencia · ${filtered.length} acciones del rival` : conclusionDef?.tendencia ? "tendencia · menos de 5 goles" : undefined}
        grafico={
          filasVisual.length ? (
            <>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">
                ¿Cómo acaban? · {jornada === "ALL" ? "la temporada" : etiquetaAnalizada ?? "lo filtrado"} · {filasVisual.length} {filasVisual.length === 1 ? "acción del rival" : "acciones del rival"}
                {/* 28/11/2026 (jueces, estilo): el sentido, fijo junto a la barra. 17/12/2026 (2.ª vuelta): en Pastilla y UNA sola vez en la pantalla (fuera de las tarjetas y del partido a partido). */}
                <span className="ml-1.5 inline-block align-middle normal-case tracking-normal">
                  <Pastilla color={ESTADO.neutro} titulo="Naranja: lo que acaba en gol u ocasión del rival. En toda esta pantalla, menos es mejor.">▼ menos es mejor</Pastilla>
                </span>
              </p>
              {/* 17/12/2026 (2.ª vuelta, fútbol y marketing): la leyenda en una línea (las cifras, en la barra), como en ABP ofensivo. */}
              <BarraReparto filas={filasVisual} categorias={categoriasVisual} compacta rotulosFuera />
              {/* 27/12/2026 (jueces, fútbol): los goles de la conclusión, seguidos, con el mismo reproductor que «Ver las 7 seguidas». */}
              {conclusionDef?.golesTipo?.length ? (
                <div className="mt-2">
                  <ReproductorSeguido
                    rotulo={(n) => `▶ Ver ${n === conclusionDef.golesTipo!.length ? "los" : n} ${n === 1 ? "gol" : "goles"} de ${(conclusionDef.tipoGol ?? "").toLowerCase()}`}
                    cortes={conclusionDef.golesTipo.flatMap((r) => {
                      const clave = claveDe.get(r);
                      const v = clave ? enlacesVistos.get(clave)?.video : undefined;
                      return v
                        ? [{ video: v, titulo: `${r.contexto.jornada.corto} · ${nombreCorto(r.rival)} · ${r.contexto.minuto.minuto ?? ""}′`, detalle: "gol en contra", tono: "text-rose-400" }]
                        : [];
                    })}
                  />
                </div>
              ) : null}
            </>
          ) : null
        }
        /* 14/12/2026 (jueces, tercera vuelta, fútbol): la tarea ya creada en el microciclo (sólo con «Qué entrenar y microciclo»). */
        enlace={enlaceTareaAbp(aspectoDeTexto(titularConclusiones ?? ""), "defensivo")}
        /* 05/12/2026 (jueces): qué pasa, qué entrenamos y el objetivo a la vista; lo demás, plegado. */
        aLaVista={0}
        className="mt-5"
      />
      {/* 28/11/2026 (jueces, estilo): el mismo «partido a partido» que ABP ofensivo, con las ocasiones del rival y «menos es mejor». */}
      <PeligroPorJornada defensivo filas={filasVisual} marca={jornada === "ALL" ? jornadaMarca : null} todas={jornada === "ALL" && rival === "ALL" ? jornadas : []} />
      </>
    ) : vista === "resumen" ? (
      <Conclusiones
        items={conclusionesVista}
        titular={titularConclusiones}
        enlace={{ href: "/abp-microciclo", rotulo: "Ver la tarea en el microciclo de ABP" }}
        className="mt-5"
      />
    ) : null}
    {/* 11/12/2026 (jueces, semana3): el mismo orden en las cuatro pantallas de ABP del partido: «¿Cómo acaban?» y la conclusión arriba; los filtros y los rivales, plegados, debajo (como en banda). */}
    <div className="mt-5 min-w-0">
    {/* Cuatro desplegables sin etiqueta ocupaban la cabecera: plegados y
        rotulados, el contenido empieza arriba. */}
    <FilterDrawer
      activeCount={chips.length}
      summary="7 filtros disponibles"
    >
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
          { value: "ALL", label: "Todas las jornadas" },
          ...jornadas.map((una) => ({
            value: una.clave,
            label: una.etiqueta,
          })),
        ]}
      />

      {/* Cómo iba el partido cuando nos lanzaron el ABP. */}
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

      {/* Es la columna «Perfil» (derecho / izquierdo), la misma que el chip
          «Perfil» de la tira; «Perfil de golpeo» (abierto / cerrado) es otro
          filtro, el de su gráfico. */}
      <Select
        label="Perfil"
        value={perfil}
        onChange={setPerfil}
        options={[{ value: "ALL", label: "Todos los perfiles" }, ...perfiles]}
      />

      <Select
        label="Parte"
        value={tiempo}
        onChange={setTiempo}
        options={[
          { value: "ALL", label: "Las dos partes" },
          { value: "1", label: "Primera parte" },
          { value: "2", label: "Segunda parte" },
        ]}
      />
    </FilterDrawer>
{/* 14/12/2026 (jueces, segunda vuelta, marketing): «Rivales (16) ›» iba suelto bajo los filtros y repetía el selector «Rival · por jornada» que ya está dentro de «Filtros» (plegado, con escudo y jornada): queda sólo ése. */}
    </div>
    {/*
    | CUATRO TARJETAS (30/10/2026, expertos). Acciones, remates, goles
    | esperados por remate y el golpeo que más concede ya estaban en la tabla
    | del partido o en los gráficos: aquí sólo lo que se mira primero. Los
    | goles nuestros tras robar su ABP siguen en la tabla y en el filtro.
    */}
    <div className="mt-5 grid min-w-0 grid-cols-2 gap-3 sm:mt-6 xl:grid-cols-4">
  <Card
  /* 16/11/2026 (jueces): en la tabla «Remates concedidos» es un número (3);
     aquí es un porcentaje, y se llama como la fila de la tabla en %. */
  /* 27/12/2026 (jueces, marketing): «Acciones rivales con…» se cortaba a 390 px. */
  title="Nos rematan"
  serie={serieTarjeta((f) => pctDe(f.filter(LECTOR.remate).length, f.length), pctTxt)}
  referencia={[mediaAnterior("conRemate", pctComa), referenciaGrupo("RematesCrnrOPP", "remates de córner que concede")].filter(Boolean).join(" ") || undefined}
  value={
    metrics.total
      ? `${(
          (metrics.shots /
            metrics.total) *
          100
        ).toFixed(1).replace(".", ",")} %`
      : "0 %"
  }
  hint="ABP del rival que acaban en remate · menos es mejor"
  muestra={{ n: metrics.shots, de: metrics.total, unidad: "acciones" }}
  />

<Card
  title="Gol u ocasión"
  value={`${tasaPeligro.toFixed(1).replace(".", ",")} %`}
  serie={serieTarjeta((f) => pctDe(f.filter(LECTOR.peligro).length, f.length), pctTxt)}
  hint="ABP que nos generan peligro real · menos es mejor"
  muestra={{ n: accionesPeligrosas, de: metrics.total, unidad: "acciones" }}
  referencia={[mediaAnterior("peligro", pctComa), referenciaGrupo("ChncSetPl|OPP", "ocasiones a balón parado que concede")].filter(Boolean).join(" ") || undefined}
  />

  <Card
    title="Goles esperados concedidos"
    fuente="Hoja del vídeo"
    value={unDecimal(metrics.xg)}
    serie={serieTarjeta((f) => f.reduce((a, r) => a + r.xg, 0), (v) => `${unDecimal(v)} goles esperados`)}
  /* 14/12/2026 (fútbol): con la misma base que la de ABP ofensivo («Acumulados · 0,16 por partido en 16»). */
  hint={(() => {
    const vistos = new Set(filtered.map((r) => r.contexto.jornada.clave).filter(Boolean)).size;
    return vistos > 1
      ? `Acumulados · ${(metrics.xg / vistos).toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por partido en ${vistos} · menos es mejor`
      : "La calidad de sus remates, sumada · menos es mejor";
  })()}
  /* 16/11/2026 (jueces): la misma base que las otras dos tarjetas. */
  muestra={{ n: metrics.total, de: metrics.total, unidad: "acciones", soloBase: true }}
  referencia={mediaAnterior("xg", unDecimal)}
  />

  <Card
  title="Goles encajados"
  fuente="Hoja del vídeo"
  value={metrics.goalsAgainst.toLocaleString()}
  serie={serieTarjeta((f) => f.filter((r) => { const res = r.resultadoFinal.toLowerCase(); return res.includes("gol") && !res.includes("gol rmcf"); }).length, (v) => `${v} ${v === 1 ? "gol" : "goles"}`)}
  delta={deltaOpta("GoalSetPly|OPP")}
  hint="Encajados desde su ABP · menos es mejor"
  muestra={{ n: metrics.goalsAgainst, de: metrics.total, unidad: "acciones" }}
  pocosCasos
  activo={resultadoFilter === "Gol Rival"}
  onClick={() => pulsa("resultado", "Gol Rival")}
  referencia={[mediaAnterior("golesRival", (n) => cifra(n, 1)), referenciaGrupo("GoalSetPly|OPP", "goles encajados a balón parado")].filter(Boolean).join(" ") || undefined}
  />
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
                competicionFilter === SIN_PRETEMPORADA ||
                competicionFilter === "ALL" ? (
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
                Con «Todas las jornadas» elegido se compara la última igualmente. */}
            {/* Las conclusiones en pocas frases, antes de los gráficos. */}
            <div className="mt-6 flex justify-end lg:px-2">
              <ConmutadorVista vista={vistaPantalla} onCambia={setVistaPantalla} />
            </div>

            {soloVisual && (
              <VisualAbp
                frente={
                  /* 27/11/2026 (jueces, ronda 11): la nota de la ronda 10 decía que no coincidían, pero las dos salen de las mismas columnas (CrnrOnTgt + CrnrOffTgt del rival): es la misma cifra. */
                  /* 17/12/2026 (estilo visual común, 2.ª vuelta): `compacto`, titular de una línea; la nota, al ⓘ del bloque. */
                  <FrenteAlRival
                    area="abp-def"
                    golesHoja={golesHoja}
                    rivalFiltro={rival !== "ALL" ? rival : ""}
                    rivalPartido={rivalAnalizado}
                    compacto
                    notaBase="«Remates que concede tras córner» es la misma cifra que «remates de córner en contra» de «¿Y frente a la categoría?»: los remates del rival tras córner, a puerta y fuera, por partido."
                  />
                }
                filas={filasVisual}
                categorias={categoriasVisual}
                marca={jornada === "ALL" ? jornadaMarca : null}
                repartoArriba
                tipoFrenteAlResto
                /* 28/11/2026 (jueces, estilo): el partido a partido ya va arriba, bajo la conclusión. */
                tendenciaEnUnaLinea
                /* 17/12/2026 (estilo visual común, 2.ª vuelta): fuentes y notas de cada lámina, al ⓘ. */
                compacto
                unidad={{ uno: "acción del rival", varios: "acciones del rival", genero: "f" }}
                exito={{ uno: "acaba en gol u ocasión suya", varios: "acaban en gol u ocasión suya", mejorAlto: false }}
                fuente="Hoja de ABP defensivo · con los filtros de arriba"
                mapa={{
                  pregunta: "¿Dónde nos cae?",
                  titulo: tituloCruceZonas?.titulo,
                  pie: tituloCruceZonas?.pie,
                  pieDebajo: true,
                  porPeligro: true,
                  ambito: { dentro: "caen en el área", fuera: "fuera de las cuatro zonas" },
                  nodo: (
                    <ABPZoneMap
                      mode="defensive"
                      /* 27/11/2026 (jueces): el mismo césped claro que en ABP ofensivo; en modo día era un pozo negro. */
                      claroEnDia
                      zonaFiltro={zonaAreaFilter === "ALL" ? null : zonaAreaFilter}
                      onZonaFiltro={(zona) => setZonaAreaFilter(zona ?? "ALL")}
                      rows={sin("zonaArea").map((r) => ({
                        zonaCaida: r.zonaCaida,
                        zonaRemate: r.zonaRemate,
                        xg: r.xg,
                        resultadoFinal: r.resultadoFinal,
                        tipoRemate: r.tipoRemate,
                        oc1P: num(r.oc1P),
                        ocCentral: num(r.ocCentral),
                        oc2P: num(r.oc2P),
                        ocFrontal: num(r.ocFrontal),
                      }))}
                    />
                  ),
                }}
                acciones={
                  accionesLista.length
                    ? {
                        titulo: `${listaDeLaMarca && etiquetaAnalizada ? `El último partido · ${etiquetaAnalizada}${rivalAnalizado ? ` · ${nombreCorto(rivalAnalizado)}` : ""} · ` : ""}Acción a acción · ${accionesLista.length === 1 ? "la acción" : `las ${accionesLista.length}`} del rival${(() => {
                          /* 14/12/2026 (jueces, segunda vuelta): «con su vídeo» sólo si lo tienen; si no, no se promete. */
                          const conVideo = accionesLista.filter((a) => a.clave && enlacesVistos.has(a.clave)).length;
                          return conVideo === 0 ? "" : conVideo === accionesLista.length ? " con su vídeo" : ` · ${conVideo} con su vídeo`;
                        })()}`,
                        nodo: (
                          <>
                            <AccionesDelPartido
                              acciones={accionesLista}
                              enlaces={enlacesVistos}
                              fichaDe={() => fichaRival(rivalAnalizado)}
                              videoPorMinuto={videoAccion}
                              /* 27/11/2026 (jueces, ronda 10): cómo lo defendimos, en la pizarra ABP con el rival ya elegido. */
                              pizarra={rivalAnalizado && new Set(accionesLista.map((a) => a.rival)).size <= 1 ? { rival: rivalAnalizado, texto: "Cómo lo defendimos, en la pizarra" } : undefined}
                            />
                            {/* 14/12/2026 (jueces, tercera vuelta, marketing): el rival del partido, a su ficha con él ya elegido. */}
                            {rivalAnalizado && new Set(accionesLista.map((a) => a.rival)).size <= 1 ? (
                              <EnlaceFichaRival rival={rivalAnalizado} rotulo={`La ficha de ${nombreCorto(rivalAnalizado)} →`} />
                            ) : null}
                            {/* 14/12/2026 (jueces, segunda vuelta, marketing): del partido, a su balón parado con el rival ya elegido. */}
                            {rivalAnalizado && new Set(accionesLista.map((a) => a.rival)).size <= 1 ? (
                              <Link
                                href={enlaceAbpRival(rivalAnalizado)}
                                className="mr-2 mt-3 inline-flex min-h-9 items-center rounded-full border border-white/10 px-3 py-1.5 text-[12px] font-semibold hover:bg-white/[0.05]"
                                style={{ color: "var(--rmcf-gold-ink)" }}
                              >
                                El balón parado de {nombreCorto(rivalAnalizado)} →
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
                liga={<OptaAbpDia lado="contra" hoja={golesHoja} />}
              />
            )}

            <div className={soloVisual ? "hidden" : ""}>
            <div className="mt-6 lg:px-2">
              <Pestanas
                etiqueta="Vistas del balón parado defensivo"
                valor={vista}
                onCambia={setVista}
                opciones={[
                  { clave: "resumen", label: "Resumen", icono: PestanaLayoutDashboard },
                  { clave: "donde", label: "Dónde cae", icono: PestanaCrosshair },
                  { clave: "como", label: "Cómo nos atacan", icono: PestanaWorkflow },
                  { clave: "quien", label: "Quién nos hace daño", icono: PestanaUsers },
                  { clave: "cuando", label: "Cuándo", icono: PestanaClock },
                  { clave: "clips", label: "Clips de la jornada", corto: "Clips", icono: PestanaFilm },
                  { clave: "opta", label: "Categoría · Opta", corto: "Opta", icono: PestanaDatabase },
                ]}
              />
            </div>

            {/*
            | Coding de nuestro ABP defensivo (03/12/2026, el analista: «lo del coding
            | de ABP rival… con el propio»): los clips de nuestra jornada (la subcarpeta
            | «… CASTILLA»), con la misma criba, etiquetas y texto. Es la misma sesión
            | que «Clips de la jornada» de ABP a favor; aquí abre en córner en contra.
            */}
            {!enVisual && vista === "clips" && (
              <div className="mt-5 lg:px-2">
                <CodingAbpRival equipo={null} lado="propio" carpetaInicial="CORNER DEF" />
              </div>
            )}

            {/* Opta (10/11/2026): lo que nos hacen a balón parado frente a la categoría. Sólo se monta (y se pide) en su pestaña. */}
            {!enVisual && vista === "opta" && (
              <div className="mt-5 lg:px-2">
                <OptaAbpDia lado="contra" hoja={golesHoja} />
              </div>
            )}

            <div className={oculto("resumen")}>
            <LecturaRapida
              lectura={lectura}
              unidad="acciones"
              acierto="en gol u ocasión del rival"
              mejorAlto={false}
              objetivo={
                anterioresConclusion && anterioresConclusion.length
                  ? {
                      tasa: anterioresConclusion.filter(LECTOR.peligro).length / anterioresConclusion.length,
                      fuente: nAnterioresConclusion === 1 ? "la jornada anterior" : `media de las ${nAnterioresConclusion} jornadas anteriores`,
                    }
                  : null
              }
              tarea={{ href: "/abp-microciclo", rotulo: "Ver la tarea en el microciclo de ABP" }}
              className="mt-6"
            />
            {comparativa && (
    <ComparativaPartido
      title={vaPorDetras ? `Último partido cargado: ${comparativa.partido}` : undefined}
      partido={comparativa.partido}
      anteriores={{ n: comparativa.anteriores, rotulo: comparativa.anteriores === 1 ? "la jornada anterior" : `la media de las ${comparativa.anteriores} jornadas anteriores` }}
      metricas={comparativa.metricas}
      tira={comparativa.tira}
      /* 16/11/2026 (jueces): con menos de 15 acciones, «▲+16,2 puntos» es un indicio en gris, no una alerta. */
      muestraMinima={MUESTRA_FIRME}
      nota={
        jornada === "ALL"
          ? "Con «Todas las jornadas» elegido, aquí se compara la última; el resto de la página suma todos los partidos. La media es por partido, con los mismos filtros. Verde: mejor que la media; naranja: peor; gris: no se juzga."
          : "La media es por partido, con los mismos filtros que el resto de la página menos el de jornada. Verde: mejor que la media; naranja: peor; gris: no se juzga."
      }
      className="mb-6"
    />
  )}


            {/* La lectura de cabecera: lo que dicen los KPI de arriba puestos
                al lado del global y de las jornadas anteriores. */}
            <div className="mt-6">
              {/* Por zona de caída (07/11/2026, jueces): «Lo más frecuente es
                  córner, 6 de 7» repetía la tabla; dónde nos cae no está arriba. */}
              {/* 16/11/2026 (jueces): si una acción no tiene zona de caída (el
                  córner en corto), el bloque dice cuál queda fuera y por qué. */}
              {pie({
                destacado: true,
                dimension: "zona de caída",
                categoria: (r) => zonaLegible(r.zonaCaida),
                motivoFuera: (() => {
                  const fuera = filtered.filter((r) => !zonaLegible(r.zonaCaida));

                  return fuera.length && fuera.every((r) => /corto/i.test(`${r.tipoEnvio} ${r.zonaCaida}`))
                    ? fuera.length === 1 ? `${hablado(fuera[0].tipoAccion.trim().toLowerCase())} en corto` : "sacadas en corto"
                    : undefined;
                })(),
              })}
            </div>

            {accionesLista.length > 0 && (
              <Panel title="Acción a acción" className="mt-6">
                <AccionesDelPartido acciones={accionesLista} enlaces={enlacesVistos} fichaDe={() => fichaRival(rivalAnalizado)} videoPorMinuto={videoAccion} />
              </Panel>
            )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6 mt-8 md:mt-10">
<div className={`md:col-span-2 ${oculto("donde")}`}>
<Panel title="Mapa de zonas del área" analisis={pie({ dimension: "zona de caída", categoria: (r) => r.zonaCaida })}>
  <div id="grafico-zone-map">
    <ABPZoneMap
      mode="defensive"
      zonaFiltro={zonaAreaFilter === "ALL" ? null : zonaAreaFilter}
      onZonaFiltro={(zona) => setZonaAreaFilter(zona ?? "ALL")}
      rows={sin("zonaArea").map((r) => ({
        zonaCaida: r.zonaCaida,
        zonaRemate: r.zonaRemate,
        xg: r.xg,
        resultadoFinal: r.resultadoFinal,
        tipoRemate: r.tipoRemate,
        oc1P: num(r.oc1P),
        ocCentral: num(r.ocCentral),
        oc2P: num(r.oc2P),
        ocFrontal: num(r.ocFrontal),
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
    tiempo: r.tiempo,
    minuto: r.contexto.minuto.minuto ?? undefined,
    perfil: r.perfil,

    tipoAccion: r.tipoAccion,
    perfilGolpeo: r.perfilGolpeo,
    tipoEnvio: r.tipoEnvio,
    zonaCaida: r.zonaCaida,
    calidadEnvio: r.calidadEnvio,

    nAtacantes: r.nAtacantes,
    tipoCarrera: r.tipoCarrera,

    oc1P: r.oc1P,
    ocCentral: r.ocCentral,
    oc2P: r.oc2P,
    ocFrontal: r.ocFrontal,

    remate: r.remate,
    tipoRemate: r.tipoRemate,
    zonaRemate: r.zonaRemate,

    xG: r.xg,

    segundoBalon: r.segundoBalon,
    resultadoFinal: r.resultadoFinal,
  }))}
/>
  </div>
</Panel>
</div>

<div className={`md:col-span-2 ${oculto("como")}`}>
<Panel title="Flujo defensivo">
  <div id="grafico-abp-objective-flow">
   <ABPObjectiveFlow
  mode="defensive"
  seleccion={{
    accion: tipoAccionFilter === "ALL" ? undefined : tipoAccionFilter,
    medio: tipoEnvioFilter === "ALL" ? undefined : tipoEnvioFilter,
    /* El valor tal cual: con «3v2» el flujo resalta su nodo de
       superioridades pero sólo cuenta los 3v2, como el resto de la página. */
    zona: zonaCaidaFilter === "ALL" ? undefined : zonaCaidaFilter,
    resultado: resultadoFilter === "ALL" ? undefined : resultadoFilter,
  }}
  onSeleccion={(col: ABPFlowCol, valor) =>
    ({
      accion: setTipoAccionFilter,
      medio: setTipoEnvioFilter,
      zona: setZonaCaidaFilter,
      resultado: setResultadoFilter,
    })[col](valor ?? "ALL")
  }
  rows={sin("tipoAccion", "tipoEnvio", "zonaCaida", "resultado").map((r) => ({
    jornada: r.contexto.jornada.corto,
    rival: r.rival,
    tiempo: r.tiempo,
    minuto: r.contexto.minuto.minuto ?? undefined,
    tipoAccion: r.tipoAccion,
    tipoEnvio: r.tipoEnvio,
    calidadEnvio: r.calidadEnvio,
    zonaCaida: r.zonaCaida,
    zonaRemate: r.zonaRemate,
    xG: Number(r.xg ?? 0),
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
  </Chart></div>
</Panel>
<Panel className={oculto("donde")} title="Zona caída">
  <div id="grafico-zona-caida">
  <Chart>
    <PieChart>
      <Pie
        data={zonaCaida}
        onClick={(_, i) =>
          zonaCaida[i] && pulsa("zonaCaida", zonaCaida[i].name)
        }
        dataKey="total"
        nameKey="name"
innerRadius={isMobile ? 65 : 95}
outerRadius={isMobile ? 90 : 120}
        paddingAngle={4}
        cornerRadius={8}
        stroke="transparent"
      >
        {zonaCaida.map(
          (d, i) => (
            <Cell
              key={i}
              fill={
                PIE_COLORS[
                  i %
                    PIE_COLORS.length
                ]
              }
              {...pinta("zonaCaida", d.name)}
            />
          )
        )}<Label
  value={zonaCaida.reduce((suma, d) => suma + d.total, 0)}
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
        onClick={(e) => pulsa("zonaCaida", String(e.value))}
      />
    </PieChart>
  </Chart></div>
</Panel>
{/* Era «Impacto sacador», pero la hoja defensiva no anota sacador: el
    gráfico reparte por perfil de golpeo, y así se llama (19/10/2026). */}
<Panel className={oculto("quien")} title="Goles esperados concedidos por perfil de golpeo" analisis={pie({ metrica: "xg", dimension: "perfil de golpeo", categoria: (r) => r.perfilGolpeo })}>
  <div id="grafico-impacto-sacador">
  <Chart>
    <BarChart
      data={sacadorData}
      layout="vertical"
      onClick={pulsaIndice(sacadorData, (d) => pulsa("perfilGolpeo", d.name))}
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

        tick={{
          fill: "#94A3B8",
        }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis
        type="category"
        dataKey="name"
       width={
  isNarrow
    ? 180
    : 240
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
          <Cell key={d.name} fill={COLORS.blue} {...pinta("perfilGolpeo", d.name)} />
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
{/* Igual: sin columna de rematador, esto es el xG por tipo de remate. */}
<Panel className={oculto("quien")} title="Goles esperados concedidos por tipo de remate" analisis={pie({ dimension: "tipo de remate", categoria: (r) => r.tipoRemate })}><div id="grafico-impacto-rematadores">
  <Chart>
    <BarChart
      data={rematadoresData}
      layout="vertical"
      onClick={pulsaIndice(rematadoresData, (d) => pulsa("tipoRemate", d.name))}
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
    ? 180
    : 240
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
          <Cell key={d.name} fill={COLORS.gold} {...pinta("tipoRemate", d.name)} />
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
<Panel className={oculto("como")} title="Goles esperados concedidos por tipo de envío" analisis={pie({ metrica: "xg", dimension: "tipo de envío", categoria: (r) => r.tipoEnvio })}><div id="grafico-tipo-envio">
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
    ? 180
    : 240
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
<Panel className={oculto("donde")} title="Zona remate" analisis={pie({ metrica: "xg", dimension: "zona de remate", categoria: (r) => r.zonaRemate })}><div id="grafico-zona-remate">
  <Chart>
    <PieChart>
      <Pie
        data={zonaRemateData}
        onClick={(_, i) =>
          zonaRemateData[i] && pulsa("zonaRemate", zonaRemateData[i].name)
        }
        dataKey="total"
        nameKey="name"
        innerRadius={isMobile ? 65 : 95}
        outerRadius={isMobile ? 90 : 120}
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
 value={zonaRemateData.reduce(
  (acc, item) => acc + item.total,
  0
)}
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
<Panel className={oculto("donde")} title="Segundo balón" analisis={pie({ dimension: "segundo balón", categoria: (r) => r.segundoBalon })}><div id="grafico-segundo-balon">
  <Chart>
    <PieChart>
      <Pie
        data={segundoBalonData}
        onClick={(_, i) =>
          segundoBalonData[i] && pulsa("segundoBalon", segundoBalonData[i].name)
        }
        dataKey="total"
        nameKey="name"
        innerRadius={isMobile ? 65 : 95}
        outerRadius={isMobile ? 90 : 120}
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
        )}
        <Label
  value={segundoBalonData.reduce(
  (acc, item) => acc + item.total,
  0
)}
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

<Panel className={oculto("como")} title="Tipo carrera" analisis={pie({ dimension: "tipo de carrera", categoria: (r) => r.tipoCarrera })}><div id="grafico-tipo-carrera">
  <Chart>
    <PieChart>
      <Pie
        data={tipoCarrera}
        onClick={(_, i) =>
          tipoCarrera[i] && pulsa("tipoCarrera", tipoCarrera[i].name)
        }
        dataKey="total"
        nameKey="name"
        innerRadius={isMobile ? 65 : 95}
        outerRadius={isMobile ? 90 : 120}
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
        )} 
        <Label
  value={tipoCarrera.reduce((suma, d) => suma + d.total, 0)}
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
<Panel className={oculto("cuando")} title="Momento del partido" analisis={pie({ metrica: "volumen", dimension: "tramo", categoria: (r) => TRAMOS.find((uno) => uno.key === r.contexto.minuto.tramo)?.label ?? "" })}><div id="grafico-distribucion-periodo">
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Lo que nos lanzan por tramos de 15&apos;, con los remates que sacan.
    {sinMinuto > 0 &&
      ` ${sinMinuto} acciones quedan fuera por no tener minuto registrado.`}
  </p>

  </Explicativo>

  <Chart>
    <BarChart
      data={timeline}
      onClick={pulsaIndice(timeline, (d) => pulsa("tramo", d.key))}
      style={{ cursor: "pointer" }}
    >
  <CartesianGrid
    stroke="#1E232A"
    vertical={false}
  />

  {/* `interval={0}`: en el móvil se perdía una etiqueta de cada dos. */}
  <XAxis
    dataKey="tramo"
    interval={0}
    tick={{ fontSize: 11 }}
    axisLine={false}
    tickLine={false}
  />

  <YAxis
    axisLine={false}
    tickLine={false}
  />

  <Tooltip />

  <Bar
    name="Acciones"
    dataKey="total"
    fill={COLORS.green}
    radius={[8, 8, 0, 0]}
  >
    {timeline.map((d) => (
      <Cell key={d.key} fill={COLORS.green} {...pinta("tramo", d.key)} />
    ))}
    <LabelList
      dataKey="total"
      position="top"
    />
  </Bar>

  {/* Los remates del rival: un tramo con muchos córners y ninguno es otra
      cosa que un tramo con tres y dos cabezazos al palo. */}
  <Bar
    name="Remates del rival"
    dataKey="remates"
    fill={COLORS.gold}
    radius={[8, 8, 0, 0]}
  >
    {timeline.map((d) => (
      <Cell key={d.key} fill={COLORS.gold} {...pinta("tramo", d.key)} />
    ))}
  </Bar>
</BarChart>
      
  </Chart></div>
</Panel>

{/*
  Qué nos lanzan según cómo va el marcador.

  La hoja defensiva no tiene «Resultado RMC» ni «Resultado RIVAL»: el
  marcador sale de JORNADA y MINUTO cruzados con los goles de cada partido de
  liga (lib/abp/marcador-goles.ts). Es la lectura que dice si el equipo se
  desordena a balón parado cuando se pone por delante, que es donde se
  pierden los partidos.
*/}
<Panel className={oculto("cuando")} title="Según el marcador" analisis={pie({ dimension: "marcador", categoria: (r) => ESTADOS.find((uno) => uno.key === r.contexto.marcador.estado)?.label ?? "" })}><div id="grafico-abp-marcador">
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Acciones y remates del rival según cómo iba el partido, calculado con el
    minuto de cada acción y los goles del partido.
    {sinMarcador > 0 &&
      ` ${sinMarcador} ${sinMarcador === 1 ? "acción queda" : "acciones quedan"} fuera: son de pretemporada o no tienen el minuto anotado.`}
  </p>

  </Explicativo>

  {/* Con todo fuera, tres barras a cero parecían un fallo (19/10/2026). */}
  {filasEstado.length > 0 && conMarcador.length === 0 ? (
    <EstadoVacio
      className="mb-4"
      titulo="No se puede saber cómo iba el partido en estas acciones"
      texto="El marcador se calcula con el minuto de cada acción y los goles de los partidos de liga. Los amistosos no tienen esos goles; en liga, anota el MINUTO en la hoja de córners en contra."
    />
  ) : null}

  <Chart>
    <BarChart
      data={porMarcador}
      onClick={pulsaIndice(porMarcador, (d) => pulsa("estado", d.key))}
      style={{ cursor: "pointer" }}
    >
      <CartesianGrid stroke="#1E232A" vertical={false} />

      <XAxis
        dataKey="estado"
        interval={0}
        tick={{ fontSize: 11 }}
        axisLine={false}
        tickLine={false}
      />

      <YAxis axisLine={false} tickLine={false} />

      <Tooltip />

      <Bar dataKey="total" radius={[8, 8, 0, 0]} maxBarSize={54}>
        {porMarcador.map((fila) => (
          <Cell
            key={fila.key}
            fill={ESTADO_COLOR[fila.key]}
            {...pinta("estado", fila.key)}
          />
        ))}

        <LabelList dataKey="total" position="top" />
      </Bar>
    </BarChart>
  </Chart>
</div>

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
          {fila.goles} encajado{fila.goles === 1 ? "" : "s"}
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
<Panel className={oculto("como")} title="Goles esperados concedidos por tipo de acción" analisis={pie({ metrica: "xg", dimension: "tipo de acción", categoria: (r) => r.tipoAccion })}><div id="grafico-xg-tipo-accion">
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
    ? 180
    : 240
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

<Panel className={oculto("quien")} title="Goles esperados concedidos a cada rival" analisis={pie({ metrica: "xg", dimension: "rival", categoria: (r) => r.rival })}><div id="grafico-rivales-xg-concedido">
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
<Panel className={oculto("donde")} title="Goles esperados concedidos por zona de caída" analisis={pie({ metrica: "xg", dimension: "zona de caída", categoria: (r) => r.zonaCaida })}><div id="grafico-xg-zona-caida">
  <Chart>
    <BarChart
  data={xgZonaCaida}
  layout="vertical"
  onClick={pulsaIndice(xgZonaCaida, (d) => pulsa("zonaCaida", d.name))}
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
      ? 180
      : 240
  }
  interval={0}
  axisLine={false}
  tickLine={false}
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
    ocasión del rival ({tasaPeligroResultado.toFixed(1)}%). Pulsa un sector para
    filtrar.
  </p>

  </Explicativo>

  <div id="grafico-conversion">
  <Chart>
    <PieChart>
      <Pie
        data={resultadoData}
        onClick={(_, i) =>
          resultadoData[i] && pulsa("resultado", resultadoData[i].name)
        }
        dataKey="total"
        nameKey="name"
innerRadius={isMobile ? 65 : 95}
outerRadius={isMobile ? 90 : 120}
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

<Panel className={oculto("como")} title="Calidad del envío rival" analisis={pie({ metrica: "xg", dimension: "calidad de envío", categoria: (r) => (r.calidadEnvio ? "Calidad " + r.calidadEnvio : "") })}>
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Escala 1-4 valorada por el cuerpo técnico: volumen de envíos del
    rival y porcentaje que termina en remate.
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
        stroke="#B45454"
        strokeWidth={2.5}
        dot={{ r: 4 }}
      />
    </ComposedChart>
  </Chart></div>
</Panel>

<Panel className={oculto("donde")} title="Superioridad en corto" analisis={pie({ dimension: "superioridad", categoria: (r) => (esSuperioridad(r.zonaCaida) ? r.zonaCaida : "") })}>
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Ventajas numéricas que el rival crea antes del envío al área. Estos
    valores no son zonas de caída, por eso se analizan aparte.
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
        fill="#5E7FB8"
        radius={[8, 8, 0, 0]}
      >
        {superioridadData.map((d) => (
          <Cell key={d.name} fill="#5E7FB8" {...pinta("zonaCaida", d.name)} />
        ))}
        <LabelList dataKey="total" position="top" />
      </Bar>

      <Bar
        dataKey="goles"
        name="Goles encajados"
        fill="#B45454"
        radius={[8, 8, 0, 0]}
      >
        {superioridadData.map((d) => (
          <Cell key={d.name} fill="#B45454" {...pinta("zonaCaida", d.name)} />
        ))}
      </Bar>
    </BarChart>
  </Chart></div>
</Panel>

<Panel className={oculto("como")} title="Estructura de la jugada" analisis={pie({ dimension: "atacantes en el área", categoria: (r) => (r.nAtacantes ? r.nAtacantes + " atacantes" : "") })}>
  <Explicativo>

  <p className="-mt-3 mb-4 text-xs text-zinc-500">
    Número de atacantes rivales implicados frente al xG medio concedido y
    a la ocupación media que desplegamos en el área.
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
        name="xG medio concedido"
        stroke="#D08A7E"
        strokeWidth={2.5}
        dot={{ r: 4 }}
      />

      {/* La ocupación va al eje izquierdo: comparte magnitud con el
          volumen de acciones y no aplasta la línea de xG. */}
      <Line
        yAxisId="left"
        type="monotone"
        dataKey="ocupacionMedia"
        name="Ocupación propia (media)"
        stroke={COLORS.gold}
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
        h-[340px]
        sm:h-[360px]
        md:h-[320px]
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
 * `hint` explica qué mide el número: en defensa la diferencia entre «% Remate»
 * y «Gol u ocasión» no es evidente, y sin la definición cada uno la interpreta
 * a su manera. La altura ya no es fija porque la nota ocupa una o dos líneas.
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
  /** 17/12/2026 (estilo visual común, 2.ª vuelta): la serie partido a partido (`Micro`) y el cambio frente a la mediana del grupo (Opta; invertido: menos es mejor). */
  serie?: { serie: PuntoMini[]; media: number | null };
  delta?: React.ReactNode;
  title: string;
  value: React.ReactNode;
  hint?: string;
  /** 27/11/2026 (jueces, ronda 10): un suceso raro (goles) con menos de 5 casos es tendencia aunque la base sea larga, como en ABP ofensivo. */
  pocosCasos?: boolean;
  /** De cuántas acciones sale la cifra: con menos de 10 va en gris, con «tendencia». */
  muestra?: { n: number; de: number; unidad: string; soloBase?: boolean };
  /** Las tarjetas que son un resultado concreto («Gol Rival») filtran por él. */
  onClick?: () => void;
  activo?: boolean;
  /** La media de las jornadas anteriores, para leer la cifra (10/11/2026). */
  referencia?: string;
}) {
  /*
  | 17/12/2026 (estilo visual común, jueces): la tarjeta, con la forma de `Heroe`
  | del kit: etiqueta en versalitas mono, la cifra grande en Geist Mono, la base
  | en mono con la Pastilla gris «tendencia» cuando es corta, el sentido en Pastilla, y la
  | explicación y la referencia de la temporada o de Opta, al ⓘ.
  */
  /* Un solo umbral y una sola palabra en toda la pantalla (10/11/2026): «tendencia» por debajo de MUESTRA_FIRME. */
  const corta = Boolean(muestra && (muestra.de < MUESTRA_FIRME || (pocosCasos && muestra.n < 5)));
  /* 17/12/2026 (estilo visual común, 2.ª vuelta, jueces): «menos es mejor» salía seis veces; ahora una sola, junto a «¿Cómo acaban?». En la tarjeta lo dice el `Delta` invertido y el ⓘ. */
  const explicacion = hint ? hint.replace(/\s·\s((?:más|menos) es mejor)$/, ". $1") : "";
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
        {/* 17/12/2026 (2.ª vuelta, jueces): a dos líneas, no cortada («GOLES ENCAJA…» a 390 px). */}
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

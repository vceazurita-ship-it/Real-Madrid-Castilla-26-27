"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ResponsiveConVistas } from "@/components/data/visual/ResponsiveConVistas";
import { BarraFiltros, ESTILO_ELEGIDO, PastillaPretemporada } from "@/components/filtros/BarraFiltros";
import type { CSSProperties, ReactNode, SetStateAction } from "react";
import Papa from "papaparse";
import { traeRespaldoOpta } from "@/lib/opta-respaldo/cliente";
import { filasSinEtiquetar } from "@/lib/opta-respaldo/etiquetado";
import { casaPorMinuto, videoDeFilaOpta } from "@/lib/opta-respaldo/casar";
import { esDeOpta, type FilaHojaOpta } from "@/lib/opta-respaldo/tipos";
import { SelloOpta } from "@/components/opta-respaldo/SelloOpta";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Database, FileDown, Film, LayoutDashboard, Map as MapaIcono, Workflow, ListOrdered } from "lucide-react";
import { NotaBasesBanda, OptaBandaDia, useDeltaGrupoAbp } from "@/components/abp/OptaDia";
import { ConmutadorVista, useVistaAnalisis } from "@/components/ui/VistaVisual";
import { FrenteAlRival } from "@/components/analisis/FrenteAlRival";
import { BarraReparto, COLOR_DESENLACE, VisualAbp, type CategoriaVisual, type FilaVisualAbp } from "@/components/abp/VisualAbp";
import { ConclusionPlegada } from "@/components/abp/ConclusionPlegada";
import { Segmentos } from "@/components/ui/kit";
import { enlaceTareaAbp } from "@/lib/abp/enlace-tarea";
import { RelacionadoAbp } from "@/components/abp/RelacionadoAbp";
import { capturaNodo, fotograma } from "@/lib/export/captura";
import { descargaEnMarcha, descargas, encargaDescarga } from "@/lib/trabajos/descargas";
import { EstadoError } from "@/components/ui/estados";
import { THEME_COLOR, chipInk } from "@/lib/theme";
import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { traeCsv } from "@/lib/hojaCsv";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { BANDA_VACIO, DOC_BANDA, accionDeFila, type BandaCortes } from "@/lib/banda/cortes";
import { VerAccion } from "@/components/video/VerAccion";
import { ReproductorSeguido } from "@/components/video/ReproductorSeguido";
import { CodingAbpRival } from "@/components/abp/coding/CodingAbpRival";
import {
  Conclusiones,
  Explicativo,
  useTextosExplicativos,
} from "@/components/ui/textos-analisis";
import { LeyendaSaques } from "./LeyendaSaques";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AbpHeader, FilterDrawer, Select, TeamPicker } from "@/components/abp/ui";
import { useEscudos } from "@/hooks/useEscudos";
import { rivalesPorJornadaDe } from "@/lib/abp/rivales-por-jornada";
import { jornadasAnteriores, ultimaJornada } from "@/lib/abp/ultimo-partido";
import {
  ComparativaPartido,
  formatoPorcentaje,
  rangoDe,
  mediaPorPartido,
  type MetricaComparada,
  porcentajeAgregado,
  porcentajeDe,
} from "@/components/abp/ComparativaPartido";
import {
  AnalisisSeccion,
  type LectorAnalisis,
} from "@/components/abp/AnalisisSeccion";
import { comparaCronologico, type ClaveMetrica, type Etiquetas } from "@/lib/abp/analisis";
import { lecturaRapida } from "@/lib/abp/lectura-rapida";
import { LecturaRapida } from "@/components/abp/LecturaRapida";
import { ThrowInField } from "@/components/throw-ins/ThrowInField";
import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import ThrowInZoneMap from "@/components/throw-ins/ThrowInZoneMap";
import ThrowInFlow from "@/components/throw-ins/ThrowInFlow";
import {
  BANDA_LABEL,
  direccionDe,
  esFavorable,
  esProduccion,
  esProgresion,
  esTransicion,
  type Mode,
  parseBanda,
  parseResultado,
  parseZona,
  read,
  type RecordRow,
  resultColor,
  resultInk,
  resumenDe,
} from "@/components/throw-ins/throwInModel";
import {
  COMPETICION_LABEL,
  ESTADOS,
  ESTADO_COLOR,
  ESTADO_LABEL,
  type JornadaAbp,
  TRAMOS,
  TRAMO_LABEL,
  comparaJornadas,
  parseJornada,
  parseMarcador,
  parseMinuto,
} from "@/lib/abp/partido";

type ThrowInsDashboardProps = {
  csvUrl: string;
  title: string;
  mode: Mode;
};

const COLORS = ["#C8A96B", "#3B82F6", "#8B5CF6", "#10B981", "#F97316", "#EC4899"];

/**
 * Columnas que no se leen tal cual de la hoja. Filtro y gráfico comparten el
 * mismo accesor: si el gráfico agrupa "Área" y el filtro busca "Area", elegir
 * esa opción devolvía cero filas.
 */
/*
| Las tres claves que empiezan por «__» no son columnas de la hoja: se deducen
| de las que sí lo son.
|
|   __competicion  del prefijo de JORNADA ("PRETEMPORADA 03" · "LIGA 01")
|   __marcador     de "Resultado RMC" y "Resultado RIVAL", los goles de cada
|                  uno en ese momento del partido
|   __tramo        del minuto, en cuartos de hora
|
| Se enchufan como accesores porque el filtro, el gráfico y el recuento ya
| pasan todos por `valorDe`: así las tres lecturas nuevas se filtran y se
| grafican igual que cualquier columna, sin tocar nada más.
*/
const ACCESSORS: Record<string, (row: RecordRow) => string> = {
  Perfil: (row) => {
    const banda = parseBanda(row);
    return banda ? BANDA_LABEL[banda] : "Sin dato";
  },
  Zona_Caida: (row) => direccionDe(row).label,

  /*
  | La zona de saque, leída del número.
  |
  | La hoja ya escribe «Zona 1»…«Zona 3», pero el campo y el mapa de zonas la
  | leen con `parseZona`: al pulsar una celda se filtra por «Zona N» y, si un
  | día la hoja escribe «zona 2» o «Z2», el filtro tiene que seguir cuadrando
  | con lo que se pintó.
  */
  Zona_Saque: (row) => {
    const zona = parseZona(row);

    return zona ? `Zona ${zona}` : read(row, "Zona_Saque") || "Sin dato";
  },
  Resultado_Final: (row) => parseResultado(read(row, "Resultado_Final")).label,

  /* La jornada, escrita como se lee: "Jornada 1" y "Pretemporada 3". */
  JORNADA: (row) => parseJornada(read(row, "JORNADA")).etiqueta,

  __competicion: (row) =>
    COMPETICION_LABEL[parseJornada(read(row, "JORNADA")).competicion],

  __marcador: (row) => {
    const estado = parseMarcador(row).estado;

    return estado ? ESTADO_LABEL[estado] : "Sin dato";
  },

  __tramo: (row) => {
    const tramo = parseMinuto(row).tramo;

    return tramo ? TRAMO_LABEL[tramo] : "Sin dato";
  },

  /*
  | La parte, leída del número y no del texto.
  |
  | La columna «Tiempo» mezcla «1T», «2T», «T1» y «T2» en la misma hoja, así
  | que el desplegable ofrecía cuatro opciones para dos partes y elegir una
  | dejaba fuera la mitad de los saques.
  */
  __parte: (row) => {
    const parte = parseMinuto(row).parte;

    return parte ? `${parte}ª parte` : "Sin dato";
  },
};

/* El orden en el que se leen los valores de los ejes que no van por volumen. */
const ORDEN_FIJO: Record<string, string[]> = {
  __tramo: TRAMOS.map((tramo) => tramo.label),
  __marcador: ESTADOS.map((estado) => estado.label),
  __parte: ["1ª parte", "2ª parte"],
};

function valorDe(row: RecordRow, key: string) {
  const accessor = ACCESSORS[key];
  return accessor ? accessor(row) : read(row, key) || "Sin dato";
}

/**
 * Filtros por vista. La hoja defensiva no tiene Intencion, Sacador, Rutina,
 * Velocidad_Saque ni Repetir, y llama Defensa / Debilidad_Defensiva a lo que
 * en la ofensiva son Defensa_Rival / Debilidad_Rival.
 */
function filtersFor(mode: Mode): { key: string; label: string }[] {
  const common = [
    /* La competición manda sobre todo lo demás: un saque de banda de un
       amistoso de julio y uno de la jornada 1 no son la misma muestra. */
    /* El mismo orden que ABP ofensivo y defensivo (11/10/2026): el contexto
       primero, el rival como chips por jornada, y después lo propio del saque. */
    { key: "__competicion", label: "Competición" },
    { key: "JORNADA", label: "Jornada" },
    { key: "__marcador", label: "Marcador" },
    { key: "__tramo", label: "Tramo de 15'" },
    { key: "__parte", label: "Parte" },
    { key: "Rival", label: "Rival" },
    { key: "Perfil", label: "Banda" },
    { key: "Zona_Saque", label: "Zona de saque" },
    { key: "Tipo_Envio", label: "Tipo de envío" },
    { key: "Zona_Caida", label: "Dirección del envío" },
    { key: "Calidad_Envio", label: "Calidad de envío" },
    { key: "N_Bloqueadores", label: "Nº bloqueadores" },
    { key: "Receptor", label: "Receptor" },
  ];

  const propios =
    mode === "offensive"
      ? [
          { key: "Intencion", label: "Intención" },
          { key: "Rutina", label: "Rutina" },
          { key: "Sacador", label: "Sacador" },
          { key: "Velocidad_Saque", label: "Velocidad de saque" },
          { key: "Repetir", label: "Repetible" },
          { key: "Defensa_Rival", label: "Defensa del rival" },
          { key: "Debilidad_Rival", label: "Debilidad del rival" },
        ]
      : [
          { key: "Defensa", label: "Nuestra defensa" },
          { key: "Debilidad_Defensiva", label: "Debilidad defensiva" },
        ];

  return [...common, ...propios, { key: "Resultado_Final", label: "Resultado" }];
}

function chartsFor(mode: Mode): { key: string; title: string }[] {
  const common = [
    { key: "__tramo", title: "Momento del partido" },
    { key: "__marcador", title: "Según el marcador" },
    { key: "Zona_Saque", title: mode === "offensive" ? "Zona de saque" : "Zona de saque del rival" },
    { key: "Perfil", title: "Banda" },
    { key: "Tipo_Envio", title: "Tipo de envío" },
    { key: "Zona_Caida", title: "Dirección del envío" },
    { key: "Calidad_Envio", title: "Calidad de envío" },
    { key: "Receptor", title: "Receptores" },
  ];

  const propios =
    mode === "offensive"
      ? [
          { key: "Intencion", title: "Intención" },
          { key: "Sacador", title: "Sacadores" },
          { key: "Rutina", title: "Rutina" },
          { key: "Velocidad_Saque", title: "Velocidad de saque" },
          { key: "Repetir", title: "¿Rutina repetible?" },
          { key: "Defensa_Rival", title: "Defensa del rival" },
          { key: "Debilidad_Rival", title: "Debilidad del rival" },
        ]
      : [
          { key: "Defensa", title: "Nuestra defensa" },
          { key: "Debilidad_Defensiva", title: "Debilidad defensiva" },
        ];

  return [...common, ...propios, { key: "Resultado_Final", title: "Resultado final" }];
}

/**
 * Columnas que ya tienen su lectura en un panel propio más arriba.
 *
 * Su gráfico se sigue pintando —la barra se mira de un vistazo— pero sin pie:
 * repartir otra vez por lo mismo daba la misma frase dos veces en la página.
 */
const REPARTIDAS_ARRIBA = new Set([
  "Zona_Saque",
  "Zona_Caida",
  "Tipo_Envio",
  "Resultado_Final",
]);

/**
 * Reparte las filas por el valor de una columna.
 *
 * Casi todo se ordena por volumen, que es como se lee un ranking. El tramo del
 * partido y el marcador **no**: ahí el orden es el suyo —de la primera parte a
 * la última, y de ganando a perdiendo—, porque una gráfica de minutos
 * desordenada no se puede leer.
 */
function groupBy(rows: RecordRow[], key: string) {
  const cuenta = rows.reduce<Record<string, number>>((acc, row) => {
    const value = valorDe(row, key);
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});

  const orden = ORDEN_FIJO[key];

  if (orden) {
    return orden
      .filter((name) => cuenta[name])
      .map((name) => ({ name, total: cuenta[name] }));
  }

  return Object.entries(cuenta)
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total);
}

/*
| LAS CONCLUSIONES DE ARRIBA.
|
| Tres a cinco frases cortas con lo que dicen las filas filtradas —las mismas
| que pintan los gráficos—. Qué se ve, no cómo se ha medido: el método vive en
| los textos explicativos, que van apagados salvo que se enciendan en Ajustes.
|
| Un valor sólo compite si trae al menos MIN_MUESTRA saques: con dos, un 100 %
| es ruido.
*/
const MIN_MUESTRA = 3;


/* La consigna, sólo con muestra (30/10/2026, expertos): con 4-16 saques
   «repetirla» o «buscarlo más» es una orden sobre una anécdota. Por debajo
   de 20 se deja el dato con su base y sin imperativo. */
/* 10/11/2026 (jueces): un solo umbral en toda la pantalla, el de las tarjetas
   de arriba (MUESTRA_FIRME, 15): la nota decía 15 y las conclusiones, 20. */
/*
| 16/11/2026 (jueces, ronda 18): un partido da 10-20 saques y «64,7 % · peor»
| con 17 se leía como veredicto. En la banda, por debajo de 25 saques todo es
| tendencia: en las etiquetas de la tabla, en las barras y en las conclusiones.
*/
const MUESTRA_BANDA = 25;
const consigna = (n: number, texto: string) => (n >= MUESTRA_BANDA ? texto : "");

/* «Primera linea» de la hoja → «Primera línea» (10/11/2026). */
const conTildes = (valor: string) => valor.replace(/\b([Ll])inea(s?)\b/g, "$1ínea$2");

type Grupo = { key: string; valor: string; n: number; favorables: number; produccion: number };

const pctTexto = (parte: number, total: number) =>
  `${Math.round(total ? (parte / total) * 100 : 0)} %`;

const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/*
| 16/11/2026 (jueces): la zona se dice SIEMPRE desde nuestra portería. La hoja
| numera desde la portería del que saca —en la defensiva la «zona 1» del
| rival es su tercio, el más lejano a nuestra área—, así que el sitio va
| delante en palabras y el número de la hoja entre paréntesis.
*/
const LUGAR_ZONA: Record<Mode, Record<string, string>> = {
  offensive: { "1": "nuestro tercio", "2": "el medio", "3": "el tercio del rival" },
  defensive: { "1": "el tercio del rival", "2": "el medio", "3": "nuestro tercio" },
};

/* Cómo se nombra un valor dentro de una frase. */
function nombreDe(key: string, crudo: string, mode?: Mode) {
  const valor = conTildes(crudo);

  switch (key) {
    case "Tipo_Envio":
      return `envío ${valor.toLowerCase()}`;
    case "Zona_Saque": {
      const numero = /(\d)/.exec(valor)?.[1];
      const lugar = mode && numero ? LUGAR_ZONA[mode][numero] : undefined;

      /* 16/11/2026 (jueces, ronda 18): sin el número de la hoja, que en ofensivo y
         defensivo va al revés; el número queda en «Qué significan las zonas». */
      if (lugar) return lugar;

      return /^zona/i.test(valor) ? valor.replace(/^zona/i, "zona") : `zona ${valor}`;
    }
    case "Perfil":
    case "Zona_Caida":
      return valor.toLowerCase();
    case "Receptor":
      return /^medios?$/i.test(valor)
        ? "saque a mediocentros"
        : /^defensas?$/i.test(valor)
          ? "saque a defensas"
          : /^delanteros?$/i.test(valor)
            ? "saque a delanteros"
            : /primera l[ií]nea/i.test(valor)
              ? "el que recibe de cara junto a la línea"
              : /segunda l[ií]nea/i.test(valor)
                ? "el que recibe por detrás del primero"
                : `cuando recibe el ${valor.toLowerCase()}`;
    case "Intencion":
      return `intención «${valor}»`;
    default:
      return valor;
  }
}

/* «retroceso carril exterior» → «retroceso carril exterior (hacia atrás, pegado a la banda)». */
function conGlosaCaida(valor: string) {
  const sentido = /retroce/i.test(valor) ? "hacia atrás" : /progres/i.test(valor) ? "hacia delante" : "";
  const carril = /exterior/i.test(valor) ? "pegado a la banda" : /interior/i.test(valor) ? "por dentro" : "";
  const glosa = [sentido, carril].filter(Boolean).join(", ");

  return glosa ? `${valor} (${glosa})` : valor;
}

function gruposDe(rows: RecordRow[], key: string, mode: Mode): Grupo[] {
  const mapa = new Map<string, Grupo>();

  rows.forEach((row) => {
    const valor = valorDe(row, key);

    if (!valor || valor === "Sin dato") return;

    const resultado = parseResultado(read(row, "Resultado_Final"));
    const grupo = mapa.get(valor) ?? { key, valor, n: 0, favorables: 0, produccion: 0 };

    grupo.n += 1;
    if (esFavorable(resultado)) grupo.favorables += 1;
    if (esProduccion(resultado, mode)) grupo.produccion += 1;

    mapa.set(valor, grupo);
  });

  return [...mapa.values()].filter((grupo) => grupo.n >= MIN_MUESTRA);
}

/* El mejor (o peor) grupo por una tasa; con empate, el de más muestra. */
function extremo(grupos: Grupo[], tasa: (g: Grupo) => number, mayor: boolean) {
  return [...grupos].sort(
    (a, b) => (mayor ? tasa(b) - tasa(a) : tasa(a) - tasa(b)) || b.n - a.n,
  )[0];
}

const retencionDe = (g: Grupo) => g.favorables / g.n;
const produccionTasa = (g: Grupo) => g.produccion / g.n;

/* 27/11/2026 (jueces, ronda 11): `zona`, el número de la hoja de la zona que cita la conclusión, para marcarla en el mapa. */
type ConclusionesBanda = { titular?: string; items: string[]; zona?: number | null };

/*
| 20/11/2026 (jueces, ronda 4): el objetivo de «Qué entrenamos» salía igual
| que el dato de hoy («hoy 39 % · objetivo 39,5 %»), porque con la temporada
| entera «las jornadas anteriores» son casi las mismas filas. Ahora la meta es
| el nivel de nuestros buenos partidos en ese mismo sitio: la tasa que se
| alcanza en uno de cada tres partidos (percentil 67; en defensa, el 33). Si
| no se separa al menos 3 puntos de hoy en el buen sentido, no vale de meta.
*/
/* 27/11/2026 (jueces, ronda 11): `minimo`, los saques que tiene que tener un partido para contar; con menos de 4 la meta es tendencia. */
type MetaBanda = { pct: number; logrados: number; partidos: number; minimo: number };

function partidosDe(filas: RecordRow[]) {
  const mapa = new Map<string, { jornada: JornadaAbp; filas: RecordRow[] }>();

  filas.forEach((row) => {
    const bruto = read(row, "JORNADA");
    if (!bruto) return;
    const uno = mapa.get(bruto) ?? { jornada: parseJornada(bruto), filas: [] };
    uno.filas.push(row);
    mapa.set(bruto, uno);
  });

  return [...mapa.values()].sort((a, b) => comparaCronologico(a.jornada, b.jornada));
}

function metaDePartidos(
  filas: RecordRow[],
  exito: (row: RecordRow) => boolean,
  mejorAlto: boolean,
  hoyPct: number,
  minimo = 4,
): MetaBanda | null {
  const tasas = partidosDe(filas)
    .filter((p) => p.filas.length >= minimo)
    .map((p) => (p.filas.filter(exito).length / p.filas.length) * 100)
    .sort((a, b) => a - b);

  if (tasas.length < 4) return null;

  const q = mejorAlto ? 2 / 3 : 1 / 3;
  const posicion = (tasas.length - 1) * q;
  const bajo = Math.floor(posicion);
  const pct = Math.round(tasas[bajo] + (tasas[Math.min(bajo + 1, tasas.length - 1)] - tasas[bajo]) * (posicion - bajo));
  const vale = mejorAlto ? pct >= hoyPct + 3 : pct <= hoyPct - 3;

  if (!vale) return null;

  return {
    pct,
    logrados: tasas.filter((t) => (mejorAlto ? t >= pct : t <= pct)).length,
    partidos: tasas.length,
    minimo,
  };
}

/** 27/11/2026 (jueces, ronda 11): la meta con partidos de 4 saques o más; si no hay bastantes, con 2 y dicha como tendencia. */
function metaFirmeOTendencia(filas: RecordRow[], exito: (row: RecordRow) => boolean, mejorAlto: boolean, hoyPct: number): MetaBanda | null {
  return metaDePartidos(filas, exito, mejorAlto, hoyPct, 4) ?? metaDePartidos(filas, exito, mejorAlto, hoyPct, 2);
}

/* 27/11/2026 (jueces, ronda 10): el objetivo dice de dónde sale en la misma frase: el nivel de nuestro mejor tercio de partidos. */
const textoMeta = (meta: MetaBanda, que = "") =>
  `${meta.pct} %${que ? ` ${que}` : ""}, el nivel de nuestros mejores partidos (uno de cada tres; lo ${meta.logrados === 1 ? "logramos en 1" : `logramos en ${meta.logrados}`} de ${meta.partidos} partidos con ${meta.minimo} saques o más${meta.minimo < 4 ? "; tendencia, pocos saques por partido" : meta.partidos < 8 ? "; tendencia, pocos partidos" : ""})`;
/* 11/12/2026 (jueces, semana3): con menos de 8 partidos que cuenten, el objetivo también es tendencia («2 de 6 partidos»). */

/**
 * Las conclusiones de la pantalla de banda.
 *
 * 16/11/2026 (jueces): abren con un titular con verbo y dato («17 saques:
 * conservamos 11 (65 %) y 9 llegan a último tercio, 3 en ocasión»); las
 * líneas con dato firme van antes que las de tendencia, y cada tendencia lo
 * dice en la propia línea (fuera el aviso suelto del final, que repetía la
 * tabla); y cierran con «Qué entrenamos» (ataque) u «Orden para el próximo
 * partido» (defensa), con la métrica, la tarea y el objetivo sacado de la
 * media de las jornadas anteriores.
 */
function conclusionesDe(
  rows: RecordRow[],
  mode: Mode,
  anteriores: RecordRow[] | null = null,
  nAnteriores = 0,
  /** 17/11/2026 (ronda 19): de qué a qué fue lo recuperado por partido antes (sólo con una jornada elegida). */
  rangoRecuperado: [number, number] | null = null,
  /** 20/11/2026 (jueces, ronda 5): «hoy» era la temporada; con una jornada elegida, «en esta jornada». */
  conJornada = false,
): ConclusionesBanda {
  if (!rows.length) return { items: [] };

  const cuando = conJornada ? "en esta jornada" : "en la temporada";

  const ofensivo = mode === "offensive";
  /* Con menos de MUESTRA_FIRME saques en el grupo, la línea lo dice al final. */
  const indicio = (n: number) => (n < MUESTRA_BANDA ? ` Tendencia: ${n} ${n === 1 ? "saque" : "saques"}.` : "");
  /*
  | 14/12/2026 (jueces, segunda vuelta, análisis): con pocos saques no hay
  | superlativo («la más productiva», «el más fiable») ni orden: la lectura
  | abre con «Tendencia (4 de 7) ·» y da el dato, sin más.
  */
  const pocaMuestra = (k: number, n: number) => `Tendencia (${k} de ${n}) · `;
  /* 16/11/2026: el sitio de la zona va en palabras y desde nuestra portería («nuestro tercio (zona 1)»). */
  const nombre = (key: string, valor: string) => nombreDe(key, valor, mode);
  const resumen = resumenDe(rows, mode);
  const total = rows.length;
  const favorables = Math.round((resumen.favorablePct / 100) * total);
  const dueno = ofensivo ? "rmcf" : "rival";
  const goles = rows.filter((row) => {
    const resultado = parseResultado(read(row, "Resultado_Final"));

    return resultado.rank === 5 && resultado.owner === dueno;
  }).length;
  const ocasiones = rows.filter((row) => {
    const resultado = parseResultado(read(row, "Resultado_Final"));

    return resultado.rank >= 4 && resultado.owner === dueno;
  }).length;
  const fuenteMedia = nAnteriores === 1 ? "la jornada anterior" : `media de las ${nAnteriores} jornadas anteriores`;
  const mediaRetencion =
    anteriores && anteriores.length
      ? (anteriores.filter((row) => esFavorable(parseResultado(read(row, "Resultado_Final")))).length / anteriores.length) * 100
      : null;
  const pctUno = (x: number) => `${(Math.round(x * 10) / 10).toLocaleString("es-ES")} %`;

  const frases: string[] = [];

  /*
  | El recuento: volumen, cómo acaban y en qué. 20/11/2026 (jueces, ronda 4):
  | ya no es el titular —tres cifras sin orden—; va de primera lectura y el
  | titular lleva una sola cifra, la que sostiene la tarea. En la defensiva la
  | ocasión no se cita aparte: la barra la cuenta junto al último tercio.
  */
  const recuento = ofensivo
    ? `${total} ${total === 1 ? "saque" : "saques"}: conservamos ${favorables} (${pctTexto(favorables, total)}) y ${resumen.produccion} ${
        resumen.produccion === 1 ? "llega" : "llegan"
      } a último tercio${ocasiones ? `, ${ocasiones} de ${total} en ocasión${goles ? ` (${goles} ${goles === 1 ? "gol" : "goles"})` : ""}` : ""}.`
    : `${total} ${total === 1 ? "saque" : "saques"} del rival: recuperamos ${favorables} de ${total} (${pctTexto(favorables, total)}${
        rangoRecuperado ? `; antes, de ${pctUno(rangoRecuperado[0])} a ${pctUno(rangoRecuperado[1])} por partido` : ""
      }) y le ${resumen.produccion === 1 ? "llega" : "llegan"} ${resumen.produccion} a último tercio, ocasión o gol${
        goles ? ` (${goles} ${goles === 1 ? "gol" : "goles"} en contra)` : ""
      }.`;
  let titular = ofensivo
    ? `Conservamos ${favorables} de ${total} saques (${pctTexto(favorables, total)})`
    : `Le llegan ${resumen.produccion} de ${total} saques a último tercio, ocasión o gol (${pctTexto(resumen.produccion, total)})`;
  /* Las cuentas que usan el titular y los objetivos. */
  const filaFavorable = (row: RecordRow) => esFavorable(parseResultado(read(row, "Resultado_Final")));
  const filaProduce = (row: RecordRow) => esProduccion(parseResultado(read(row, "Resultado_Final")), mode);
  /* La serie de partidos para la meta: la propia selección si tiene varios; si es un partido, los anteriores. */
  const serieMeta = partidosDe(rows).length >= 4 ? rows : (anteriores ?? []);
  /*
  | 27/12/2026 (jueces, fútbol): la conclusión se quedaba en el dato («nuestro
  | tercio: 26 de 69»). Ahora dice también el lado que peor va dentro de esa zona
  | y la orden, con el criterio de la tarea de esa zona (lib/abp/criterios.ts,
  | banda-z1/z2/z3) dicho corto.
  */
  const ordenZona = (lugar: string) =>
    ofensivo
      ? /nuestro tercio/.test(lugar)
        ? "apoyo libre en corto"
        : /medio/.test(lugar)
          ? "apoyo de cara y seguir hacia delante"
          : "gente al segundo balón"
      : /tercio del rival/.test(lugar)
        ? "presionar sin dejar apoyo a la espalda"
        : "cerrar el apoyo corto";
  const peorLadoEn = (g: Grupo): Grupo | null => {
    if (g.key !== "Zona_Saque") return null;
    const lados = gruposDe(rows.filter((row) => valorDe(row, "Zona_Saque") === g.valor), "Perfil", mode);
    if (lados.length < 2) return null;
    const lado = extremo(lados, retencionDe, false);
    return retencionDe(lado) < retencionDe(g) ? lado : null;
  };
  const ladoTexto = (lado: Grupo) => `por ${ofensivo ? "la" : "nuestra"} ${lado.valor.replace(/^banda\s+/i, "").toLowerCase()}`;

  /* 2. Dónde y cómo funciona mejor (para nosotros). */
  const zonas = [
    ...gruposDe(rows, "Zona_Saque", mode),
    ...gruposDe(rows, "Perfil", mode),
  ];
  const envios = gruposDe(rows, "Tipo_Envio", mode);
  /* 27/11/2026 (jueces, ronda 11): la zona donde menos recuperamos (la del titular defensivo): de ella salen el objetivo y la marca del mapa. */
  let zonaDebilDef: Grupo | null = null;
  /* La tendencia de los 3 últimos partidos, como segunda línea de la conclusión defensiva cuando no es el titular. */
  let lineaTendencia = "";

  if (ofensivo) {
    const productivas = zonas.filter((g) => g.produccion > 0);

    if (productivas.length) {
      const mejor = extremo(productivas, produccionTasa, true);

      frases.push(
        mejor.n < MUESTRA_BANDA
          ? `${pocaMuestra(mejor.produccion, mejor.n)}${nombre(mejor.key, mejor.valor)}: ${mejor.produccion} de ${mejor.n} a último tercio.`
          : `${mayuscula(nombre(mejor.key, mejor.valor))}, la más productiva: ${mejor.produccion} de ${mejor.n} a último tercio${consigna(mejor.n, "; repetirla")}.`,
      );
    }

    if (envios.length >= 2) {
      const mejor = extremo(envios, retencionDe, true);

      frases.push(
        mejor.n < MUESTRA_BANDA
          ? `${pocaMuestra(mejor.favorables, mejor.n)}${nombre(mejor.key, mejor.valor)}: conservamos ${mejor.favorables} de ${mejor.n} (${pctTexto(mejor.favorables, mejor.n)}).`
          : `${mayuscula(nombre(mejor.key, mejor.valor))}, el más fiable: conservamos ${mejor.favorables} de ${mejor.n} (${pctTexto(mejor.favorables, mejor.n)})${consigna(mejor.n, "; usarlo para conservar")}.`,
      );
    }
  } else {
    /*
    | 27/11/2026 (jueces, ronda 10): el titular repetía el total (46 de 231).
    | Ahora señala el sitio: la zona de saque donde menos recuperamos (con 5
    | saques o más), frente a lo que recuperamos en todos, y la orden.
    */
    const zonasSaque = gruposDe(rows, "Zona_Saque", mode).filter((g) => g.n >= 5);
    if (zonasSaque.length >= 2) {
      const peorRobo = extremo(zonasSaque, retencionDe, false);
      if (retencionDe(peorRobo) < favorables / total) {
        zonaDebilDef = peorRobo;
        /* 27/11/2026 (jueces, ronda 11): la base de la zona, dicha («una zona de 49 saques»). */
        /* 17/12/2026 (estilo visual común, 2.ª vuelta, análisis): una frase con la cifra; la orden («salto al receptor…») va en «Qué entrenamos», debajo. */
        const lado = peorRobo.n >= MUESTRA_BANDA ? peorLadoEn(peorRobo) : null;
        titular = `${mayuscula(nombre(peorRobo.key, peorRobo.valor))}: recuperamos ${peorRobo.favorables} de ${peorRobo.n} (${pctTexto(peorRobo.favorables, peorRobo.n)}), frente al ${pctTexto(favorables, total)} general${
          peorRobo.n < MUESTRA_BANDA ? " · tendencia" : lado ? `; ${ladoTexto(lado)}, ${lado.favorables} de ${lado.n} → ${ordenZona(nombre(peorRobo.key, peorRobo.valor))}` : ""
        }`;
      }
    }

    /* La zona de más peligro concedido se calcula antes: si es la misma que la
       de más robos, las dos cosas van en una sola frase y no se contradicen. */
    const zonasPeligro = gruposDe(rows, "Zona_Saque", mode).filter((g) => g.produccion > 0 && g.n >= 3);
    const peorZona = zonasPeligro.length ? extremo(zonasPeligro, produccionTasa, true) : null;
    let zonaDicha = false;
    /* 29/10/2026: el grupo de más robos se guarda para no contradecirlo luego
       con «su vía más peligrosa» si es el mismo (banda derecha en las dos). */
    let masRobos: Grupo | null = null;

    if (zonas.length >= 2) {
      const mejor = extremo(zonas, retencionDe, true);

      if (mejor.favorables > 0) {
        masRobos = mejor;
        if (peorZona && peorZona.key === mejor.key && peorZona.valor === mejor.valor) {
          zonaDicha = true;
          frases.push(
            `${mayuscula(nombre(mejor.key, mejor.valor))}: robamos ${mejor.favorables} de sus ${mejor.n} saques (${pctTexto(mejor.favorables, mejor.n)}), pero ${
              peorZona.produccion === 1 ? "el que se nos escapa llega" : `${peorZona.produccion} se nos escapan y llegan`
            } a último tercio.${consigna(mejor.n, " Presión con vigilancia a la espalda del que salta.")}${indicio(mejor.n)}`,
          );
        } else {
          frases.push(
            `Más robos en ${nombre(mejor.key, mejor.valor)}: recuperamos ${mejor.favorables} de ${mejor.n} (${pctTexto(mejor.favorables, mejor.n)})${consigna(mejor.n, "; mantener la presión ahí")}.${indicio(mejor.n)}`,
          );
        }
      }
    }

    /* Con menos de cinco saques una «vía peligrosa» es una anécdota: no se
       nombra. 16/11/2026 (jueces): con una sola llegada tampoco («1 de 7» no
       es una vía peligrosa). */
    const peligrosas = [...zonas, ...envios].filter((g) => g.produccion >= 2 && g.n >= 5);

    /* 29/10/2026: con muestra corta se dice «tendencia», sin imperativo, y se
       dice cómo cerrarla. Si la vía peligrosa es la misma donde más robamos,
       va en una sola frase; si todo el peligro sale de la misma zona que la
       vía, tampoco se repite en otra frase. */
    const COMO_CERRAR = "Saltar al receptor con el más cercano y vigilancia a la espalda del lateral.";
    const mismo = (a: Grupo | null, b: Grupo | null) => !!a && !!b && a.key === b.key && a.valor === b.valor;
    let viaDicha: Grupo | null = null;

    if (peligrosas.length) {
      const peor = extremo(peligrosas, produccionTasa, true);
      viaDicha = peor;

      if (mismo(peor, masRobos) && !zonaDicha && masRobos) {
        /* La frase de «más robos» ya está: se cambia por la que junta las dos. */
        const i = frases.findIndex((f) => f.startsWith("Más robos en "));

        if (i >= 0) frases.splice(i, 1);
        frases.push(
          `${mayuscula(nombre(peor.key, peor.valor))}: es donde más robamos (${masRobos.favorables} de ${masRobos.n}) y por donde más llegan (${peor.produccion} de ${peor.n}).${consigna(peor.n, ` ${COMO_CERRAR}`)}${indicio(peor.n)}`,
        );
      } else if (!mismo(peor, masRobos)) {
        frases.push(
          /* 16/11/2026 (jueces): por debajo de MUESTRA_FIRME no se llama «vía peligrosa»: se da el dato. */
          peor.n < MUESTRA_BANDA
            ? `Por ${nombre(peor.key, peor.valor)} le llegan ${peor.produccion} de ${peor.n} a último tercio.${indicio(peor.n)}`
            : `Su vía más peligrosa es ${nombre(peor.key, peor.valor)} (${peor.produccion} de ${peor.n} a último tercio).${consigna(peor.n, ` ${COMO_CERRAR}`)}`,
        );
      }
    }

    /* La consigna: dónde nos hacen más daño, no sólo dónde más robamos. */
    if (peorZona && !zonaDicha && !mismo(peorZona, viaDicha)) {
      frases.push(
        `Más peligro concedido en saques desde ${nombre(peorZona.key, peorZona.valor)} (${peorZona.produccion} de ${peorZona.n} a último tercio).${indicio(peorZona.n)}`,
      );
    }

    if (resumen.transicion > 0) {
      frases.push(
        `Tras robar: ${resumen.transicion} ${resumen.transicion === 1 ? "transición" : "transiciones"} a último tercio o más.`,
      );
    }
  }

  /* 3. Receptor o intención más eficaz (en defensa, su receptor más cómodo). */
  const receptores = gruposDe(rows, "Receptor", mode);
  const intenciones = ofensivo
    ? gruposDe(rows, "Intencion", mode)
    : [];
  const personas = [...receptores, ...intenciones];

  if (personas.length >= 2) {
    if (ofensivo) {
      const mejor = extremo(personas, (g) => produccionTasa(g) * 2 + retencionDe(g), true);

      frases.push(
        mejor.n < MUESTRA_BANDA
          ? `${pocaMuestra(mejor.favorables, mejor.n)}${nombre(mejor.key, mejor.valor)}: conservamos ${mejor.favorables} de ${mejor.n}, ${mejor.produccion} a último tercio.`
          : `Más eficaz: ${nombre(mejor.key, mejor.valor)} (conservamos ${mejor.favorables} de ${mejor.n}, ${mejor.produccion} a último tercio)${consigna(mejor.n, "; buscarlo más")}.`,
      );
    } else {
      const comodo = extremo(receptores.length >= 2 ? receptores : personas, retencionDe, false);

      frases.push(
        comodo.n < MUESTRA_BANDA
          ? `${pocaMuestra(comodo.favorables, comodo.n)}su ${nombre(comodo.key, comodo.valor)}: recuperamos ${comodo.favorables} de ${comodo.n}.`
          : `Su ${nombre(comodo.key, comodo.valor)}, el más cómodo: recuperamos ${comodo.favorables} de ${comodo.n}${consigna(comodo.n, "; hay que apretarle ahí")}.`,
      );
    }
  }

  /* 4. Punto débil (sólo en ataque: en defensa ya lo dice la vía peligrosa). */
  let debil: Grupo | null = null;

  if (ofensivo) {
    const candidatos = [
      ...envios,
      ...gruposDe(rows, "Zona_Caida", mode),
      ...zonas,
    ];
    const global = favorables / total;

    if (candidatos.length >= 2) {
      const peor = extremo(candidatos, retencionDe, false);

      if (retencionDe(peor) < global) {
        debil = peor;
        /* 20/11/2026 (jueces, ronda 4): el punto débil es el titular, con su comparación. */
        const lado = peor.n >= MUESTRA_BANDA ? peorLadoEn(peor) : null;
        titular = lado
          ? `${mayuscula(nombre(peor.key, peor.valor))}: conservamos ${peor.favorables} de ${peor.n} (${pctTexto(peor.favorables, peor.n)}), frente al ${pctTexto(favorables, total)}; ${ladoTexto(lado)}, ${lado.favorables} de ${lado.n} → ${ordenZona(nombre(peor.key, peor.valor))}`
          : `Donde menos conservamos es ${nombre(peor.key, peor.valor)}: ${peor.favorables} de ${peor.n} (${pctTexto(peor.favorables, peor.n)}), frente al ${pctTexto(favorables, total)} de todos los saques${
              peor.n < MUESTRA_BANDA ? " · tendencia" : ""
            }`;
      }
    }
  }

  /* 16/11/2026 (jueces): lo firme antes que la tendencia (orden estable). */
  frases.sort((a, b) => Number(/ Tendencia: \d|^Tendencia \(/.test(a)) - Number(/ Tendencia: \d|^Tendencia \(/.test(b)));

  /*
  | 16/11/2026 (jueces): «Qué entrenamos» al final, con la tarea, qué se
  | cuenta y el objetivo sacado de la media de las jornadas anteriores.
  */
  if (ofensivo && debil) {
    const tarea =
      debil.key === "Zona_Saque" && /1/.test(debil.valor)
        ? "salida de banda en campo propio con apoyo cercano y pase de seguridad"
        : debil.key === "Tipo_Envio"
          ? `${nombre(debil.key, debil.valor)}: perfil del receptor y protección del balón`
          : `saques hacia ${nombre(debil.key, debil.valor)}: apoyo cercano y segunda jugada`;

    /*
    | 17/11/2026 (jueces, ronda 20): el objetivo, con la MISMA población que el
    | dato: la media de lo conservado en ese mismo sitio en las jornadas
    | anteriores, y no la de todo el campo.
    */
    /*
    | 20/11/2026 (jueces, ronda 4): con la temporada entera esa media era el
    | propio dato de hoy. Orden: la media de antes si sube al menos 3 puntos;
    | si no, el nivel de los buenos partidos ahí; si no, la mitad del camino
    | hasta lo que conservamos en todos los saques.
    */
    const hoyDebil = (debil.favorables / debil.n) * 100;
    const mismoAntes = anteriores ? gruposDe(anteriores, debil.key, mode).find((g) => g.valor === debil!.valor) : undefined;
    const pctAntes = mismoAntes && mismoAntes.n ? (mismoAntes.favorables / mismoAntes.n) * 100 : null;
    const enDebil = (row: RecordRow) => valorDe(row, debil!.key) === debil!.valor;
    const meta = metaFirmeOTendencia(serieMeta.filter(enDebil), filaFavorable, true, hoyDebil);
    const camino = Math.round((hoyDebil + (favorables / total) * 100) / 2);
    const objetivoMismo =
      pctAntes !== null && pctAntes >= hoyDebil + 3
        ? `${pctUno(pctAntes)} conservados en ${nombre(debil.key, debil.valor)} (${fuenteMedia}, ${mismoAntes!.favorables} de ${mismoAntes!.n})`
        : meta
          ? textoMeta(meta, "conservados ahí")
          : camino >= hoyDebil + 3
            ? `${camino} % conservados ahí, la mitad del camino hasta el ${pctTexto(favorables, total)} de todos los saques`
            : "";

    /* 27/11/2026 (jueces, ronda 11): en tres líneas, como en defensa: la tarea, qué se cuenta y el objetivo con su base. */
    frases.push(
      `Qué entrenamos${debil.n < MUESTRA_BANDA ? " (tendencia que vigilar)" : ""}: ${tarea}.\nSe cuenta: el balón conservado en ${nombre(debil.key, debil.valor)}; ${cuando}, ${debil.favorables} de ${debil.n} (${pctTexto(debil.favorables, debil.n)}).${objetivoMismo ? `\nObjetivo: ${objetivoMismo}.` : ""}`,
    );
  }

  /*
  | 10/11/2026 (jueces): las conclusiones defensivas cierran con la orden de
  | partido atada a su métrica, y a la tarea del microciclo.
  */
  if (!ofensivo) {
    const zonasRobo = gruposDe(rows, "Zona_Saque", mode).filter((g) => g.favorables > 0);
    const robo = zonasRobo.length ? extremo(zonasRobo, retencionDe, true) : null;
    const receptoresRival = gruposDe(rows, "Receptor", mode).filter((g) => g.produccion > 0);
    const vigila = receptoresRival.length ? extremo(receptoresRival, produccionTasa, true) : null;

    if (robo) {
      const quien = nombreDe(vigila?.key ?? "", vigila?.valor ?? "").replace(/^saque a /, "");
      /* 17/11/2026 (ronda 19): «vigilancia a el que recibe» → «al que recibe». */
      const vigilado = quien.startsWith("el que ")
        ? `al ${quien.slice(3)}`
        : quien.startsWith("cuando recibe el ")
          ? `al ${quien.slice("cuando recibe el ".length)}`
          : `a los ${quien}`;
      const vigilancia = vigila ? `, con vigilancia ${vigilado}` : "";

      /*
      | 16/11/2026 (jueces): «si se confirma» era vago. La orden es para el
      | partido de esta semana (no para el ya jugado), cita su métrica y su
      | objetivo: recuperar al menos la media de las jornadas anteriores.
      */
      frases.splice(3);
      /* 20/11/2026 (ronda 4): la meta no puede ser el dato de hoy; ver metaDePartidos. */
      const hoyRecuperado = (favorables / total) * 100;
      const metaRobo = metaDePartidos(serieMeta, filaFavorable, true, hoyRecuperado);
      const objetivoRobo =
        mediaRetencion !== null && mediaRetencion >= hoyRecuperado + 3
          ? ` · objetivo: al menos ${pctUno(mediaRetencion)} (${fuenteMedia}; ${cuando} ${pctUno(hoyRecuperado)})`
          : metaRobo
            ? ` · objetivo: al menos ${textoMeta(metaRobo)}; ${cuando} ${pctUno(hoyRecuperado)}`
            : "";
      frases.push(
        `Orden para el próximo partido${robo.n < MUESTRA_BANDA ? " (tendencia que vigilar)" : ""}: presión al saque del rival en ${nombre(robo.key, robo.valor)}, donde robamos ${robo.favorables} de ${robo.n}${vigilancia}; se cuentan los saques del rival que recuperamos${objetivoRobo}.`,
      );
    }

    /*
    | 20/11/2026 (jueces, ronda 4): «¿Va a peor?» era la alerta de la semana y
    | estaba a media página. Si los 3 últimos partidos le dejan llegar arriba al
    | menos 10 puntos más que antes, es el titular.
    */
    const serie = partidosDe(rows);
    if (serie.length >= 4) {
      const ultimos = serie.slice(-3).flatMap((p) => p.filas);
      const antes = serie.slice(0, -3).flatMap((p) => p.filas);
      const pu = ultimos.length ? (ultimos.filter(filaProduce).length / ultimos.length) * 100 : 0;
      const pa = antes.length ? (antes.filter(filaProduce).length / antes.length) * 100 : 0;

      if (ultimos.length && antes.length && pu - pa >= 10) {
        titular = `Va a peor: en los 3 últimos partidos le llegan a último tercio, ocasión o gol ${ultimos.filter(filaProduce).length} de ${ultimos.length} saques (${Math.round(pu)} %); antes, ${Math.round(pa)} %${
          ultimos.length < MUESTRA_BANDA ? " · tendencia" : ""
        }`;
      } else if (ultimos.length && antes.length && Math.abs(pu - pa) >= 5) {
        /* 27/11/2026 (jueces, ronda 11): la tendencia de la semana no se queda enterrada en «¿Va a mejor?»: segunda línea de la conclusión. */
        lineaTendencia = `Tendencia ${pu > pa ? "a peor" : "a mejor"} en los 3 últimos partidos: le llegan a último tercio, ocasión o gol ${ultimos.filter(filaProduce).length} de ${ultimos.length} (${Math.round(pu)} %), frente al ${Math.round(pa)} % de antes${pu > pa ? "; vigilarlo esta semana" : ""}.`;
      }
    }

    /*
    | 17/11/2026 (jueces, ronda 20): la conclusión defensiva no tenía «Qué
    | entrenamos». Con lo que le llega al rival a último tercio: la tarea, qué
    | se cuenta y el objetivo, la media de las jornadas anteriores.
    */
    const mediaLlegan = anteriores && anteriores.length ? (resumenDe(anteriores, mode).produccion / anteriores.length) * 100 : null;
    /*
    | 27/11/2026 (jueces, ronda 11, fútbol): la carencia del titular es lo que
    | recuperamos en una zona; el objetivo medía otra cosa (lo que le llega en
    | global). Ahora mide lo mismo que la carencia —recuperados en esa zona, en
    | %— con el nivel de nuestro mejor tercio de partidos en esa cifra. Y en
    | tres líneas: la tarea, qué se cuenta y el objetivo con su base.
    */
    const debilDef = zonaDebilDef as Grupo | null;
    if (debilDef) {
      const lugar = nombre(debilDef.key, debilDef.valor);
      const hoyZona = (debilDef.favorables / debilDef.n) * 100;
      const enZona = (row: RecordRow) => valorDe(row, debilDef.key) === debilDef.valor;
      const metaZona = metaFirmeOTendencia(serieMeta.filter(enZona), filaFavorable, true, hoyZona);
      const camino = Math.round((hoyZona + (favorables / total) * 100) / 2);
      const objetivo = metaZona
        ? `al menos ${textoMeta(metaZona, `recuperados en ${lugar}`)}`
        : camino >= hoyZona + 3
          ? `al menos ${camino} % recuperados en ${lugar}, la mitad del camino hasta el ${pctTexto(favorables, total)} de todos sus saques`
          : "";
      frases.push(
        `Qué entrenamos${debilDef.n < MUESTRA_BANDA ? " (tendencia que vigilar)" : ""}: salto al receptor del saque rival con el más cercano y vigilancia a la espalda del lateral, en ${lugar}.\nSe cuenta: los saques del rival en ${lugar} que recuperamos; ${cuando}, ${debilDef.favorables} de ${debilDef.n} (${pctTexto(debilDef.favorables, debilDef.n)}).${objetivo ? `\nObjetivo: ${objetivo}.` : ""}`,
      );
    } else if (resumen.produccion > 0) {
      const hoyLlegan = (resumen.produccion / total) * 100;
      const metaLlegan = metaDePartidos(serieMeta, filaProduce, false, hoyLlegan);
      const objetivoLlegan =
        mediaLlegan !== null && mediaLlegan <= hoyLlegan - 3
          ? `como mucho ${pctUno(mediaLlegan)} (${fuenteMedia})`
          : metaLlegan
            ? `como mucho ${textoMeta(metaLlegan)}`
            : "";
      frases.push(
        `Qué entrenamos${total < MUESTRA_BANDA ? " (tendencia que vigilar)" : ""}: salto al receptor del saque rival con el más cercano y vigilancia a la espalda del lateral.\nSe cuenta: los saques del rival que llegan a último tercio o más; ${cuando}, ${resumen.produccion} de ${total} (${pctTexto(resumen.produccion, total)}).${objetivoLlegan ? `\nObjetivo: ${objetivoLlegan}.` : ""}`,
      );
    }
  }

  /* «Qué entrenamos» nunca se queda fuera del recorte; el recuento abre las lecturas. */
  const ordenQue = frases.find((f) => f.startsWith("Qué entrenamos"));
  /* 27/11/2026 (jueces, ronda 11): la tendencia de la semana, la primera de las lecturas (a la vista). */
  /* 28/11/2026 (jueces, estilo): en la defensiva el recuento («231 saques del rival: recuperamos 81…») repetía la barra «¿Cómo acaban?», que va justo encima: fuera. */
  const restoFrases = [...(lineaTendencia ? [lineaTendencia] : []), ...(ofensivo ? [recuento] : []), ...frases.filter((f) => f !== ordenQue)];
  const zonaConclusion = ofensivo
    ? debil && debil.key === "Zona_Saque"
      ? Number(/(\d)/.exec(debil.valor)?.[1] ?? 0) || null
      : null
    : zonaDebilDef
      ? Number(/(\d)/.exec((zonaDebilDef as Grupo).valor)?.[1] ?? 0) || null
      : null;
  return { titular, zona: zonaConclusion, items: ordenQue ? [...restoFrases.slice(0, 5), ordenQue] : restoFrases.slice(0, 6) };
}

/*
| LAS CIFRAS DE «ESTE PARTIDO FRENTE A LOS ANTERIORES».
|
| Cuántos saques, cuántos se conservan, cuántos progresan y en qué acaban:
| lo mismo que miden los KPI, pero de un partido contra la media de los de
| antes. Se leen con la regla de toda la página —sin sufijo es del RMCF,
| «Rival» es del rival— y por eso el sentido de «mejor» cambia con la hoja:
| en la ofensiva conservar es nuestro y es bueno; en la defensiva conservar
| es del rival y es malo. El número de saques no se juzga: sacar más o menos
| no es ni bueno ni malo.
*/
const cuentaDe = (criterio: (row: RecordRow) => boolean) => (filas: RecordRow[]) =>
  filas.filter(criterio).length;

function metricasComparadas(actual: RecordRow[], anteriores: RecordRow[][], mode: Mode): MetricaComparada[] {
  const ofensivo = mode === "offensive";
  const dueno = ofensivo ? "rmcf" : "rival";
  const resultadoDe = (row: RecordRow) => parseResultado(read(row, "Resultado_Final"));

  /* Quien se queda el balón: nosotros en la hoja ofensiva, el rival en la defensiva. */
  const conserva = (row: RecordRow) => {
    const resultado = resultadoDe(row);

    return esFavorable(resultado);
  };
  const produce = (row: RecordRow) => esProduccion(resultadoDe(row), mode);
  const ocasion = (row: RecordRow) => {
    const resultado = resultadoDe(row);

    return resultado.owner === dueno && resultado.rank >= 4;
  };
  const gol = (row: RecordRow) => {
    const resultado = resultadoDe(row);

    return resultado.owner === dueno && resultado.rank === 5;
  };
  const total = (filas: RecordRow[]) => filas.length;

  /* Hacia dónde es mejor, escrito en la propia fila. */
  const sentidoTexto = (mejorAlto: boolean | null) =>
    mejorAlto === true ? "más es mejor" : mejorAlto === false ? "menos es mejor" : "";

  const juntaPie = (...partes: (string | undefined)[]) => partes.filter(Boolean).join(" · ");

  const cuenta = (
    clave: string,
    nombre: string,
    criterio: (row: RecordRow) => boolean,
    mejorAlto: boolean | null,
    pie?: string,
    conBase = true,
  ): MetricaComparada => ({
    clave,
    nombre,
    actual: cuentaDe(criterio)(actual),
    media: mediaPorPartido(anteriores, cuentaDe(criterio)),
    rango: rangoDe(anteriores, cuentaDe(criterio)),
    mejorAlto,
    /* Con la base a la vista, como en las tarjetas: «3 de 13 saques». */
    ...(conBase
      ? { n: cuentaDe(criterio)(actual), de: actual.length, unidad: "saques" }
      : {}),
    pie: juntaPie(pie, sentidoTexto(mejorAlto)),
  });

  /* Un porcentaje de los anteriores se saca sumando los dos lados de todos
     los partidos: la media de porcentajes engaña con muestras desiguales. */
  const porcentaje = (
    clave: string,
    nombre: string,
    criterio: (row: RecordRow) => boolean,
    mejorAlto: boolean,
    pie?: string,
  ): MetricaComparada => ({
    clave,
    nombre,
    actual: porcentajeDe(actual, cuentaDe(criterio), total),
    media: porcentajeAgregado(anteriores, cuentaDe(criterio), total),
    rango: rangoDe(anteriores, (filas) => porcentajeDe(filas, cuentaDe(criterio), total)),
    formato: formatoPorcentaje,
    mejorAlto,
    /* La base de cada porcentaje a la vista, en la propia fila: «8 de 17». */
    n: cuentaDe(criterio)(actual),
    de: actual.length,
    unidad: "saques",
    pie: juntaPie(pie, sentidoTexto(mejorAlto)),
  });

  return [
    cuenta("saques", ofensivo ? "Saques" : "Saques del rival", () => true, null, undefined, false),
    /* Una sola medida del balón: el que acaba en nuestras manos. En defensa
       es la recuperación de la tarjeta de arriba, no «lo que conserva el rival»,
       que contaba otra cosa y no sumaba 100 con ella. */
    porcentaje(
      "conserva",
      /* Nombres en llano (30/10/2026, expertos): «% retención» no se entendía en la sala. */
      ofensivo ? "Saques que conservamos" : "Saques del rival que recuperamos",
      conserva,
      true,
      ofensivo ? "el balón sigue siendo nuestro" : "recuperamos el saque del rival",
    ),
    porcentaje(
      "progresion",
      ofensivo ? "Saques hacia delante o al área" : "Saques del rival hacia delante o al área",
      esProgresion,
      ofensivo,
      /* 29/10/2026: con menos de 25 saques el porcentaje baila mucho; se dice
         en la propia fila. */
      juntaPie(actual.length < 25 ? "muestra corta" : undefined),
    ),
    /* 29/10/2026: la producción y el peligro concedido van en porcentaje, como
       la retención y la progresión: «52 % · 12 de 23» frente a la media en %,
       la misma unidad que la píldora de la lectura (antes 12 frente a 4,6). */
    porcentaje(
      "produccion",
      ofensivo ? "Saques que llegan a último tercio" : "Saques del rival que llegan a último tercio",
      produce,
      ofensivo,
      "último tercio, ocasión o gol",
    ),
    /* 07/11/2026: se dice que están dentro de la fila de arriba, para que
       «2 de 16» y «7 de 16» no parezcan dos cuentas de lo mismo. */
    {
      ...cuenta(
        "ocasiones",
        ofensivo ? "Ocasiones" : "Ocasiones del rival",
        ocasion,
        ofensivo,
        "de los que llegan a último tercio, los que acaban en ocasión o gol",
      ),
      /* 09/11/2026 (jueces): la base es la de su propia definición, las
         llegadas a último tercio, no todos los saques: «2 de 7», no «2 de 16». */
      ...(cuentaDe(produce)(actual) > 0
        ? { n: cuentaDe(ocasion)(actual), de: cuentaDe(produce)(actual), unidad: "llegadas a último tercio" }
        : {}),
    },
    cuenta("goles", ofensivo ? "Goles" : "Goles en contra", gol, ofensivo),
    /* En defensa, lo que sí es nuestro: robar el saque y llegar arriba. */
    /* 07/11/2026 (jueces): con menos de 5 robos, «0 de 2» frente a una media
       de 1,2 compara un recuento con otra base: la fila no sale. */
    ...(ofensivo || cuentaDe(conserva)(actual) < 5
      ? []
      : [
          /* 29/10/2026: la base son los saques que robamos, no todos los del
             rival: «0 de 8 robos» se lee junto a la conclusión (8
             recuperaciones, ninguna llega arriba); «0 de 21» no casaba. */
          {
            ...cuenta(
              "transiciones",
              "Transiciones tras robo",
              (row) => esTransicion(resultadoDe(row)),
              true,
              "de los saques que robamos, los que llegan a último tercio",
              false,
            ),
            ...(cuentaDe(conserva)(actual) > 0
              ? { n: cuentaDe((row) => esTransicion(resultadoDe(row)))(actual), de: cuentaDe(conserva)(actual), unidad: "robos" }
              : {}),
          },
        ]),
  ];
}

function SelectFilter({
  value,
  onChange,
  options,
  label,
  allLabel = "Todos",
}: {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  label: string;
  /** Cómo se llama «sin filtro» en este desplegable. */
  allLabel?: string;
}) {
  /* El mismo desplegable que ABP ofensivo y defensivo (11/10/2026): un solo
     formato de filtros en las cuatro pantallas de balón parado. Un valor
     elegido pulsando un gráfico puede no estar en la lista —«Sin dato» no se
     ofrece—: si no se añade, el desplegable enseñaba «Todos» con el filtro puesto. */
  return (
    <Select
      label={label}
      value={value}
      onChange={onChange}
      options={[
        { value: "ALL", label: allLabel },
        ...(value !== "ALL" && !options.includes(value) ? [value] : []),
        ...options,
      ]}
    />
  );
}

/** «9,6 %» por debajo de 10 y «35 %» desde ahí: la misma cifra que la frase de la lectura. */
function pctVisto(n: number): string {
  return `${(n > 0 && n < 10 ? n.toFixed(1) : Math.round(n).toString()).replace(".", ",")} %`;
}

function MetricCard({
  label,
  value,
  hint,
  accent = false,
  visible,
  tendencia = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: boolean;
  /** Una línea que se ve siempre (la escala de una nota), a diferencia de `hint`. */
  visible?: string;
  /** Muestra corta: la cifra en gris y en tamaño de texto. */
  tendencia?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 md:p-5">
      <p className="text-[11px] uppercase tracking-[0.16em] text-slate-500">{label}</p>
      {tendencia ? (
        <p className="mt-2 text-lg font-semibold" style={{ color: "rgb(var(--rmcf-ink-rgb) / .6)" }}>{value}</p>
      ) : (
        <p className={`mt-2 text-2xl font-semibold ${accent ? "text-[#E7D2A0]" : "text-white"}`}>{value}</p>
      )}
      {visible ? <p className="mt-1 text-[11px] leading-snug text-slate-500">{visible}</p> : null}
      {/* La ayuda de cada KPI cuenta cómo se mide: va con los textos explicativos. */}
      {hint ? <Explicativo><p className="mt-1 text-[11px] leading-snug text-slate-500">{hint}</p></Explicativo> : null}
    </div>
  );
}

function DistributionChart({
  title,
  data,
  colorFor,
  analisis,
  seleccionado,
  onPulsar,
}: {
  title: string;
  data: { name: string; total: number }[];
  colorFor?: (name: string, index: number) => string;
  /** La lectura del gráfico: qué dice lo filtrado frente al global. */
  analisis?: ReactNode;
  /** El valor por el que se está filtrando esta columna, si lo hay. */
  seleccionado?: string;
  /** Pulsar una barra filtra por su valor; pulsarla otra vez lo quita. */
  onPulsar?: (name: string) => void;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 md:p-6">
      <h2 className="mb-5 text-lg font-semibold text-white">{title}</h2>
      {data.length ? (
        <div className="h-72" title={onPulsar ? "Pulsa para filtrar" : undefined}>
          <ResponsiveConVistas width="100%" height="100%">
            {/*
            | El clic va en el gráfico y no en la barra: con una barra de un
            | saque al lado de otra de cuarenta, la pequeña era un píxel. Así
            | vale toda la franja de la categoría.
            */}
            <BarChart
              data={data}
              margin={{ top: 10, right: 8, left: -18, bottom: 48 }}
              style={onPulsar ? { cursor: "pointer" } : undefined}
              onClick={(estado) => {
                /* Fuera de la zona de dibujo (un rótulo del eje, el margen)
                   recharts manda el índice a null, y Number(null) es 0:
                   sin esta guarda se filtraba por la primera barra. */
                if (estado?.activeIndex == null) return;

                const indice = Number(estado.activeIndex);
                const item = Number.isInteger(indice) ? data[indice] : undefined;

                if (item && onPulsar) onPulsar(item.name);
              }}
            >
              <CartesianGrid stroke="#1E293B" vertical={false} />
              <XAxis
                dataKey="name"
                angle={-28}
                textAnchor="end"
                interval={0}
                height={70}
                tick={{ fill: "#94A3B8", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis allowDecimals={false} tick={{ fill: "#94A3B8", fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                cursor={{ fill: "rgba(255,255,255,0.04)" }}
                contentStyle={{ background: "#0B1728", border: "1px solid rgba(255,255,255,.12)", borderRadius: 12 }}
              />
              <Bar dataKey="total" radius={[7, 7, 0, 0]} maxBarSize={72}>
                {data.map((item, index) => (
                  <Cell
                    key={item.name}
                    fill={colorFor ? colorFor(item.name, index) : COLORS[index % COLORS.length]}
                    /* Filtrando por esta columna se siguen pintando todas: la
                       elegida entera y con borde oro, las demás apagadas. */
                    fillOpacity={seleccionado && seleccionado !== item.name ? ESTILO_ELEGIDO.apagado : 1}
                    stroke={seleccionado === item.name ? "#C8A96B" : undefined}
                    strokeWidth={seleccionado === item.name ? 2 : 0}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveConVistas>
        </div>
      ) : (
        <p className="py-20 text-center text-sm text-slate-500">Aún no hay registros para esta visualización.</p>
      )}

      {analisis ? (
        <div className="-mx-5 -mb-5 mt-5 md:-mx-6 md:-mb-6">{analisis}</div>
      ) : null}
    </section>
  );
}

/*
| Una celda de la tabla que filtra por su valor.
|
| Lo que se ve no cambia —el minuto sigue siendo «37'» aunque filtre por su
| cuarto de hora—; lo que se filtra es lo que lee `valorDe`, que es lo mismo
| que lee el desplegable. «Sin dato» no filtra: no distingue «no ocurrió» de
| «no se anotó».
*/
function CeldaFiltro({
  valor,
  activo,
  onPulsar,
  className = "",
  style,
  children,
}: {
  valor: string;
  activo: boolean;
  onPulsar: () => void;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const filtrable = Boolean(valor) && valor !== "Sin dato";

  return (
    <td className={`px-4 py-3 ${className}`}>
      {filtrable ? (
        <button
          type="button"
          title="Pulsa para filtrar"
          onClick={onPulsar}
          style={style}
          className={`-mx-1.5 rounded-md px-1.5 py-0.5 text-left transition hover:bg-white/[0.06] ${
            activo ? "bg-[#C8A96B]/10 outline outline-1 outline-[#C8A96B]" : ""
          }`}
        >
          {children}
        </button>
      ) : (
        <span style={style}>{children}</span>
      )}
    </td>
  );
}

const MAX_TABLA = 100;

/* La opción del desplegable de competición que deja fuera sólo los amistosos. */
const SIN_PRETEMPORADA = "Sin pretemporada";

/**
 * El sitio de cada fila entre las de su jornada en la hoja: con él se
 * encuentra su saque en `banda:cortes` (el vídeo y el minuto de Hudl).
 */
const ORDEN_EN_JORNADA = new WeakMap<RecordRow, number>();

/* En la tabla, lo que no se sabe no se escribe («Sin dato» sigue siendo el valor del filtro). */
const sinHueco = (valor: string) => (valor === "Sin dato" ? "" : valor);

/** Por dónde va la descarga en segundo plano con este título (null si no hay ninguna en marcha). */
function useTrabajoEnMarcha(titulo: string) {
  return useSyncExternalStore(
    descargas.suscribe,
    () => descargas.foto().trabajos.find((t) => t.titulo === titulo && (t.estado === "esperando" || t.estado === "en-marcha"))?.texto ?? null,
    () => null,
  );
}

export function ThrowInsDashboard({ csvUrl, title, mode }: ThrowInsDashboardProps) {
  /* El corte de cada saque y su segundo en Hudl (`scripts/banda-cortes.mjs`). Sólo se lee. */
  const { value: cortesBanda } = useRemoteDoc<BandaCortes>({ key: DOC_BANDA, kind: "banda", fallback: BANDA_VACIO });

  /* Todo lo codificado de la hoja, pretemporada incluida. */
  const [todasLasFilas, setRows] = useState<RecordRow[]>([]);
  /* 17/11/2026: los saques de Opta de todos nuestros partidos (para las jornadas sin etiquetar y el vídeo de cada saque). */
  const [optaFilas, setOptaFilas] = useState<FilaHojaOpta[]>([]);

  /*
  | La pretemporada, fuera salvo que se pida.
  |
  | Los amistosos de julio son otra muestra —rivales de otra categoría,
  | rotaciones, rutinas a medio montar— y mezclados con la liga movían todos
  | los porcentajes. Por defecto la página es sólo de competición; se mete con
  | «Incluir pretemporada» o eligiendo «Pretemporada» en el desplegable de
  | competición.
  */
  const [incluirPretemporada, setIncluirPretemporada] = useState(false);

  /*
  | Saques anotados pero todavía sin codificar.
  |
  | La hoja se rellena en dos pasadas: primero se apuntan el minuto y el
  | marcador de cada saque —que es lo que se saca del vídeo y de BeSoccer en
  | una tarde— y después se codifica la acción. Esas filas a medias no pueden
  | entrar en los gráficos, porque «Sin dato» se comería todos los repartos,
  | pero **tampoco pueden desaparecer sin decirlo**: hasta ahora se filtraban
  | en silencio y la jornada 1 entera no existía para esta pantalla.
  */
  const [filasPendientes, setPendientes] = useState<RecordRow[]>([]);
  const [loading, setLoading] = useState(true);
  /* Dos fallos distintos (19/10/2026): el de la hoja deja la página sin
     datos y se puede reintentar, como en ABP; el del PNG es un aviso y no
     tapa nada. Antes compartían estado y uno pisaba al otro. */
  const [error, setError] = useState<unknown>(null);
  const [errorPng, setErrorPng] = useState("");
  const [intento, setIntento] = useState(0);
  /*
  | LA ÚLTIMA JORNADA, PUESTA POR DEFECTO (11/10/2026).
  |
  | Al abrir, la página enseña el último partido analizado y no todos: lo
  | que se quiere mirar el lunes es lo del domingo. No se escribe en el
  | filtro —llegaría tarde, con las filas, y pisaría lo que ya se hubiera
  | elegido—: `filters` se deduce de lo elegido y, mientras nadie toque la
  | jornada, lleva puesta la última. Tocarla es elegir otra o quitarla
  | («Todas», la pastilla o «Limpiar filtros»): desde ahí manda el usuario.
  */
  const [estadoFiltros, setEstadoFiltros] = useState<{
    elegidos: Record<string, string>;
    jornadaTocada: boolean;
  }>({ elegidos: {}, jornadaTocada: false });
  const filtrosElegidos = estadoFiltros.elegidos;
  const [exporting, setExporting] = useState(false);

  const contentRef = useRef<HTMLDivElement | null>(null);

  const isOffensive = mode === "offensive";
  /* Lo que explica el método sólo sale si el administrador lo enciende. */
  const explicativos = useTextosExplicativos();

  /*
  | Cuatro vistas (14/10/2026), como ABP y el análisis del partido: el resumen,
  | dónde se saca y adónde va, cómo acaba, y saque a saque. Al exportar el PNG
  | se pintan todas, que la imagen es el informe entero.
  */
  const [vista, setVista] = usePestanaUrl<"resumen" | "donde" | "como" | "lista" | "clips" | "opta">("vista", ["resumen", "donde", "como", "lista", "clips", "opta"], "resumen");
  /*
  | VISUAL / DETALLE (16/11/2026, petición del analista). «Visual» (lo que se
  | abre): las conclusiones y las láminas de components/abp/VisualAbp.tsx
  | (cómo acaban, jornada a jornada, el campo con cada saque y la categoría).
  | «Detalle» son las pestañas de siempre; el PNG sigue sacándolo todo.
  */
  const [vistaPantalla, setVistaPantalla] = useVistaAnalisis(mode === "offensive" ? "throw-ins" : "throw-ins-def");
  const enVisual = vistaPantalla === "visual";
  const FILTERS = useMemo(() => filtersFor(mode), [mode]);
  const CHARTS = useMemo(() => chartsFor(mode), [mode]);

  const PRETEMPORADA = COMPETICION_LABEL.amistoso;

  const hayPretemporada = useMemo(
    () => todasLasFilas.some((row) => valorDe(row, "__competicion") === PRETEMPORADA),
    [todasLasFilas, PRETEMPORADA],
  );

  /* 17/11/2026 (jueces, ronda 20): los saques de liga de la hoja, para cuadrarlos con los de Opta. */
  const saquesHoja = useMemo(() => {
    const liga = todasLasFilas.filter((row) => parseJornada(read(row, "JORNADA")).competicion === "liga");
    return liga.length ? { goles: 0, acciones: liga.length, jornadas: new Set(liga.map((row) => read(row, "JORNADA"))).size } : null;
  }, [todasLasFilas]);

  /* Elegir «Pretemporada» en el desplegable ya es pedirla: no hace falta
     además el interruptor. */
  /* De lo elegido a mano: la competición nunca se pone sola, y `filters`
     (que sí lleva la jornada por defecto) sale de las filas que esto decide. */
  const pretemporadaDentro =
    incluirPretemporada || filtrosElegidos.__competicion === PRETEMPORADA;

  const soloLiga = hayPretemporada && !pretemporadaDentro;

  /*
  | Las filas de las que parte TODO: gráficos, tabla, KPI, frases y el «de
  | N» de los recuentos. Quitar aquí la pretemporada es quitarla de la página
  | entera sin que ningún bloque tenga que acordarse.
  */
  /* Los saques a medias, con la misma regla: sin pretemporada si está fuera. */
  const pendientes = soloLiga
    ? filasPendientes.filter((row) => valorDe(row, "__competicion") !== PRETEMPORADA).length
    : filasPendientes.length;

  const rows = useMemo(
    () =>
      soloLiga
        ? todasLasFilas.filter((row) => valorDe(row, "__competicion") !== PRETEMPORADA)
        : todasLasFilas,
    [todasLasFilas, soloLiga, PRETEMPORADA],
  );

  /* Las jornadas con saques codificados, una vez cada una y en su orden. */
  const jornadasPresentes = useMemo<JornadaAbp[]>(() => {
    const porClave = new Map<string, JornadaAbp>();

    rows.forEach((row) => {
      const jornada = parseJornada(read(row, "JORNADA"));

      if (jornada.clave && !porClave.has(jornada.clave)) porClave.set(jornada.clave, jornada);
    });

    return [...porClave.values()].sort(comparaJornadas);
  }, [rows]);

  /* La etiqueta que lleva el filtro de jornada mientras nadie lo toque: la
     última de liga (o copa); un amistoso sólo si no hay otra cosa. */
  const jornadaPorDefecto = useMemo(() => {
    const clave = ultimaJornada(jornadasPresentes);

    return jornadasPresentes.find((una) => una.clave === clave)?.etiqueta;
  }, [jornadasPresentes]);

  const conJornadaPorDefecto = useCallback(
    (estado: { elegidos: Record<string, string>; jornadaTocada: boolean }) =>
      /* 17/11/2026 (jueces, ronda 19): se abre en la temporada entera (17 de
         205 saques era muy poca muestra) y la última jornada va marcada en
         oro; la jornada sola sigue a un toque. */
      estado.elegidos,
    [],
  );

  /* Lo que lee toda la página: lo elegido, más la jornada por defecto. */
  const filters = useMemo(() => conJornadaPorDefecto(estadoFiltros), [conJornadaPorDefecto, estadoFiltros]);

  /*
  | Cambiar los filtros, con la misma firma que tenía `setFilters`.
  |
  | El cambio se aplica sobre lo que se ve (con la jornada por defecto
  | dentro), y si después de aplicarlo la jornada es otra —o ya no está— es
  | que el usuario la ha tocado: desde ese momento no se vuelve a poner sola.
  */
  const setFilters = useCallback(
    (accion: SetStateAction<Record<string, string>>) =>
      setEstadoFiltros((prev) => {
        const antes = conJornadaPorDefecto(prev);
        const despues = typeof accion === "function" ? accion(antes) : accion;

        return {
          elegidos: despues,
          jornadaTocada: prev.jornadaTocada || despues.JORNADA !== antes.JORNADA,
        };
      }),
    [conJornadaPorDefecto],
  );

  useEffect(() => {
    let active = true;

    /*
    | Por `traeCsv` y no con un `fetch` a pelo.
    |
    | Es una hoja publicada de Google y se guarda mientras dure la pestaña:
    | pedirla directamente la volvía a descargar entera cada vez que se entraba
    | aquí, y se entra y se sale del menú todo el rato. Las dos páginas de
    | córner ya lo hacían así; ésta se había quedado atrás.
    */
    /* `intento` > 0 es un «Reintentar»: se salta la copia del aparato. */
    /* 17/11/2026: el respaldo de Opta; sin él, la página carga igual. */
    const opta = traeRespaldoOpta<FilaHojaOpta>(mode === "offensive" ? "banda-favor" : "banda-contra");

    /* 27/11/2026: Opta espera como mucho 8 s; sin él, la página carga con la hoja (antes, si no contestaba, el esqueleto se quedaba para siempre). */
    const optaConTope = Promise.race([opta, new Promise<Awaited<typeof opta>>((resolver) => setTimeout(() => resolver({ partidos: [], filas: [] } as Awaited<typeof opta>), 8000))]);

    Promise.all([traeCsv(csvUrl, { forzar: intento > 0 }), optaConTope])
      .then(([csv, respaldo]) => {
        const leida = Papa.parse<RecordRow>(csv, { header: true, skipEmptyLines: true });
        /* Detrás de la hoja, los saques de Opta de las jornadas que aún no tiene (lo etiquetado manda). */
        const parsed = { data: [...leida.data, ...filasSinEtiquetar(respaldo.filas, leida.data)] };

        /* Antes de quitar nada: el sitio de cada fila entre las de su jornada. */
        const vistos = new Map<string, number>();

        for (const row of parsed.data) {
          const jornada = read(row, "JORNADA");
          const n = vistos.get(jornada) ?? 0;

          ORDEN_EN_JORNADA.set(row, n);
          vistos.set(jornada, n + 1);
        }

        /* Codificado es lo que trae zona de saque; lo que sólo tiene minuto o
           marcador está anotado a medias y se cuenta aparte. */
        const conZona = parsed.data.filter((row) => read(row, "Zona_Saque"));

        const aMedias = parsed.data.filter(
          (row) =>
            !read(row, "Zona_Saque") &&
            (read(row, "Minuto") ||
              read(row, "Resultado RMC") ||
              read(row, "Resultado RIVAL")),
        );

        if (active) {
          setRows(conZona);
          setOptaFilas(respaldo.filas);
          setPendientes(aMedias);
          setError(null);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [csvUrl, intento, mode]);

  const reintenta = () => {
    setLoading(true);
    setError(null);
    setIntento((n) => n + 1);
  };

  /* Los rivales como chips con escudo, por la jornada en que se les jugó y
     con ella puesta: igual que en ABP ofensivo y defensivo (11/10/2026). */
  const escudoDe = useEscudos();

  const rivalesPorJornada = useMemo(
    () =>
      rivalesPorJornadaDe(
        rows.map((row) => ({
          rival: valorDe(row, "Rival") === "Sin dato" ? "" : valorDe(row, "Rival"),
          contexto: { jornada: parseJornada(read(row, "JORNADA")) },
        })),
      ),
    [rows],
  );

  const options = useMemo(() => {
    const map: Record<string, string[]> = {};

    FILTERS.forEach(({ key }) => {
      // Sólo ofrecemos valores presentes en la hoja; "Sin dato" se descarta
      // porque no distingue "no ocurrió" de "no se anotó".
      /* La competición se ofrece entera aunque la pretemporada esté fuera:
         elegirla en el desplegable es la otra forma de meterla. */
      const origen = key === "__competicion" ? todasLasFilas : rows;
      const values = [...new Set(origen.map((row) => valorDe(row, key)))].filter(
        (value) => value && value !== "Sin dato"
      );

      if (key === "JORNADA") {
        /* De liga a pretemporada y por número: "Jornada 10" después de la 9. */
        map[key] = [...new Set(rows.map((row) => read(row, "JORNADA")))]
          .filter(Boolean)
          .map(parseJornada)
          .sort(comparaJornadas)
          .map((una) => una.etiqueta);
      } else if (ORDEN_FIJO[key]) {
        map[key] = ORDEN_FIJO[key].filter((valor) => values.includes(valor));
      } else {
        map[key] = values.sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
      }
    });

    return map;
  }, [rows, todasLasFilas, FILTERS]);

  /*
  | Cada fila, leída una vez por cada filtro.
  |
  | Ahora se filtra muchas veces por pantalla —cada gráfico con todos los
  | filtros menos el suyo— y `valorDe` busca la columna por nombre en cada
  | llamada: con la tabla hecha, filtrar es comparar cadenas.
  */
  const valores = useMemo(
    () =>
      rows.map((row) => {
        const uno: Record<string, string> = {};

        FILTERS.forEach(({ key }) => {
          uno[key] = valorDe(row, key);
        });

        return uno;
      }),
    [rows, FILTERS],
  );

  /*
  | Las filas filtradas por todo MENOS por las columnas que se le digan.
  |
  | Es lo que recibe cada gráfico: si el de banda se filtrara también por la
  | banda elegida, se quedaría con una sola barra y no habría manera de ver
  | —ni de pulsar— las otras. Así se pintan todas, la elegida resaltada.
  */
  const filtradoSin = useCallback(
    (excluir: string[]) =>
      rows.filter((_, indice) =>
        FILTERS.every(({ key }) => {
          if (excluir.includes(key)) return true;

          const selected = filters[key] ?? "ALL";

          return selected === "ALL" || valores[indice][key] === selected;
        }),
      ),
    [rows, valores, filters, FILTERS],
  );

  const filtered = useMemo(() => filtradoSin([]), [filtradoSin]);

  const activos = FILTERS.filter(({ key }) => (filters[key] ?? "ALL") !== "ALL");

  /*
  | ESTE PARTIDO FRENTE A LOS ANTERIORES.
  |
  | La jornada elegida contra la media por partido de las anteriores de su
  | misma competición, con todos los demás filtros puestos —banda, marcador,
  | tipo de envío…— pero sin el de jornada, que es justo lo que se compara.
  | Con la jornada en «Todas» se compara igualmente la última analizada, y
  | el pie del panel lo dice.
  */
  const comparativa = useMemo(() => {
    const elegidaPorFiltro = filters.JORNADA
      ? jornadasPresentes.find((una) => una.etiqueta === filters.JORNADA)
      : undefined;
    const clave = elegidaPorFiltro?.clave ?? ultimaJornada(jornadasPresentes);
    const elegida = jornadasPresentes.find((una) => una.clave === clave);

    if (!elegida) return null;

    const porJornada = new Map<string, RecordRow[]>();

    filtradoSin(["JORNADA"]).forEach((row) => {
      const suya = parseJornada(read(row, "JORNADA")).clave;
      const lista = porJornada.get(suya);

      if (lista) lista.push(row);
      else porJornada.set(suya, [row]);
    });

    const anteriores = jornadasAnteriores(jornadasPresentes, clave);

    /* El rival sale de las filas sin filtrar de esa jornada: aunque un
       filtro la deje vacía, se sigue sabiendo contra quién fue. */
    const rival =
      rows
        .filter((row) => parseJornada(read(row, "JORNADA")).clave === clave)
        .map((row) => read(row, "Rival"))
        .find(Boolean) ?? "";

    return {
      elegida,
      porDefecto: !elegidaPorFiltro,
      rival,
      anteriores,
      /* Las filas de esas jornadas: la lectura de cabecera se compara con ellas (30/10/2026). */
      filasAnteriores: anteriores.flatMap((una) => porJornada.get(una.clave) ?? []),
      /* El porcentaje recuperado (o conservado) de cada partido anterior: el más bajo y el más alto. */
      rangoRecuperado: (() => {
        const tasas = anteriores
          .map((una) => porJornada.get(una.clave) ?? [])
          .filter((f) => f.length > 0)
          .map((f) => (f.filter((row) => esFavorable(parseResultado(read(row, "Resultado_Final")))).length / f.length) * 100);
        return tasas.length >= 2 ? ([Math.min(...tasas), Math.max(...tasas)] as [number, number]) : null;
      })(),
      metricas: metricasComparadas(
        porJornada.get(clave) ?? [],
        anteriores.map((una) => porJornada.get(una.clave) ?? []),
        mode,
      ),
    };
  }, [filters.JORNADA, jornadasPresentes, filtradoSin, rows, mode]);

  /* Cómo se lee el pie de la comparativa, según la hoja y según si la
     jornada la eligió el usuario o se tomó la última. */
  const notaComparativa = useMemo(() => {
    if (!comparativa) return undefined;

    const n = comparativa.anteriores.length;
    const competicion = COMPETICION_LABEL[comparativa.elegida.competicion].toLowerCase();
    const cuales = n === 1 ? `la jornada anterior de ${competicion}` : `las ${n} jornadas anteriores de ${competicion}`;
    const juicio = isOffensive
      ? "Verde: mejor para nosotros que de costumbre; naranja: peor."
      : "Verde: el rival saca menos partido que de costumbre; naranja: más.";
    const aviso = comparativa.porDefecto
      ? filters.JORNADA
        ? `«${filters.JORNADA}» no tiene saques codificados: se compara la última jornada analizada. `
        : `Jornada en «Todas»: se compara la última analizada, ${comparativa.elegida.etiqueta}. `
      : "";

    return `${aviso}Media por partido de ${cuales}, con los mismos filtros que el resto de la página salvo el de jornada. ${juicio}`;
  }, [comparativa, filters.JORNADA, isOffensive]);

  /*
  | Pulsar un elemento filtra; pulsarlo otra vez quita el filtro.
  |
  | Va por pares porque una celda del campo es dos columnas a la vez —banda y
  | zona—: si ya están las dos puestas con esos valores, se quitan las dos; si
  | no, se ponen. El desplegable de Filtros lee el mismo estado, así que queda
  | al día solo.
  */
  const alternar = useCallback(
    (pares: [string, string][]) => {
      const validos = pares.filter(([key]) => FILTERS.some((uno) => uno.key === key));

      if (!validos.length) return;

      setFilters((prev) => {
        const yaEstan = validos.every(([key, valor]) => (prev[key] ?? "ALL") === valor);
        const next = { ...prev };

        validos.forEach(([key, valor]) => {
          if (yaEstan) delete next[key];
          else next[key] = valor;
        });

        return next;
      });
    },
    [FILTERS, setFilters],
  );

  const quitar = useCallback(
    (keys: string[]) => {
      setFilters((prev) => {
        const next = { ...prev };

        keys.forEach((key) => delete next[key]);

        return next;
      });
    },
    [setFilters],
  );

  /* Las columnas que pinta cada bloque: a cada uno le llegan sin esos filtros. */
  /*
  | El campo y el mapa de zonas pintan, además de la banda y la zona, la
  | dirección del envío (flechas y desglose) y el resultado (desglose de la
  | celda): les llegan también sin esos filtros. Si no, al pulsar una flecha
  | desaparecían las demás y la elegida salía al 100 %.
  */
  const filasCampo = useMemo(
    () => filtradoSin(["Perfil", "Zona_Saque", "Zona_Caida", "Resultado_Final"]),
    [filtradoSin],
  );
  const filasFlujo = useMemo(
    () =>
      filtradoSin(["Perfil", "Zona_Saque", "Tipo_Envio", "Zona_Caida", "Intencion", "Resultado_Final"]),
    [filtradoSin],
  );

  const totals = useMemo(() => resumenDe(filtered, mode), [filtered, mode]);
  /* La calidad media de todos los saques, para saber si la del filtro es alta o baja. */
  const calidadGlobal = useMemo(() => resumenDe(rows, mode).calidad, [rows, mode]);

  /* Las frases de arriba, con las mismas filas filtradas que los gráficos. */
  /* 16/11/2026: el objetivo de «Qué entrenamos» sale de las jornadas anteriores de la tabla del partido. */
  const conclusiones = useMemo(
    () =>
      conclusionesDe(
        filtered,
        mode,
        comparativa?.filasAnteriores ?? null,
        comparativa?.anteriores.length ?? 0,
        filters.JORNADA && comparativa ? comparativa.rangoRecuperado : null,
        Boolean(filters.JORNADA),
      ),
    [filtered, mode, comparativa, filters.JORNADA],
  );
  /*
  | 27/12/2026 (jueces, fútbol): el peor dato de la pantalla (Opta: sus saques
  | llegan a uno de los suyos el 87 %, 19.º de 20) estaba abajo del todo. En la
  | defensiva, si estamos en la mitad mala del grupo, va también en la conclusión.
  */
  const deltaBanda = useDeltaGrupoAbp(isOffensive ? "favor" : "contra", "banda");
  const titularConclusion = (() => {
    if (isOffensive || !conclusiones.titular) return conclusiones.titular;
    const op = deltaBanda("ThrowInSc%|OPP");
    return op && op.puesto > op.de / 2 ? `${conclusiones.titular} · Opta: les llega el ${op.valorTexto} (${op.puesto}.º de ${op.de})` : conclusiones.titular;
  })();

  /*
  | Cómo lee el análisis una fila de esta hoja.
  |
  | El saque de banda no tiene xG ni remate: lo que mide una jugada es si el
  | envío progresa, si el balón se queda en casa y si acaba en producción
  | —conquista de último tercio, ocasión o gol—. Por eso el pie de cada sección
  | enseña esas tres y no las del córner.
  |
  | «Producción» se lee desde el sujeto de la hoja: en la ofensiva es lo que
  | generamos y en la defensiva lo que nos generan. La retención, en cambio, es
  | siempre nuestra —recuperar un saque del rival es buena noticia también en la
  | página defensiva—, y el análisis la juzga aparte.
  */
  const lector = useMemo<LectorAnalisis<RecordRow>>(
    () => ({
      jornada: (row) => parseJornada(read(row, "JORNADA")),
      peligro: (row) => esProduccion(parseResultado(read(row, "Resultado_Final")), mode),
      gol: (row) => {
        const resultado = parseResultado(read(row, "Resultado_Final"));

        return (
          resultado.rank === 5 &&
          resultado.owner === (mode === "offensive" ? "rmcf" : "rival")
        );
      },
      /* Las dos que la hoja no registra: en falso, no en un cero que engañe. */
      remate: () => false,
      xg: () => 0,
      progresion: (row) => esProgresion(row),
      retencion: (row) => esFavorable(parseResultado(read(row, "Resultado_Final"))),
    }),
    [mode],
  );

  /*
  | Las cuatro tarjetas de arriba (02/11/2026): qué funciona, qué falla y qué
  | entrenar. En el saque de banda se juzga la retención —en la defensiva, la
  | recuperación—, que es nuestra en las dos hojas y la que tiene muestra: la
  | producción son dos o tres saques por partido y no da para cortar.
  */
  /*
  | Qué juzgan las tarjetas de arriba. En la ofensiva, conservar el balón. En
  | la defensiva (07/11/2026, jueces), el peligro concedido —que el saque del
  | rival llegue a nuestro último tercio, ocasión o gol; menos es mejor—: con
  | la recuperación, «1 de 3 robados» tapaba que 7 de 16 nos llegaban arriba.
  */
  const aciertoLectura = useCallback(
    (row: RecordRow) =>
      isOffensive
        ? esFavorable(parseResultado(read(row, "Resultado_Final")))
        : esProduccion(parseResultado(read(row, "Resultado_Final")), "defensive"),
    [isOffensive],
  );

  const lectura = useMemo(() => {
    const dim = (key: string, nombre: string, entrenar: (valor: string) => string) => ({
      nombre,
      categoria: (row: RecordRow) => read(row, key),
      /* La zona de caída se explica en la propia tarjeta (07/11/2026): la
         leyenda va plegada y «retroceso carril exterior» no se entendía. */
      rotulo: (valor: string) =>
        key === "Zona_Caida"
          ? conGlosaCaida(nombreDe(key, valor))
          : /* «Receptor: «Primera línea»», sin repetir «receptor» (10/11/2026). */
            key === "Receptor" && /^receptor «/.test(nombreDe(key, valor))
            ? `«${conTildes(valor)}»`
            : nombreDe(key, valor, mode),
      entrenar,
    });

    return lecturaRapida({
      filas: filtered,
      acierto: aciertoLectura,
      mejorAlto: isOffensive,
      jornada: (row) => parseJornada(read(row, "JORNADA")),
      dimensiones: isOffensive
        ? [
            dim("Zona_Saque", "zona de saque", (v) => `Saques en ${v}: apoyos y desmarques para conservar`),
            dim("Tipo_Envio", "tipo de envío", (v) => `${v[0]?.toUpperCase()}${v.slice(1)}: perfil del receptor y protección del balón`),
            dim("Zona_Caida", "zona de caída", (v) => `Balón a ${v}: apoyo cercano y segunda jugada`),
            dim("Receptor", "receptor", (v) => `${v[0]?.toUpperCase()}${v.slice(1)}: control orientado y pase de seguridad`),
          ]
        : [
            dim("Zona_Saque", "zona de saque", (v) => `Saque rival en ${v}: marcas cercanas y vigilancia del pase atrás`),
            dim("Tipo_Envio", "tipo de envío", (v) => `${v[0]?.toUpperCase()}${v.slice(1)} del rival: anticipación y duelo`),
            dim("Zona_Caida", "zona de caída", (v) => `Balón a ${v}: anticipación y segunda jugada`),
            dim("Receptor", "receptor", (v) => `${v[0]?.toUpperCase()}${v.slice(1)} del rival: presión al control`),
          ],
    });
  }, [filtered, isOffensive, aciertoLectura, mode]);

  /*
  | El objetivo de partido de «Qué entrenar», con su fuente: lo mismo que
  | mide la tarjeta, en las jornadas anteriores a la elegida (las de la tabla
  | del partido). Sin anteriores, no hay objetivo que poner.
  */
  const objetivoLectura = useMemo(() => {
    if (!comparativa || comparativa.anteriores.length === 0 || !comparativa.filasAnteriores.length) return null;

    const filas = comparativa.filasAnteriores;
    const n = comparativa.anteriores.length;

    return {
      tasa: filas.filter(aciertoLectura).length / filas.length,
      fuente: n === 1 ? "la jornada anterior" : `media de las ${n} jornadas anteriores`,
    };
  }, [comparativa, aciertoLectura]);

  const etiquetas = useMemo<Etiquetas>(
    () => ({
      /* 07/11/2026: un solo nombre para la misma cifra en toda la pantalla, el de la tabla. */
      peligro: isOffensive ? "Saques que llegan a último tercio" : "Saques del rival que llegan a último tercio",
      retencion: isOffensive ? "Conservados" : "Recuperación",
      progresion: isOffensive ? "Progresión" : "Progresión rival",
      volumen: "Saques por jornada",
    }),
    [isOffensive],
  );

  const acompanan = useMemo<ClaveMetrica[]>(
    () => ["progresion", "retencion", "volumen"],
    [],
  );

  /*
  | El pie de lectura de cada sección.
  |
  | Va como función y no como componente para que todas las secciones comparen
  | contra lo mismo —`filtered` frente a `rows`— sin que ninguna vuelva a
  | filtrar por su cuenta.
  */
  const pie = (
    opciones: {
      metrica?: ClaveMetrica;
      dimension?: string;
      /* Agrupar por resultado y medir producción es circular: ver el pie. */
      dimensionDerivada?: boolean;
      categoria?: (fila: RecordRow) => string;
      destacado?: boolean;
    } = {},
  ) => (
    <AnalisisSeccion
      filas={filtered}
      todas={rows}
      /* Con una jornada elegida, la lectura de cabecera se mide contra las
         mismas jornadas anteriores que la tabla del partido (30/10/2026). */
      referencia={
        opciones.destacado && comparativa && !comparativa.porDefecto && comparativa.anteriores.length > 0
          ? {
              filas: comparativa.filasAnteriores,
              rotulo:
                comparativa.anteriores.length === 1
                  ? "la jornada anterior"
                  : `la media de las ${comparativa.anteriores.length} jornadas anteriores`,
            }
          : null
      }
      lector={lector}
      sentido={isOffensive ? "ofensivo" : "defensivo"}
      unidad="saques"
      etiquetas={etiquetas}
      acompanan={acompanan}
      {...opciones}
    />
  );

  /*
  | En segundo plano (08/11/2026), como las de ABP. Fotografía el panel que se
  | ve (`pantalla: true`): mientras dura la foto los enlaces esperan; en cuanto
  | está hecha se suelta la pantalla y el anfitrión del layout baja el PNG y
  | avisa, aunque se haya cambiado de página.
  */
  const tituloPng = `PNG · Saque de banda ${isOffensive ? "ofensivo" : "defensivo"}`;

  const exportPng = useCallback(() => {
    if (!contentRef.current || descargaEnMarcha(tituloPng)) return;

    setErrorPng("");

    const nodo = contentRef.current;

    encargaDescarga({
      titulo: tituloPng,
      vuelta: window.location.pathname + window.location.search,
      pantalla: true,
      tarea: async ({ avanza, sueltaPantalla }) => {
        setExporting(true);

        let dataUrl: string;
        let nombre: string;

        try {
          avanza("Preparando el panel…", 0.1);
          // El PNG salía sin título ni filtros: dos capturas del mismo panel eran
          // indistinguibles. Esperamos a que React pinte la cabecera de exportación.
          /* Con `fotograma` y no `requestAnimationFrame`: escondida la pestaña, éste no llega. */
          await fotograma();
          await fotograma();
          /* Las pestañas que no se veían se montan ahora: sus gráficos tienen que medirse y acabar de dibujarse (14/10/2026). */
          await new Promise((resolve) => setTimeout(resolve, 1300));

          /* `capturaNodo`: el panel entero a 2× se pasa del lienzo de un iPad,
             y en Safari la primera pasada sale sin los escudos. */
          /* El fondo, el del tema que se ve (19/10/2026): con el negro fijo, en
             modo día la tinta oscura de los textos caía sobre negro y el PNG
             salía ilegible. Y la fecha del nombre, la local, no la de Greenwich. */
          const tema = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
          const ahora = new Date();
          const hoy = new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

          avanza("Fotografiando el panel…", 0.4);

          ({ dataUrl } = await capturaNodo(nodo, {
            backgroundColor: THEME_COLOR[tema],
            pixelRatio: 2,
            cacheBust: true,
          }));

          nombre = `saque-banda-${isOffensive ? "ofensivo" : "defensivo"}-${hoy}.png`;
        } catch (error) {
          setErrorPng("No se pudo generar la imagen del panel. Vuelve a intentarlo.");

          throw error;
        } finally {
          setExporting(false);
          sueltaPantalla();
        }

        /* Por `Blob`: en iOS el `data:` abre la imagen en vez de bajarla. */
        return { blob: await (await fetch(dataUrl)).blob(), nombre };
      },
    });
  }, [isOffensive, tituloPng]);

  const exportandoPng = useTrabajoEnMarcha(tituloPng) !== null;

  const tableRows = filtered.slice(0, MAX_TABLA);

  /* El vídeo de una fila: nuestro corte (abp:banda) y, si no, el de Opta (si el saque viene de Opta o casa por minuto con uno suyo, 17/11/2026). */
  const videoDeFila = (row: RecordRow) => {
    const accion = accionDeFila(cortesBanda, {
      jornada: read(row, "JORNADA"),
      lado: isOffensive ? "of" : "def",
      orden: ORDEN_EN_JORNADA.get(row) ?? -1,
      tiempo: read(row, "Tiempo"),
      minuto: read(row, "Minuto"),
    });
    const jornadaFila = parseJornada(read(row, "JORNADA"));
    const opta = esDeOpta(row)
      ? videoDeFilaOpta(row)
      : accion?.video
        ? null
        : videoDeFilaOpta(
            casaPorMinuto(
              {
                jornada: jornadaFila.competicion === "liga" ? jornadaFila.numero : null,
                parte: Number(read(row, "Tiempo").match(/[12]/)?.[0] ?? 0) || null,
                minuto: Number(read(row, "Minuto")) || null,
                accion: "banda",
              },
              optaFilas,
            ),
          );
    return { accion, opta };
  };

  /* «Ver todas seguidas» (03/12/2026): los saques de la tabla con vídeo, en su orden. */
  const cortesSeguidos = tableRows.flatMap((row) => {
    const { accion, opta } = videoDeFila(row);
    const v = accion?.video ?? opta?.video;
    if (!v) return [];
    const minuto = parseMinuto(row).minuto;
    const rival = valorDe(row, "Rival");
    return [{ video: v, titulo: `${minuto != null ? `${minuto}′ ` : ""}${rival ? `${rival} · ` : ""}${read(row, "Zona_Saque") || "saque"}`, detalle: parseResultado(read(row, "Resultado_Final")).label }];
  });

  /*
  | 14/12/2026 (jueces, tercera vuelta, análisis y marketing): pulsar un disco
  | del mapa (o «nuestro tercio · 22/63» de la conclusión) abre debajo la lista
  | de esos saques, cada uno con su vídeo, sin pasar a «Detalle».
  */
  const zonaElegida = filters.Zona_Saque || filters.Perfil || filters.Zona_Caida || "";
  const nombreZonaElegida = [filters.Perfil, filters.Zona_Saque ? (LUGAR_ZONA[mode][filters.Zona_Saque.replace(/\D/g, "")] ?? filters.Zona_Saque) : "", filters.Zona_Caida ? `cae en ${filters.Zona_Caida}` : ""]
    .filter(Boolean)
    .join(" · ");
  const saquesElegidos = zonaElegida ? filtered.slice(0, MAX_TABLA) : [];
  const cortesElegidos = saquesElegidos.flatMap((row) => {
    const { accion, opta } = videoDeFila(row);
    const v = accion?.video ?? opta?.video;
    if (!v) return [];
    const minuto = parseMinuto(row).minuto;
    const rival = valorDe(row, "Rival");
    return [{ video: v, titulo: `${minuto != null ? `${minuto}′ ` : ""}${rival ? `${rival} · ` : ""}${read(row, "Zona_Saque") || "saque"}`, detalle: parseResultado(read(row, "Resultado_Final")).label }];
  });
  const listaElegidos = saquesElegidos.length ? (
    <div id="saques-de-la-zona" className="min-w-0 scroll-mt-24">
      {cortesElegidos.length >= 2 ? (
        <div className="mb-3">
          <ReproductorSeguido cortes={cortesElegidos} />
        </div>
      ) : null}
      <ul className="divide-y divide-white/10">
        {saquesElegidos.map((row, i) => {
          const { accion, opta } = videoDeFila(row);
          const minuto = parseMinuto(row).minuto;
          const resultado = parseResultado(read(row, "Resultado_Final"));
          return (
            <li key={i} className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-[13px]">
              <span className="min-w-0 text-white/85">
                <b className="font-semibold">{parseJornada(read(row, "JORNADA")).corto}</b>
                {valorDe(row, "Rival") ? <> · <EtiquetaEquipo nombre={valorDe(row, "Rival")} lado={16} /></> : null}
                {minuto != null ? ` · ${minuto}′` : ""}
                {read(row, "Perfil") ? ` · ${read(row, "Perfil")}` : ""}
                {" · "}
                <span className="font-medium" style={{ color: resultInk(resultado.label) }}>{sinHueco(resultado.label)}</span>
              </span>
              {accion || opta ? <VerAccion video={accion?.video ?? opta?.video} hudl={accion?.hudl} opta={opta?.opta} que="el saque" compacto /> : null}
            </li>
          );
        })}
      </ul>
      {filtered.length > saquesElegidos.length ? <p className="mt-2 text-[12px] text-white/55">Las {MAX_TABLA} primeras de {filtered.length}; el resto, en «Detalle».</p> : null}
    </div>
  ) : null;

  /* El minuto y el marcador van juntos y delante: sitúan la acción antes de
     leer nada más, que es para lo que se registran. */
  const tableColumns = isOffensive
    ? [
        "Jornada",
        "Rival",
        "Min.",
        "Marcador",
        "Sacador",
        "Banda",
        "Zona saque",
        "Envío",
        "Dirección",
        "Receptor",
        "Intención",
        "Rutina",
        "Resultado",
        "Vídeo",
      ]
    : [
        "Jornada",
        "Rival",
        "Min.",
        "Marcador",
        "Banda",
        "Zona saque",
        "Envío",
        "Dirección",
        "Receptor",
        "Defensa",
        "Debilidad",
        "Resultado",
        "Vídeo",
      ];

  const resumenFiltros = [
    ...(soloLiga ? ["Sólo liga (sin pretemporada)"] : []),
    ...activos.map(({ key, label }) => `${label}: ${filters[key]}`),
  ].join(" · ") || "Sin filtros · todos los saques registrados";


  /* Las filas de «Visual» y sus colores: las comparten la conclusión (la barra de cómo acaban) y las láminas. */
  const filasVisual: FilaVisualAbp[] = filtered.map((row): FilaVisualAbp => {
    const res = parseResultado(read(row, "Resultado_Final"));
    const sujeto = isOffensive ? "rmcf" : "rival";
    const zona = parseZona(row);
    return {
      jornada: parseJornada(read(row, "JORNADA")),
      cat: res.owner === sujeto && res.rank >= 3 ? "prod" : res.owner === sujeto && res.rank > 0 ? "conserva" : res.owner !== "neutro" && res.owner !== sujeto ? "otro" : "nada",
      exito: isOffensive ? esFavorable(res) : esProduccion(res, "defensive"),
      zona: zona ? (zona === 2 ? "el medio" : (zona === 1) === isOffensive ? "nuestro tercio" : "el tercio del rival") : "",
    };
  });
  const categoriasVisual: CategoriaVisual[] =
    isOffensive
      ? [
          { clave: "prod", rotulo: "Último tercio, ocasión o gol", color: COLOR_DESENLACE.mejor },
          /* 20/11/2026 (jueces, ronda 5): chocaba con «conservamos 150 (68 %)», que suma también los que llegan. */
          { clave: "conserva", rotulo: "Lo conservamos sin llegar a último tercio", color: COLOR_DESENLACE.remate },
          { clave: "otro", rotulo: "Se lo queda el rival", color: COLOR_DESENLACE.peor },
          /* 27/12/2026 (jueces, análisis): «Nada» no se entendía: la hoja apunta «Nada» cuando la jugada se corta sin que nadie se quede el balón. */
          { clave: "nada", rotulo: "Ni nuestro ni suyo", color: COLOR_DESENLACE.nada },
        ]
      : [
          { clave: "prod", rotulo: "Le llega a último tercio, ocasión o gol", color: COLOR_DESENLACE.peor },
          { clave: "conserva", rotulo: "Lo conserva el rival", color: COLOR_DESENLACE.remate },
          { clave: "otro", rotulo: "Lo recuperamos", color: COLOR_DESENLACE.mejor },
          { clave: "nada", rotulo: "Ni suyo ni nuestro", color: COLOR_DESENLACE.nada },
        ];

  /* 16/11/2026 (jueces, ronda 18): el rival del partido y el de la semana, a un toque. */
  const numeroEnHoja = jornadasPresentes.reduce<number | null>(
    (max, una) => (una.competicion === "liga" && una.numero != null && (max === null || una.numero > max) ? una.numero : max),
    null,
  );
  const relacionado = (
    <RelacionadoAbp
      pantalla={isOffensive ? "throw-ins" : "throw-ins-def"}
      rival={comparativa?.rival || ""}
      etiqueta={comparativa?.elegida.etiqueta}
      numeroEnHoja={numeroEnHoja}
      marcado={!filters.JORNADA && !filters.Rival}
      className="mb-5"
    />
  );

  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />

      <main className="laminas-quietas min-w-0 flex-1">
        <Topbar />

        {/* 17/12/2026 (estilo visual común, 2.ª vuelta, jueces): margen derecho reservado para el ⋮ flotante de herramientas, que tapaba leyendas y filtros. */}
        <div className="py-7 pl-4 pr-12 sm:pr-[72px] md:py-10 md:pl-8">
          <div className="mx-auto min-w-0 max-w-[1600px]">
            <AbpHeader
              area="RMCF Castilla · Colectivo"
              title={title}
              lead={
                explicativos ? (
                  <>
                    Análisis de saques de banda {isOffensive ? "a favor" : "en contra"}. Un
                    resultado sin sufijo es del RMCF y uno acabado en
                    &laquo;Rival&raquo; es del rival: sobre esa regla se calculan
                    retención, progresión y peligro.
                  </>
                ) : undefined
              }
            />
            {/* 01/12/2026 (S23): en el móvil la descarga va aquí, como botón normal; el redondo flotante, sólo desde sm. */}
            <button type="button" onClick={exportPng} disabled={exportandoPng || loading} className="mt-3 inline-flex items-center gap-1.5 disabled:opacity-50 sm:hidden rounded-full border border-[#C8A96B]/50 bg-[#C8A96B]/15 px-4 py-2 text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] transition hover:bg-[#C8A96B]/25">
              {/* 17/12/2026 (estilo visual común, 2.ª vuelta): el mismo nombre en las cuatro pantallas de ABP y banda. */}
              <FileDown size={14} aria-hidden /> {exportandoPng ? "Generando…" : "Exportar · PNG"}
            </button>

            {/* 17/11/2026: las jornadas de lo que se ve que salen de Opta (aún sin etiquetar en la hoja). */}
            <SelloOpta
              resto="el resto, de la hoja"
              className="mt-3"
              partidos={filtered.filter(esDeOpta).map((row) => ({ jornada: parseJornada(read(row, "JORNADA")).corto, rival: read(row, "Rival") }))}
            />

            {/* 16/11/2026 (jueces): la descarga, en el mismo sitio que en ABP
                ofensivo y defensivo: el botón redondo de oro, arriba a la derecha. */}
            <button
              type="button"
              onClick={exportPng}
              disabled={exportandoPng || loading}
              aria-label={exportandoPng ? "Generando el PNG" : "Exportar · PNG"}
              title={exportandoPng ? "Generando…" : "Exportar · PNG"}
              className="fixed right-5 top-24 z-50 hidden h-12 w-12 sm:flex items-center justify-center rounded-full bg-[#C8A96B] text-black shadow-xl transition-all hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileDown size={18} />
            </button>

            {/* Los filtros van plegados: son dieciocho y ocupaban la primera
                pantalla entera antes de enseñar un solo dato. El recuento de
                abajo queda siempre visible para que nadie lea una gráfica
                filtrada creyendo que la ve completa. */}
            {/* 17/11/2026 (jueces, ronda 19): el mismo orden que ABP ofensivo y
                defensivo: el rival y la conclusión arriba; los filtros y
                Visual/Detalle, debajo. */}
            {!loading && !exporting ? <div className="mt-6">{relacionado}</div> : null}
            {!loading && !exporting && enVisual ? (
              <ConclusionPlegada
                items={conclusiones.items}
                titular={titularConclusion}
                marca={filtered.length && filtered.length < MUESTRA_BANDA ? `tendencia · ${filtered.length} saques` : undefined}
                grafico={
                  filasVisual.length ? (
                    <>
                      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">
                        {/* 14/12/2026 (jueces, tercera vuelta): la fuente y la base, en el titular del bloque. */}
                        ¿Cómo acaban? · {filters.JORNADA ? `${filters.JORNADA}, ${filtered.length} saques del vídeo` : `la temporada, ${filtered.length} saques del vídeo`}
                      </p>
                      {/* 17/12/2026 (estilo visual común, 2.ª vuelta): leyenda en una línea (la cifra va en la barra), no cuatro filas con %. */}
                      <BarraReparto filas={filasVisual} categorias={categoriasVisual} compacta />
                      {/* 27/11/2026 (jueces, ronda 10): qué cuenta cada palabra; desde el 17/12/2026 (estilo visual común), en el ⓘ de la conclusión. */}
                      {/* 27/11/2026 (jueces, ronda 11): la hoja y Opta; desde el 17/12/2026 (2.ª vuelta), también al ⓘ de la conclusión. */}
                      {/* 14/12/2026 (jueces, tercera vuelta): la zona de la conclusión, a un toque: abre sus saques con su vídeo bajo el mapa. */}
                      {/* 17/12/2026 (2.ª vuelta, análisis): el botón y Temporada · Último partido, en una sola fila. */}
                      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
                      {conclusiones.zona != null && enVisual ? (
                        <button
                          type="button"
                          onClick={() => {
                            setFilters((f) => {
                              const next: Record<string, string> = { ...f, Zona_Saque: `Zona ${conclusiones.zona}` };
                              delete next.Perfil;
                              return next;
                            });
                            window.setTimeout(() => document.getElementById("saques-de-la-zona")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
                          }}
                          className="inline-flex min-h-9 items-center rounded-full border border-[#C8A96B]/45 bg-[#C8A96B]/10 px-3 py-1.5 text-[12px] font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:bg-[#C8A96B]/20"
                        >
                          Ver los saques de {LUGAR_ZONA[mode][String(conclusiones.zona)] ?? `la zona ${conclusiones.zona}`} con su vídeo ›
                        </button>
                      ) : null}
                      {/* 05/12/2026 (jueces): un solo conmutador temporada / último partido, que también sirve para volver. */}
                      {jornadaPorDefecto && (!filters.JORNADA || filters.JORNADA === jornadaPorDefecto) ? (
                        /* 17/12/2026 (estilo visual común): con Segmentos del kit. */
                        <div>
                          <Segmentos
                            etiqueta="Qué se mira"
                            valor={filters.JORNADA ? "ultimo" : "temporada"}
                            onCambia={(v) => (v === "temporada" ? quitar(["JORNADA"]) : setFilters((f) => ({ ...f, JORNADA: jornadaPorDefecto })))}
                            opciones={[
                              { k: "temporada", t: "Temporada" },
                              { k: "ultimo", t: `Último partido (${jornadaPorDefecto})` },
                            ]}
                          />
                        </div>
                      ) : null}
                      </div>
                    </>
                  ) : null
                }
                /* 14/12/2026 (jueces, tercera vuelta): la tarea de la zona de la conclusión, ya creada en el microciclo (sólo con «Qué entrenar y microciclo»). */
                enlace={enlaceTareaAbp(
                  conclusiones.zona === 1 || conclusiones.zona === 2 || conclusiones.zona === 3 ? (`banda-z${conclusiones.zona}` as const) : null,
                  isOffensive ? "ofensivo" : "defensivo",
                )}
                info={
                  <>
                    {isOffensive ? (
                      <>
                        <b>Conservamos</b>: la jugada del saque acaba con el balón para nosotros (llegue o no arriba). <b>Llegan a último tercio</b>: acaba cerca de su área, en ocasión o en gol. <b>Ni nuestro ni suyo</b>: la hoja apunta «Nada», la jugada se corta sin que nadie se quede el balón (o falta el desenlace).
                      </>
                    ) : (
                      <>
                        <b>Recuperamos</b>: la jugada del saque rival acaba con el balón para nosotros. <b>Le llega a último tercio</b>: su jugada acaba cerca de nuestra área, en ocasión o en gol. <b>Ni suyo ni nuestro</b>: la hoja apunta «Nada», la jugada se corta sin que nadie se quede el balón (o falta el desenlace).
                      </>
                    )}
                    {!filters.JORNADA ? <NotaBasesBanda lado={isOffensive ? "favor" : "contra"} hoja={saquesHoja} enLinea /> : null}
                  </>
                }
                /* 05/12/2026 (jueces): la conclusión a dos líneas (qué pasa y qué entrenamos); las demás lecturas, plegadas. */
                aLaVista={0}
                className="mb-2"
              />
            ) : null}
            <div className="mb-7 mt-6 space-y-2.5">
              <FilterDrawer
                activeCount={activos.length}
                summary={`${FILTERS.length} filtros disponibles`}
              >
                {FILTERS.map(({ key, label }) =>
                  key === "__competicion" ? (
                    /*
                    | La competición lleva además el interruptor de la
                    | pretemporada: «Todas» a secas era ambiguo ahora que por
                    | defecto se deja fuera.
                    */
                    <SelectFilter
                      key={key}
                      label={label}
                      value={filters[key] ?? (pretemporadaDentro || !hayPretemporada ? "ALL" : SIN_PRETEMPORADA)}
                      allLabel={hayPretemporada ? "Liga y pretemporada" : "Todas"}
                      onChange={(value) => {
                        if (value === SIN_PRETEMPORADA) {
                          setIncluirPretemporada(false);
                          quitar([key]);
                        } else if (value === "ALL") {
                          setIncluirPretemporada(true);
                          quitar([key]);
                        } else {
                          setFilters((prev) => ({ ...prev, [key]: value }));
                        }
                      }}
                      options={
                        hayPretemporada
                          ? [SIN_PRETEMPORADA, ...(options[key] ?? [])]
                          : options[key] ?? []
                      }
                    />
                  ) : key === "Rival" ? (
                    /* Los rivales como chips, con su escudo, por la jornada
                       en que se les jugó y con ella puesta; pulsar el elegido
                       lo quita. Ocupa la fila entera del cajón, como en ABP. */
                    <div key={key} className="min-w-0 sm:col-span-2 lg:col-span-3 xl:col-span-4">
                      <span className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-white/40">
                        Rival · por jornada
                      </span>

                      <TeamPicker
                        teams={rivalesPorJornada.map((uno) => uno.rival)}
                        value={filters[key] ?? ""}
                        onChange={(elegido) =>
                          !elegido || elegido === filters[key]
                            ? quitar([key])
                            : setFilters((prev) => {
                                const next: Record<string, string> = { ...prev, [key]: elegido };

                                /* Elegir un rival es elegir su partido: la
                                   jornada puesta sola se quita para no dejar
                                   la página vacía; una elegida a mano se queda. */
                                if (!estadoFiltros.jornadaTocada) delete next.JORNADA;

                                return next;
                              })
                        }
                        todos="Todos los rivales"
                        countOf={(nombre) => rivalesPorJornada.find((uno) => uno.rival === nombre)?.acciones ?? 0}
                        escudoDe={escudoDe}
                        jornadaDe={(nombre) => rivalesPorJornada.find((uno) => uno.rival === nombre)?.chapa}
                      />
                    </div>
                  ) : (
                  <SelectFilter
                    key={key}
                    label={label}
                    value={filters[key] ?? "ALL"}
                    onChange={(value) =>
                      value === "ALL"
                        ? quitar([key])
                        : setFilters((prev) => ({ ...prev, [key]: value }))
                    }
                    options={options[key] ?? []}
                  />
                  ),
                )}
              </FilterDrawer>

              {pendientes > 0 && explicativos ? (
                <p className="rounded-xl border border-[#C8A96B]/25 bg-[#C8A96B]/[0.06] px-4 py-3 text-xs leading-relaxed text-[#E7D2A0]">
                  Hay {pendientes} {pendientes === 1 ? "saque anotado" : "saques anotados"} con
                  minuto y marcador que todavía no {pendientes === 1 ? "está" : "están"} codificad
                  {pendientes === 1 ? "o" : "os"}: sin zona de saque no entran en los gráficos.
                </p>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-3 px-1 text-xs text-white/40">
                {/* 07/11/2026: sin la casilla «Incluir pretemporada»: el chip de
                    la barra de filtros hace lo mismo, como en ABP ofensivo y
                    defensivo. */}
                {/* Sin «Limpiar filtros» aquí (30/10/2026): la barra de debajo ya
                    tiene «Quitar filtros» y eran dos botones para lo mismo. */}
              </div>
            </div>

            {/*
            | LO QUE SE ESTÁ FILTRANDO, SIEMPRE A LA VISTA.
            |
            | Casi todo lo que se pinta en la página filtra al pulsarlo, y se
            | pulsa muy abajo —en un gráfico o en la tabla—: el resumen de
            | arriba ya no se ve desde ahí. La barra se pega bajo la cabecera
            | mientras haya filtros, para que nadie lea una gráfica filtrada
            | creyendo que la ve completa, y cada filtro se quita desde ella.
            */}
            <BarraFiltros
              className="-mt-4 mb-6"
              previo={hayPretemporada ? <PastillaPretemporada incluida={pretemporadaDentro} onCambiar={setIncluirPretemporada} /> : undefined}
              cuenta={{ vistas: filtered.length, total: rows.length, unidad: "saques" }}
              onQuitarTodo={() => setFilters({})}
              pastillas={activos.map(({ key, label }) => ({ clave: key, rotulo: label, valor: String(filters[key]), onQuitar: () => quitar([key]) }))}
              pie={
                /* Sólo liga y nada que enseñar: que no parezca un fallo. */
                soloLiga && !filtered.length ? (
                  <button
                    type="button"
                    onClick={() => setIncluirPretemporada(true)}
                    className="mt-2 w-full rounded-2xl border border-[#C8A96B]/25 bg-[#0B0F14]/90 px-4 py-3 text-left text-sm text-slate-300 backdrop-blur-xl transition hover:border-[#C8A96B]/50"
                  >
                    No hay acciones de liga con estos filtros ·{" "}
                    <span className="text-[#E7D2A0] underline underline-offset-2">incluir pretemporada</span>
                  </button>
                ) : null
              }
            />

            {errorPng ? (
              <p role="alert" className="mb-5 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200">{errorPng}</p>
            ) : null}

            {loading ? (
              <p className="py-24 text-center text-slate-400">Cargando saques de banda…</p>
            ) : error && !todasLasFilas.length ? (
              /* Sin la hoja no hay nada que pintar: se dice y se reintenta,
                 en vez de enseñar gráficos vacíos que parecían «sin saques». */
              <EstadoError
                titulo={`No se ha podido cargar la hoja de saques de banda ${isOffensive ? "a favor" : "en contra"}`}
                error={error}
                onReintentar={reintenta}
              />
            ) : (
              <div ref={contentRef}>
                {/* Cabecera que sólo viaja en el PNG, para que la captura se
                    explique sola fuera de la aplicación. */}
                <div
                  style={{ display: exporting ? "block" : "none" }}
                  className="mb-6 rounded-2xl border border-[#C8A96B]/30 bg-white/[0.03] p-5"
                >
                  <p className="text-xs uppercase tracking-[0.24em] text-[#C8A96B]">RMCF Castilla · Balón parado</p>
                  <h2 className="mt-1 text-2xl font-semibold">{title}</h2>
                  <p className="mt-2 text-sm text-slate-300">{resumenFiltros}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {filtered.length} de {rows.length} saques registrados
                  </p>
                </div>

                {!exporting && (
                  <div className="mb-4 flex justify-end sm:px-2 md:px-0 lg:px-2">
                    <ConmutadorVista vista={vistaPantalla} onCambia={setVistaPantalla} />
                  </div>
                )}

                {!exporting && enVisual && (
                  <>
                    {/* 16/11/2026 (jueces, ronda 18): el rival del partido ya no es un
                        rótulo suelto: lleva a sus goles en vídeo, su ABP y su plan, y
                        al lado va el de la semana. */}
                    <VisualAbp
                      frente={
                        <FrenteAlRival
                          area={isOffensive ? "banda-of" : "banda-def"}
                          rivalFiltro={filters.Rival ?? ""}
                          rivalPartido={comparativa?.rival ?? ""}
                          /* 14/12/2026 (jueces, tercera vuelta, análisis): por qué esta base no es la de arriba. */
                          notaBase={`Base distinta de la de arriba: Opta registra todos los saques de cada partido y sólo mira si el primero llega a un compañero; los bloques de arriba usan los ${saquesHoja?.acciones ?? filtered.length} saques etiquetados en el vídeo y cómo acaba la jugada.`}
                          /* 17/12/2026 (estilo visual común, 2.ª vuelta): titular de una línea con una sola comparación; bases y lecturas, al ⓘ. */
                          compacto
                        />
                      }
                      filas={filasVisual}
                      categorias={categoriasVisual}
                      marca={!filters.JORNADA && comparativa ? comparativa.elegida.clave : null}
                      repartoArriba
                      /* 28/11/2026 (jueces, estilo): «¿Va a mejor?» en % del partido (el titular habla de %), con la raya en la media. */
                      tendenciaEnPorcentaje
                      /* 17/12/2026 (estilo visual común, 2.ª vuelta): fuentes y notas al ⓘ, «¿Va a mejor?» en una línea, 8 partidos en el móvil. */
                      compacto
                      unidad={isOffensive ? { uno: "saque", varios: "saques", genero: "m" } : { uno: "saque del rival", varios: "saques del rival", genero: "m" }}
                      exito={
                        isOffensive
                          ? { uno: "acaba con el balón para nosotros", varios: "acaban con el balón para nosotros", mejorAlto: true, corto: "conservamos" }
                          : { uno: "le llega a último tercio, ocasión o gol", varios: "le llegan a último tercio, ocasión o gol", mejorAlto: false, corto: "le llegan arriba" }
                      }
                      fuente={`Hoja de saque de banda ${isOffensive ? "ofensivo" : "defensivo"} · con los filtros de arriba`}
                      mapa={{
                        pregunta: isOffensive ? "¿Dónde sacamos?" : "¿Dónde saca el rival?",
                        nodo: (
                          <ThrowInField
                            rows={filasCampo}
                            mode={mode}
                            filtros={filters}
                            onFiltrar={alternar}
                            zonaConclusion={conclusiones.zona ?? null}
                            plano
                            fuente={`Hoja de saque de banda ${isOffensive ? "ofensivo" : "defensivo"} · con los filtros de arriba`}
                          />
                        ),
                        /* 14/12/2026 (jueces, tercera vuelta, marketing): sin el titular «El medio concentra…», que repetía la conclusión de arriba. */
                        sinTitular: true,
                      }}
                      acciones={
                        listaElegidos
                          ? { titulo: `${filtered.length} ${filtered.length === 1 ? "saque" : "saques"} · ${nombreZonaElegida} · cada uno con su vídeo`, nodo: listaElegidos }
                          : null
                      }
                      comparativa={
                        comparativa
                          ? {
                              partido: `${comparativa.elegida.etiqueta}${comparativa.rival ? ` · ${comparativa.rival}` : ""}`,
                              rotuloMedia:
                                comparativa.anteriores.length === 1 ? "la jornada anterior" : `la media de las ${comparativa.anteriores.length} jornadas anteriores`,
                              metricas: comparativa.metricas,
                              muestraMinima: MUESTRA_BANDA,
                              /* 17/11/2026 (jueces, ronda 20): la cifra clave, primero y destacada; el resto, a un toque. */
                              destacada: "produccion",
                              /* 20/11/2026 (jueces, ronda 4): conservados (o recuperados) y ocasiones, siempre a la vista. */
                              aLaVista: ["conserva", "ocasiones"],
                              /* 14/12/2026 (análisis): el umbral es de saques, también cuando la fila citada cuenta robos. */
                              unidadMuestra: "saques",
                            }
                          : null
                      }
                      liga={<OptaBandaDia lado={isOffensive ? "favor" : "contra"} hoja={saquesHoja} />}
                    />
                  </>
                )}

                {!exporting && !enVisual && (
                  <div className="mb-6 sm:px-2 md:px-0 lg:px-2">
                    <Pestanas
                      etiqueta="Vistas de los saques de banda"
                      valor={vista}
                      onCambia={setVista}
                      opciones={[
                        { clave: "resumen", label: "Resumen", icono: LayoutDashboard },
                        { clave: "donde", label: "Dónde", icono: MapaIcono },
                        { clave: "como", label: "Cómo acaban", icono: Workflow },
                        /* 29/10/2026: sin la cuenta en la pestaña: en el móvil
                           se leía como un «23» suelto sobre la tabla. */
                        { clave: "lista", label: "Saque a saque", icono: ListOrdered },
                        { clave: "clips", label: "Clips de la jornada", corto: "Clips", icono: Film },
                        { clave: "opta", label: "Categoría · Opta", corto: "Opta", icono: Database },
                      ]}
                    />
                  </div>
                )}

                {(exporting || (!enVisual && vista === "resumen")) && (
                  <>
                {/* Lo primero: si lo de este partido es lo de siempre o una
                    excepción. Va antes que los KPI, que son del filtro entero. */}
                {/*
                | 16/11/2026 (jueces): el mismo orden que ABP ofensivo y
                | defensivo, en el móvil y en el ordenador: el rival del
                | partido, las conclusiones con su titular y «qué entrenamos»,
                | las tarjetas y, después, la tabla del partido.
                */}
                {exporting && comparativa?.rival ? (
                  <div className="mb-4">
                    <p className="text-sm text-white/55">Rival · {comparativa.elegida.etiqueta}</p>
                    <p className="mt-1 text-lg font-semibold uppercase tracking-[0.04em] text-white/90">
                      {/* 30/11/2026: con su escudo, según Escudo · Nombre · Ambos. */}
                      <EtiquetaEquipo nombre={comparativa.rival} lado={24} />
                    </p>
                  </div>
                ) : null}

                <Conclusiones
                  items={conclusiones.items}
                  titular={titularConclusion}
                  enlace={{ href: "/abp-microciclo", rotulo: `Ver la tarea de saque de banda ${isOffensive ? "ofensivo" : "defensivo"} en el microciclo` }}
                  className="mb-6"
                />

                <LecturaRapida
                  lectura={lectura}
                  unidad="saques"
                  acierto={isOffensive ? "conservados" : "que le llegan a último tercio"}
                  mejorAlto={isOffensive}
                  objetivo={objetivoLectura}
                  tarea={{ href: "/abp-microciclo", rotulo: "Ver la tarea de saque de banda en el microciclo" }}
                  className="mb-6"
                />

                {comparativa ? (
                  <ComparativaPartido
                    className="mb-7"
                    /* 29/10/2026: título corto para que no se corte en el móvil;
                       de quién son los saques ya lo dice la cabecera. */
                    title="Este partido frente a los anteriores"
                    partido={`${comparativa.elegida.etiqueta}${comparativa.rival ? ` · ${comparativa.rival}` : ""}`}
                    anteriores={{
                      n: comparativa.anteriores.length,
                      rotulo:
                        comparativa.anteriores.length === 1
                          ? "la jornada anterior"
                          : `la media de las ${comparativa.anteriores.length} jornadas anteriores`,
                    }}
                    metricas={comparativa.metricas}
                    /* Un partido da 10-20 saques: el mismo umbral que las tarjetas de arriba. */
                    muestraMinima={MUESTRA_BANDA}
                    nota={notaComparativa}
                  />
                ) : null}

                <LeyendaSaques mode={mode} className="mb-7" />

                {/* Con la tabla del partido sólo queda la calidad: a todo el ancho y no una tarjeta estrecha y sola (30/10/2026). */}
                <div className={`mb-7 grid gap-4 ${comparativa ? "" : "sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"}`}>
                  {/* Con la tabla del partido encima, estas cifras sobran: son las mismas
                      del filtro entero. Sólo salen cuando no hay con qué comparar. */}
                  {comparativa ? null : (
                    <>
                  <MetricCard
                    label={isOffensive ? "Saques registrados" : "Saques del rival"}
                    value={totals.acciones}
                    accent
                  />
                  <MetricCard
                    label={isOffensive ? "% Progresión" : "% Progresión concedida"}
                    value={pctVisto(totals.progresionPct)}
                    hint={
                      isOffensive
                        ? "Envíos hacia delante o al área"
                        : "Envíos del rival hacia delante o al área · menos es mejor"
                    }
                  />
                  <MetricCard
                    label={isOffensive ? "% Conservados" : "% Recuperación"}
                    value={pctVisto(totals.favorablePct)}
                    hint={`${Math.round((totals.favorablePct / 100) * totals.acciones)} de ${totals.acciones} saques · acaba con el balón para el RMCF`}
                  />
                  <MetricCard
                    label={isOffensive ? "Producción" : "Peligro concedido"}
                    value={`${totals.produccion} · ${pctVisto(totals.produccionPct)}`}
                    hint={
                      isOffensive
                        ? `${totals.produccion} de ${totals.acciones} saques llegan a último tercio, ocasión o gol nuestro`
                        : `${totals.produccion} de ${totals.acciones} saques le llegan a último tercio, ocasión o gol del rival · menos es mejor`
                    }
                  />
                  {!isOffensive ? (
                    <MetricCard
                      label="Transiciones tras robo"
                      value={`${totals.transicion} · ${pctVisto(totals.transicionPct)}`}
                      hint={`${totals.transicion} de ${totals.acciones} saques: robamos el del rival y llegamos a último tercio, ocasión o gol`}
                    />
                  ) : null}
                    </>
                  )}
                  {totals.calidad === null ? null : (
                    <MetricCard
                      label={isOffensive ? "Calidad media de envío" : "Calidad media del envío rival"}
                      /* 16/11/2026 (jueces): con menos de 15 saques valorados es tendencia y no va en tamaño de cifra principal. */
                      tendencia={totals.calidadN < MUESTRA_BANDA}
                      value={`${totals.calidad.toFixed(1).replace(".", ",")} de 4${totals.calidadN < MUESTRA_BANDA ? " · tendencia" : ""}`}
                      visible={`Sobre ${totals.calidadN} ${totals.calidadN === 1 ? "saque valorado" : "saques valorados"} · 1 = envío malo, 4 = perfecto${
                        calidadGlobal === null ? "" : ` · media de la temporada ${calidadGlobal.toFixed(1).replace(".", ",")}`
                      }`}
                      hint={isOffensive ? "Más es mejor." : "Menos es mejor."}
                    />
                  )}
                </div>

                {/* La lectura de cabecera, justo debajo de los KPI: qué dicen
                    esos números frente al global y frente a las jornadas
                    anteriores. */}
                <div className="mb-7">
                  {pie({
                    destacado: true,
                    dimension: "resultado",
                    dimensionDerivada: true,
                    categoria: (row) => valorDe(row, "Resultado_Final"),
                  })}
                </div>

                  </>
                )}

                {(exporting || (!enVisual && vista === "donde")) && (
                  <>
                {/* Abre con el mapa por zonas, que lleva el número de saques de cada una. */}
                <ThrowInZoneMap rows={filasCampo} mode={mode} filtros={filters} onFiltrar={alternar} />

                <div className="mb-7 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                  {pie({
                    dimension: "dirección del envío",
                    categoria: (row) => valorDe(row, "Zona_Caida"),
                  })}
                </div>

                <ThrowInField rows={filasCampo} mode={mode} filtros={filters} onFiltrar={alternar} zonaConclusion={conclusiones.zona ?? null} />

                <div className="mb-7 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                  {pie({
                    dimension: "zona de saque",
                    categoria: (row) => valorDe(row, "Zona_Saque"),
                  })}
                </div>

                  </>
                )}

                {(exporting || (!enVisual && vista === "como")) && (
                  <>
                <section className="mb-7 rounded-3xl border border-white/10 bg-white/[0.03] p-4 shadow-xl md:p-7">
                  <div className="mb-5">
                    <p className="text-xs uppercase tracking-[0.2em] text-[#C8A96B]">Flujo</p>
                    <h2 className="mt-1 text-xl font-semibold md:text-2xl">
                      Del saque al resultado {isOffensive ? "ofensivo" : "defensivo"}
                    </h2>
                  </div>

                  <ThrowInFlow
                    rows={filasFlujo}
                    activas={filtered}
                    mode={mode}
                    filtros={filters}
                    onFiltrar={alternar}
                  />

                  <div className="-mx-4 -mb-4 mt-5 overflow-hidden rounded-b-3xl md:-mx-7 md:-mb-7">
                    {pie({
                      dimension: "tipo de envío",
                      categoria: (row) => valorDe(row, "Tipo_Envio"),
                    })}
                  </div>
                </section>

                <div className="grid gap-5 xl:grid-cols-2">
                  {CHARTS.map(({ key, title: chartTitle }) => (
                    <DistributionChart
                      key={key}
                      title={chartTitle}
                      data={groupBy(filtradoSin([key]), key)}
                      seleccionado={filters[key] && filters[key] !== "ALL" ? filters[key] : undefined}
                      onPulsar={(name) => alternar([[key, name]])}
                      colorFor={
                        key === "Resultado_Final"
                          ? (name) => resultColor(name)
                          : key === "__marcador"
                            ? (name) =>
                                ESTADO_COLOR[
                                  (ESTADOS.find((uno) => uno.label === name)
                                    ?.key ?? "empatando")
                                ]
                            : undefined
                      }
                      analisis={
                        /*
                        | Sin pie cuando ya lo ha dicho un panel de arriba.
                        |
                        | La zona de saque la lee el campo, la dirección del
                        | envío el mapa de zonas, el tipo de envío el flujo y el
                        | resultado la lectura de cabecera. Estos gráficos
                        | reparten **por la misma columna**, así que su pie
                        | salía con la frase palabra por palabra repetida.
                        */
                        REPARTIDAS_ARRIBA.has(key) ? undefined : (
                          pie({
                            /* El tramo del partido se lee por volumen: de un
                               cuarto de hora importa cuántos saques trae, no
                               qué porcentaje acaba en producción. */
                            metrica: key === "__tramo" ? "volumen" : "peligro",
                            dimension: chartTitle.toLowerCase(),
                            categoria: (row) => valorDe(row, key),
                          })
                        )
                      }
                    />
                  ))}
                </div>

                  </>
                )}

                {/*
                | Coding de nuestros saques de banda (03/12/2026, el analista: el coding
                | del ABP rival «con el propio», en todas las secciones de ABP del
                | partido): los clips de nuestra jornada (subcarpeta «… CASTILLA»).
                */}
                {!exporting && !enVisual && vista === "clips" && (
                  <div className="mt-5">
                    <CodingAbpRival equipo={null} lado="propio" carpetaInicial={isOffensive ? "SDB OF" : "SDB DEF"} />
                  </div>
                )}

                {(exporting || (!enVisual && vista === "lista")) && (
                <section className="mt-5 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                  {pie({
                    dimension: "rival",
                    categoria: (row) => valorDe(row, "Rival"),
                  })}

                  <div className="border-y border-white/10 px-5 py-4 md:px-6">
                    <h2 className="text-lg font-semibold">Registro de acciones</h2>
                    <p className="mt-1 text-sm text-slate-400">
                      {filtered.length > MAX_TABLA
                        ? `Mostrando las ${MAX_TABLA} primeras de ${filtered.length} acciones filtradas.`
                        : `${filtered.length} ${filtered.length === 1 ? "acción" : "acciones"} según los filtros aplicados.`}
                    </p>
                  </div>
                  {/* 03/12/2026 (el analista): todos los saques con vídeo, uno detrás de otro. */}
                  {!exporting && cortesSeguidos.length >= 2 && (
                    <div className="px-5 pt-3 md:px-6">
                      <ReproductorSeguido cortes={cortesSeguidos} />
                    </div>
                  )}
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1050px] text-left text-sm">
                      <thead className="bg-white/[0.03] text-xs uppercase tracking-wide text-slate-500">
                        <tr>
                          {tableColumns.map((label) => (
                            <th key={label} className="px-4 py-3 font-medium">
                              {label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {tableRows.map((row, index) => {
                          const resultado = parseResultado(read(row, "Resultado_Final"));

                          /* Cada celda categórica filtra por lo que lee el
                             desplegable de esa columna, no por lo que pinta. */
                          const celda = (
                            key: string,
                            contenido: ReactNode,
                            extra: { className?: string; style?: CSSProperties } = {},
                          ) => {
                            const valor = valorDe(row, key);

                            return (
                              <CeldaFiltro
                                valor={valor}
                                activo={filters[key] === valor}
                                onPulsar={() => alternar([[key, valor]])}
                                className={extra.className}
                                style={extra.style}
                              >
                                {contenido}
                              </CeldaFiltro>
                            );
                          };

                          return (
                            <tr key={`${read(row, "JORNADA")}-${index}`} className="text-slate-200">
                              {celda("JORNADA", parseJornada(read(row, "JORNADA")).corto)}
                              {celda("Rival", read(row, "Rival") || "")}
                              {/* El minuto filtra por su cuarto de hora: un
                                  filtro de un solo minuto no sirve de nada. */}
                              {celda(
                                "__tramo",
                                (() => {
                                  const minuto = parseMinuto(row);

                                  if (minuto.minuto != null) return `${minuto.minuto}'`;

                                  /* Sin minuto, al menos la parte. */
                                  return minuto.parte ? `${minuto.parte}ª` : "";
                                })(),
                                { className: "tabular-nums" },
                              )}
                              {(() => {
                                const marcador = parseMarcador(row);

                                return celda("__marcador", marcador.texto || "", {
                                  className: "tabular-nums",
                                  style: {
                                    /* Como texto, con `chipInk`: el oro de
                                       «empatando» sobre blanco no se leía. */
                                    color: marcador.estado
                                      ? chipInk(ESTADO_COLOR[marcador.estado])
                                      : undefined,
                                  },
                                });
                              })()}
                              {isOffensive ? celda("Sacador", read(row, "Sacador") || "") : null}
                              {celda("Perfil", sinHueco(valorDe(row, "Perfil")))}
                              {celda("Zona_Saque", read(row, "Zona_Saque") || "")}
                              {celda("Tipo_Envio", read(row, "Tipo_Envio") || "")}
                              {celda("Zona_Caida", sinHueco(direccionDe(row).label))}
                              {celda("Receptor", read(row, "Receptor") || "")}
                              {isOffensive ? (
                                <>
                                  {celda("Intencion", read(row, "Intencion") || "")}
                                  {celda("Rutina", read(row, "Rutina") || "")}
                                </>
                              ) : (
                                <>
                                  {celda("Defensa", read(row, "Defensa") || "")}
                                  {celda("Debilidad_Defensiva", read(row, "Debilidad_Defensiva") || "")}
                                </>
                              )}
                              {celda("Resultado_Final", sinHueco(resultado.label), {
                                className: "font-medium",
                                style: { color: resultInk(resultado.label) },
                              })}
                              <td className="px-4 py-2">
                                {(() => {
                                  const { accion, opta } = videoDeFila(row);
                                  return accion || opta ? <VerAccion video={accion?.video ?? opta?.video} hudl={accion?.hudl} opta={opta?.opta} que="el saque" /> : null;
                                })()}
                              </td>
                            </tr>
                          );
                        })}
                        {!tableRows.length ? (
                          <tr>
                            <td colSpan={tableColumns.length} className="px-4 py-10 text-center text-slate-500">
                              Aún no hay acciones que mostrar.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </section>
                )}

                {/* Opta (10/11/2026): los saques de banda de toda la categoría. Fuera del PDF; sólo se monta (y se pide) en su pestaña. */}
                {!exporting && !enVisual && vista === "opta" && <OptaBandaDia lado={isOffensive ? "favor" : "contra"} hoja={saquesHoja} />}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

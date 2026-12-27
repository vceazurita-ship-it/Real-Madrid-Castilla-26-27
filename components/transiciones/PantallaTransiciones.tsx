"use client";

/**
 * Laboratorio · Robos y transiciones, y su espejo: Pérdidas y transiciones
 * defensivas (11/10/2026).
 *
 * Una sola pantalla con dos modos:
 *
 * - **robos**: cada vez que el Castilla le quita el balón al rival de forma
 *   ACTIVA (entrada, interceptación o balón ganado por presión), qué es lo
 *   primero que hace con él —sale hacia delante o lo mueve en horizontal y
 *   hacia atrás— y en qué acaba la jugada que nace de ahí.
 * - **pérdidas**: cada vez que el Castilla pierde el balón en juego (pase que
 *   no llega, conducción cortada, duelo o control perdido), qué es lo primero
 *   que hace EL RIVAL con él y en qué acaba SU posesión: si nos llega al área
 *   o al remate, si se la queda, o si la recuperamos.
 *
 * Las dos salen del mismo sitio: el timeline de Hudl del partido, leído por
 * `scripts/partido/robos.cjs` y `scripts/partido/perdidas.cjs`, y recogido en
 * `lib/transiciones/datos.ts` por `scripts/transiciones-datos.mjs`. Los dos
 * primeros partidos (J2 y J3) se miraron imagen a imagen y sólo tienen robos.
 *
 * Todo lo que se pincha filtra (`components/faltas/FiltrosCruzados.tsx`, que
 * se comparte con faltas): un sector de la tarta, una barra, una leyenda, una
 * cifra, cualquier celda de la tabla. El partido y «quitar los dudosos» siguen
 * siendo los mandos de siempre; la barra de «Filtrando» los enseña junto con
 * lo pinchado y se quitan desde ahí igual.
 */

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ResponsiveConVistas } from "@/components/data/visual/ResponsiveConVistas";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUp,
  ArrowLeftRight,
  BarChart3,
  Clock,
  LayoutDashboard,
  List,
  Crosshair,
  Eye,
  Map as MapIcon,
  Target,
  Timer,
  Users,
  ClipboardList,
  Video,
  Shield,
  FileText,
} from "lucide-react";
import { useAhora, useCalendario } from "@/hooks/useCalendario";
import { proximoPartido } from "@/lib/castilla/calendario";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AbpHeader, Panel } from "@/components/abp/ui";
import { SelloDeFechas } from "@/components/data/SelloJornada";
import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { FrenteAlRival } from "@/components/analisis/FrenteAlRival";
import { ConmutadorVista, useVistaAnalisis } from "@/components/ui/VistaVisual";
import { PARTIDOS as PARTIDOS_ETIQUETADOS, type Accion, type Robo } from "@/lib/transiciones/datos";
import { usePartidosLaboratorio, zonaDeRobo } from "@/lib/transiciones/partidos-laboratorio";
import { enlaceOptaDe, esDeOpta } from "@/lib/opta-respaldo/tipos";
import { SelloOpta } from "@/components/opta-respaldo/SelloOpta";
import { nombreEquipo } from "@/lib/equipos";
import { ComoActualizar } from "@/components/transiciones/ComoActualizar";
import {
  ComparativaPartido,
  formatoPorcentaje,
  formatoPuntos,
  numeroCorto,
  mediaPorPartido,
  porcentajeAgregado,
  porcentajeDe,
  rangoDe,
  type MetricaComparada,
  UMBRAL_TENDENCIA_PARTIDOS,
} from "@/components/abp/ComparativaPartido";
import { VerAccion } from "@/components/video/VerAccion";
import { opcionesDeAccion, useMenuAccion } from "@/components/video/MenuAccion";
import { CampoZonas, dichoTercio, type PuntoCampo } from "@/components/campo/CampoZonas";
import { PorJugador, SinJugador, type ColumnaJugador } from "@/components/analisis/PorJugador";
import { CARRILES_CAMPO, ZONAS_CAMPO } from "@/components/faltas/CampoFaltas";
import { anterioresPorFecha, ultimoPorFecha } from "@/lib/abp/ultimo-partido";
import { ContrasteOpta, OptaLaboratorio } from "@/components/opta-partido/OptaLaboratorio";
import { partidoEnlazado, usePartidoDeLaUrl } from "@/lib/partido-enlazado";
import { Bloque, Delta, ESTADO, Heroe, InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import { IrA } from "@/components/transiciones/IrA";
import { BarraConMedia, ConclusionesCortas, DeltaCuenta } from "@/components/transiciones/piezas";
import { BarrasFrenteAMedia } from "@/components/analisis/BarrasFrenteAMedia";
import { enlaceConPartido, urlPostDelPartido } from "@/lib/post-partido";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import {
  BarraFiltros,
  Filtrable,
  TITULO_FILTRO,
  esPretemporada,
  estaActivo,
  hayFiltro,
  marcaPieza,
  marcaSvg,
  pasaFiltros,
  useFiltrosCruzados,
  type ChipFiltro,
  type Filtros,
} from "@/components/faltas/FiltrosCruzados";
import {
  Conclusiones,
  Explicativo,
  useTextosExplicativos, useTextosEntrenar } from "@/components/ui/textos-analisis";

export type ModoTransiciones = "robos" | "perdidas";

/* ------------------------------------------------------------------ */
/*  Colores y textos de cada modo                                      */
/* ------------------------------------------------------------------ */

const ORO = "#C8A96B";
const ACERO = "#66758A";
const VERDE = "#1B9E77";
const NARANJA = "#D95F02";

type Textos = {
  titulo: string;
  /** El nombre largo, en la entradilla (01/12/2026: el título es el de la pestaña del menú). */
  largo: string;
  /** «robos» / «pérdidas», y en singular. */
  unidad: string;
  unidadUna: string;
  /** «Ver el robo» / «Ver la pérdida» y el título de «Abrir en Hudl». */
  verQue: string;
  /** La serie de las barras que cuenta el total: «Robos» / «Pérdidas». */
  serieTotal: string;
  /** La serie de las que salen hacia delante (nuestras o suyas). */
  serieAdelante: string;
  /** Colores y nombres de la salida: en los robos, la nuestra; en las pérdidas, la del rival. */
  acciones: { clave: Accion; nombre: string; color: string }[];
  /** Las acciones que se marcan juntas como «Otro» en las barras. */
  otras: Accion[];
  /** Los desenlaces, de lo mejor a lo peor para nosotros. */
  desenlaces: { clave: string; nombre: string; color: string }[];
  /** Los que cuentan como «llegar»: remate o área. */
  cifras: {
    adelante: string;
    horizontal: string;
    duracion: string;
    llegan: (n: number, de: number) => string;
  };
  paneles: {
    accion: string;
    accionSub: string;
    zona: string;
    zonaAnalisis: string;
    desenlace: string;
    cuando: string;
    lista: string;
    listaSub: string;
    columnaTipo: string;
    rotuloSalida: string;
  };
  conclusiones: {
    adelante: (pct: string, n: number, de: number) => string;
    /** `juegan`: los de esa zona que se juegan con pase o conducción; `adelante`, los que salen hacia delante. */
    zona: (zona: string, n: number, total: number, adelante: number, juegan: number) => string;
    acaba: (llegan: number, pierden: number, de: number) => string;
    /** `media`: la de los otros partidos etiquetados (16/11/2026, ronda 18), para leer la cifra. */
    dura: (s: string, media?: { s: string; n: number; opta?: number } | null) => string;
  };
  dudosos: string;
  vacio: string;
  vacioFiltro: string;
  criterio: string;
};

const TEXTOS: Record<ModoTransiciones, Textos> = {
  robos: {
    titulo: "Robos",
    largo: "Robos y transiciones",
    unidad: "robos",
    unidadUna: "robo",
    verQue: "el robo",
    serieTotal: "Robos",
    serieAdelante: "Adelante",
    acciones: [
      { clave: "ADELANTE", nombre: "Adelante", color: VERDE },
      { clave: "HORIZONTAL_ATRAS", nombre: "Horizontal o atrás", color: NARANJA },
      { clave: "DESPEJE", nombre: "Despeje", color: ACERO },
      { clave: "PERDIDA", nombre: "Pérdida inmediata", color: "#8A6262" },
    ],
    otras: ["DESPEJE", "PERDIDA"],
    desenlaces: [
      { clave: "REMATE", nombre: "Remate", color: VERDE },
      { clave: "AREA", nombre: "Balón al área", color: "#4C9A7A" },
      { clave: "ULTIMO_TERCIO", nombre: "Último tercio", color: ORO },
      { clave: "FALTA_FAVOR", nombre: "Falta a favor", color: "#8FA0B8" },
      { clave: "POSESION", nombre: "Posesión larga", color: ACERO },
      { clave: "ATRAS_PORTERO", nombre: "Atrás al portero", color: "#5F6B7A" },
      { clave: "FUERA", nombre: "Sale por línea", color: "#7C6F9F" },
      { clave: "FALTA_CONTRA", nombre: "Falta nuestra", color: "#8A6262" },
      { clave: "PERDIDA", nombre: "La perdemos", color: NARANJA },
    ],
    cifras: {
      adelante: "Salen hacia delante",
      horizontal: "Horizontal o atrás",
      duracion: "Dura la transición",
      llegan: (n, de) => `${n} de ${de} llegan al área o al remate`,
    },
    paneles: {
      accion: "Qué hacemos con el balón robado",
      accionSub: "Lo primero que pasa después del robo",
      zona: "Dónde robamos y cómo salimos",
      zonaAnalisis:
        "Lo que hay que mirar aquí es el contraste entre la barra del último tercio y la de nuestro tercio: cuanto más arriba se roba, más se sale hacia delante.",
      desenlace: "En qué acaba la transición",
      cuando: "Cuándo robamos",
      lista: "Robo a robo",
      listaSub:
        "«Min.» es el del partido (y el de la táctica); «Vídeo», el del archivo, para ir directo a la jugada; «Jugada», el corte del vídeo de Hudl (5 s antes y 8 después) y el minuto para abrirlo allí. Pincha un valor y filtra la pantalla",
      columnaTipo: "Robo",
      rotuloSalida: "Salida",
    },
    conclusiones: {
      adelante: (pct, n, de) => `El ${pct} % sale hacia delante tras robar: ${n} de los ${de} que llegamos a jugar con pase o conducción.`,
      zona: (zona, n, total, adelante, juegan) =>
        `Donde más robamos es en ${dichoZona(zona)}: ${n} de ${total}. De esos ${n}, jugamos ${juegan} con pase o conducción y ${adelante} salen hacia delante.`,
      acaba: (llegan, pierden, de) =>
        `De ${de} con desenlace, ${pct(llegan, de)} % acaba en remate o área (${llegan} de ${de}) y ${pct(pierden, de)} % en pérdida (${pierden} de ${de}).`,
      dura: (s, media) =>
        media
          ? `La transición dura ${s} s de media; en los otros ${media.n} partidos${media.opta ? ` (${baseDeAnteriores(media.n, media.opta).slice(2)})` : " etiquetados"}, ${media.s} s (es estilo: ni mejor ni peor).`
          : `La transición dura ${s} s de media.`,
    },
    dudosos:
      "Los robos marcados con confianza baja son los que el etiquetado no puede defender fotograma a fotograma",
    vacio: "Todavía no hay robos de este partido.",
    vacioFiltro: "Ningún robo con este filtro.",
    criterio:
      "Cuenta como robo la recuperación activa: entrada, interceptación o balón ganado por presión directa, con el balón en juego. No cuentan los rechaces sin disputa, los despejes del rival, las paradas del portero, lo que nace de balón parado, los cambios de posesión por falta pitada ni el balón que el rival sólo toca sin controlarlo en medio de nuestra jugada: ahí la jugada sigue siendo la nuestra. La transición son los 15 segundos siguientes al robo: un remate, el área o el último tercio que llegan después ya son ataque posicional y la jugada cuenta como posesión. El criterio completo está en ANALISIS TRANSICIONES/MANUAL_ETIQUETADO.md.",
  },
  perdidas: {
    titulo: "Pérdidas",
    largo: "Pérdidas y transiciones defensivas",
    unidad: "pérdidas",
    unidadUna: "pérdida",
    verQue: "la pérdida",
    serieTotal: "Pérdidas",
    /* Igual que el nombre de la acción: la leyenda filtra por este texto y,
       con «Salen adelante», no casaba y no se podía pulsar (19/10/2026). */
    serieAdelante: "Salen hacia delante",
    /* Aquí la salida es la del rival: que salga hacia delante es lo malo. */
    acciones: [
      { clave: "ADELANTE", nombre: "Salen hacia delante", color: NARANJA },
      { clave: "HORIZONTAL_ATRAS", nombre: "Horizontal o atrás", color: VERDE },
      { clave: "DESPEJE", nombre: "Despejan", color: ACERO },
      /* 27/12/2026 (jueces, fútbol): era otro verde junto a «Horizontal o atrás» y no se distinguían en el campo; es la cifra de la alarma: oro, lo nuestro. */
      { clave: "RECUPERAMOS", nombre: "La recuperamos al momento", color: ORO },
    ],
    otras: ["DESPEJE", "RECUPERAMOS"],
    desenlaces: [
      { clave: "RECUPERAMOS", nombre: "La recuperamos", color: VERDE },
      { clave: "FALTA_CONTRA", nombre: "Nos hacen falta", color: "#4C9A7A" },
      { clave: "FUERA", nombre: "Sale por línea", color: "#7C6F9F" },
      { clave: "ATRAS_PORTERO", nombre: "Atrás a su portero", color: "#5F6B7A" },
      { clave: "POSESION", nombre: "Se quedan el balón", color: ACERO },
      { clave: "FALTA_FAVOR", nombre: "Falta nuestra", color: "#8A6262" },
      { clave: "ULTIMO_TERCIO", nombre: "Llegan al último tercio", color: ORO },
      { clave: "AREA", nombre: "Llegan a nuestra área", color: "#C8743B" },
      { clave: "REMATE", nombre: "Remate del rival", color: NARANJA },
    ],
    cifras: {
      adelante: "El rival sale hacia delante",
      horizontal: "Horizontal o atrás",
      duracion: "Dura su transición",
      llegan: (n, de) => `${n} de ${de} nos llegan al área o al remate`,
    },
    paneles: {
      accion: "Qué hace el rival con el balón perdido",
      accionSub: "Lo primero que pasa después de nuestra pérdida",
      zona: "Dónde perdemos y cómo salen",
      zonaAnalisis:
        "Lo que hay que mirar aquí es la barra de nuestro tercio: una pérdida ahí es la que más fácil acaba en remate, y cuántas salen hacia delante dice cómo reaccionamos a la pérdida.",
      desenlace: "En qué acaba su transición",
      cuando: "Cuándo perdemos",
      lista: "Pérdida a pérdida",
      listaSub:
        "«Min.» es el del partido (y el de la táctica); «Vídeo», el del archivo, para ir directo a la jugada; «Jugada», el corte del vídeo de Hudl (5 s antes y 8 después) y el minuto para abrirlo allí. «Su salida» es lo primero que hace el rival. Pincha un valor y filtra la pantalla",
      columnaTipo: "Pérdida",
      rotuloSalida: "Su salida",
    },
    conclusiones: {
      adelante: (pct, n, de) => `El rival sale hacia delante en el ${pct} % de las pérdidas que llega a jugar (${n} de ${de}).`,
      zona: (zona, n, total, adelante, juegan) =>
        /* 30/10/2026: dos frases, una cifra cada una (marketing: mezclaba tres). */
        `Donde más perdemos es en ${dichoZona(zona)}: ${n} de ${total}. De esas ${n}, el rival juega ${juegan} con pase o conducción y sale hacia delante en ${adelante}.`,
      acaba: (llegan, pierden, de) =>
        `De ${de} con desenlace, ${pct(llegan, de)} % nos llegan al área o al remate (${llegan} de ${de}) y ${pct(pierden, de)} % las recuperamos al momento, en esa misma transición (${pierden} de ${de}).`,
      dura: (s, media) =>
        media
          ? `Su transición dura ${s} s de media; en los otros ${media.n} partidos${media.opta ? ` (${baseDeAnteriores(media.n, media.opta).slice(2)})` : " etiquetados"}, ${media.s} s (cuanto más corta, antes la cortamos).`
          : `Su transición dura ${s} s de media.`,
    },
    dudosos:
      "Las pérdidas marcadas con confianza media son las que Wyscout no clasifica como pase, conducción o duelo",
    vacio: "Todavía no hay pérdidas de este partido.",
    vacioFiltro: "Ninguna pérdida con este filtro.",
    criterio:
      "Cuenta como pérdida un balón que teníamos y pasa a ser del rival, con el balón en juego: pase que no llega, conducción o regate cortados, control o duelo perdido con la jugada en nuestras manos. No cuentan los remates y sus rechaces, los despejes, las intercepciones y los cabezazos que no llegamos a controlar en su jugada, los balones parados que se pierden en el propio saque, las jugadas con falta pitada ni el balón que el rival sólo toca sin controlarlo y seguimos teniendo. La salida y el desenlace son del rival: lo primero que hace con el balón y en qué acaba su transición, los 15 segundos siguientes. Es el espejo del criterio de robo de ANALISIS TRANSICIONES/MANUAL_ETIQUETADO.md.",
  },
};

const ZONAS = ["campo propio", "medio campo", "campo rival"] as const;
const CARRILES = ["izquierda", "centro", "derecha"] as const;

/*
| El campo dibujado habla de «nuestro campo»; el etiquetado, de «campo
| propio». Robos y pérdidas son siempre acciones del Castilla, así que el
| tercio y el carril ya están en el sentido del campo de verdad (el Castilla
| ataca hacia la derecha) y sólo cambia el nombre del primer tercio.
*/
const ZONA_EN_CAMPO: Record<string, string> = {
  "campo propio": "nuestro campo",
  "medio campo": "medio campo",
  "campo rival": "campo rival",
};
/*
| 27/12/2026 (jueces, fútbol): las zonas son tercios. «Campo rival» se lee como
| toda la mitad contraria y los «2 de 58 robos en campo rival» son del último
| tercio. Lo que se escribe (tarjetas, conclusiones, barras, filtros) es el
| tercio; el dato guarda su clave de siempre.
*/
const ZONA_DICHA: Record<string, string> = {
  "campo propio": "nuestro tercio",
  "medio campo": "medio campo",
  "campo rival": "último tercio",
};
const dichoZona = (z: string) => ZONA_DICHA[z] ?? z;
const DichoZona = (z: string) => {
  const d = dichoZona(z);
  return d.charAt(0).toUpperCase() + d.slice(1);
};
const ZONA_DEL_CAMPO: Record<string, string> = Object.fromEntries(
  Object.entries(ZONA_EN_CAMPO).map(([interna, campo]) => [campo, interna]),
);

/** El id de una fila en pantalla: el que ya usa la tabla. */
const idDe = (r: { partido: string; seg: number }) => `${r.partido}-${r.seg}`;

/* ------------------------------------------------------------------ */
/*  Utilidades                                                         */
/* ------------------------------------------------------------------ */

/** «, 10 del vídeo y 1 de Opta» (o «, del vídeo etiquetado»): con qué partidos se compara. */
function baseDeAnteriores(n: number, opta: number): string {
  if (!n) return "";
  if (!opta) return ", del vídeo etiquetado";
  if (opta === n) return ", de Opta";
  return `, ${n - opta} del vídeo y ${opta} de Opta`;
}

function reloj(segundos: number) {
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${m}'${String(s).padStart(2, "0")}"`;
}

const zonaDe = (r: Robo) => zonaDeRobo(r);

/* 07/11/2026: con un decimal, igual que la tabla de la comparativa (5,7 %, no 6 %). */
function pct(parte: number, total: number): string {
  if (!total) return "0";
  return numeroCorto((parte / total) * 100);
}

/** 8.43 → "8,4". */
const decimal = (n: number) =>
  n.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Un robo (o una pérdida) con su partido pegado, que es lo que se cuenta en pantalla. */
type RoboVisto = Robo & { partido: string; jornada: string; rival: string; hudlUrl?: string };

/*
| El detalle de los bloques nuevos empieza por el minuto y sigue con quién:
| «45+1'56" (táctica 47:48) · Interceptación de Mario Rivas en medio campo…»
| (o «Pase perdido de Diego Aguado en medio campo…»). Los bloques viejos son
| texto libre y no traen ni lo uno ni lo otro: ahí se devuelve vacío, y la
| tabla pone «—».
*/
const PARTES_DETALLE = /^(\d+(?:\+\d+)?'\d{1,2}"(?:\s*\([^)]*\))?)\s+·\s+([\s\S]*)$/;
const QUIEN_ROBA = /^(.+?)\s+de\s+(.+?)\s+en\s+(?:campo|medio)\b/;

/** El minuto del partido, sacado del principio del detalle. */
function minutoDe(r: Robo) {
  return PARTES_DETALLE.exec(r.detalle ?? "")?.[1] ?? "";
}

/** El detalle sin el minuto delante, que ya tiene su columna. */
function textoDe(r: Robo) {
  return PARTES_DETALLE.exec(r.detalle ?? "")?.[2] ?? r.detalle ?? "";
}

/** «Interceptación», «Duelo ganado», «Pase perdido»… (sólo en los bloques nuevos). */
function tipoDe(r: Robo) {
  const m = PARTES_DETALLE.exec(r.detalle ?? "");
  return m ? (QUIEN_ROBA.exec(m[2])?.[1] ?? "") : "";
}

/*
| Quién roba o quién pierde. Desde el 19/10/2026 viene en su propio campo
| (`jugador`, de la sesión por jugador de Hudl); si no, del detalle de los
| bloques de Hudl. Los partidos mirados a ojo (J2, J3) no lo tienen.
*/
function jugadorDe(r: Robo) {
  if (r.jugador) return r.jugador;
  const m = PARTES_DETALLE.exec(r.detalle ?? "");
  return m ? (QUIEN_ROBA.exec(m[2])?.[2] ?? "") : "";
}

const TRAMOS = [0, 15, 30, 45, 60, 75, 90];
const nombreTramo = (ini: number) => (ini >= 90 ? "90'+" : `${ini}'-${ini + 15}'`);

/*
| El minuto del partido, en minutos con decimales, leído del detalle.
|
| El descuento cuenta en el último tramo de su parte: «45+1'56"» es del
| 30'-45' y «90+4'37"» del 75'-90'. Ojo: un «45'31"» sin «+» ya es de la
| segunda parte (el reloj sigue desde 45). Los bloques viejos no traen
| minuto: ahí se devuelve null.
*/
const MINUTO = /^(\d+)(?:\+(\d+))?'(\d{1,2})"/;

function minutoPartido(r: Robo) {
  const m = MINUTO.exec(r.detalle ?? "");

  if (!m) return null;

  const base = Number(m[1]);

  if (m[2] !== undefined) return base - 0.5;

  return base + Number(m[3]) / 60;
}

/*
| El tramo de quince minutos en que cae la acción: por el minuto del partido
| cuando se sabe, y si no (bloques viejos) por el minuto del vídeo.
*/
const tramoDe = (r: Robo) => {
  const minuto = minutoPartido(r) ?? r.seg / 60;

  return nombreTramo(Math.min(90, Math.floor(minuto / 15) * 15));
};

/** Cómo se lee cada dimensión pinchable de una fila. */
const LECTORES: Record<string, (r: RoboVisto) => string> = {
  zona: zonaDe,
  carril: (r) => r.carril,
  accion: (r) => r.accion,
  desenlace: (r) => r.desenlace,
  confianza: (r) => r.confianza,
  tramo: tramoDe,
  jugador: jugadorDe,
  tipo: tipoDe,
};

const HAY_PRETEMPORADA = PARTIDOS_ETIQUETADOS.some((p) => esPretemporada(p.jornada));

/* ------------------------------------------------------------------ */
/*  Por jugador (19/10/2026)                                           */
/* ------------------------------------------------------------------ */

const llegaAlArea = (r: Robo) => r.desenlace === "REMATE" || r.desenlace === "AREA";
const seJuega = (r: Robo) => r.accion === "ADELANTE" || r.accion === "HORIZONTAL_ATRAS";
const conDesenlaceAnotado = (r: Robo) => Boolean(r.desenlace);

/*
| Lo que pregunta un entrenador de cada jugador: cuántas, dónde y qué sale
| después. En los robos, lo bueno es salir hacia delante y llegar; en las
| pérdidas, lo caro es que el rival nos llegue al área o al remate.
*/
const COLUMNAS_JUGADOR: Record<ModoTransiciones, ColumnaJugador<RoboVisto>[]> = {
  robos: [
    { tipo: "zonas", clave: "donde", rotulo: "Dónde roba", explica: "Tercio y carril de cada robo, con el Castilla atacando hacia la derecha" },
    { clave: "rival", rotulo: "En el último tercio", explica: "Robos en el último tercio: la presión alta que funciona", cumple: (r) => zonaDe(r) === "campo rival", color: VERDE },
    { clave: "adelante", rotulo: "Salen adelante", explica: "Lo primero tras el robo es un pase o una conducción hacia delante; el % es sobre los que se juegan con pase o conducción", cumple: (r) => r.accion === "ADELANTE", sobre: seJuega, color: VERDE },
    { clave: "llegan", rotulo: "Remate o área", explica: "La posesión que nace del robo acaba en remate o con el balón en el área rival", cumple: llegaAlArea, sobre: conDesenlaceAnotado, color: VERDE },
    { clave: "remate", rotulo: "Remate", explica: "Acaban en remate", cumple: (r) => r.desenlace === "REMATE", sobre: null, color: VERDE },
    { clave: "pierde", rotulo: "Perdida al momento", explica: "La perdemos sin llegar a jugarla", cumple: (r) => r.accion === "PERDIDA", color: NARANJA },
  ],
  perdidas: [
    { tipo: "zonas", clave: "donde", rotulo: "Dónde pierde", explica: "Tercio y carril de cada pérdida, con el Castilla atacando hacia la derecha" },
    { clave: "propio", rotulo: "En nuestro tercio", explica: "Pérdidas en nuestro primer tercio: las que más peligro traen", cumple: (r) => zonaDe(r) === "campo propio", color: NARANJA },
    { clave: "caras", rotulo: "Caras", explica: "Pérdidas caras: la posesión del rival acaba en remate o en nuestra área; el % es sobre las que tienen desenlace anotado", cumple: llegaAlArea, sobre: conDesenlaceAnotado, color: NARANJA },
    { clave: "remate", rotulo: "Remate rival", explica: "Acaban en remate del rival", cumple: (r) => r.desenlace === "REMATE", sobre: null, color: NARANJA },
    { clave: "adelante", rotulo: "Salen adelante", explica: "El rival sale hacia delante con pase o conducción; el % es sobre las que llega a jugar", cumple: (r) => r.accion === "ADELANTE", sobre: seJuega, color: NARANJA },
    { clave: "recuperamos", rotulo: "Recuperada", explica: "La volvemos a recuperar antes de que nos llegue", cumple: (r) => r.accion === "RECUPERAMOS" || r.desenlace === "RECUPERAMOS", color: VERDE },
  ],
};

/** El sitio de una fila en el campo de verdad, como lo dibuja el campo. */
const sitioDe = (r: RoboVisto) => ({ zona: ZONA_EN_CAMPO[zonaDe(r)] ?? "", carril: r.carril });
const partidoDeFila = (r: RoboVisto) => r.partido;

/* ------------------------------------------------------------------ */
/*  Piezas sueltas                                                     */
/* ------------------------------------------------------------------ */

function Cifra({
  valor,
  rotulo,
  pie,
  /* El oro como texto baja de luz en modo día (2,25 de contraste con el dorado claro). */
  color = "var(--rmcf-gold-ink)",
  icono: Icono,
  onClick,
  activo = false,
  atenuado = false,
}: {
  valor: string;
  rotulo: string;
  pie?: string;
  color?: string;
  icono?: React.ComponentType<{ size?: number; className?: string }>;
  /** Si se da, la cifra se pincha y filtra por lo que cuenta. */
  onClick?: () => void;
  activo?: boolean;
  atenuado?: boolean;
}) {
  const dentro = (
    <>
      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">
        {Icono && <Icono size={13} />}
        {rotulo}
      </span>

      <span className="mt-2 block text-3xl font-semibold tabular-nums" style={{ color }}>
        {valor}
      </span>

      {pie && <span className="mt-1 block text-xs text-white/40">{pie}</span>}
    </>
  );

  if (!onClick) {
    return <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">{dentro}</div>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      title={TITULO_FILTRO}
      style={marcaPieza(activo, atenuado)}
      className="block w-full cursor-pointer rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left transition hover:opacity-100"
    >
      {dentro}
    </button>
  );
}

type PistaProps = {
  active?: boolean;
  label?: string | number;
  payload?: { name?: string | number; value?: string | number; color?: string }[];
};

function Pista({ active, payload, label }: PistaProps) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-xl border border-white/10 bg-[#141A22] p-3 shadow-2xl">
      {label !== undefined && (
        <p className="mb-1.5 text-sm font-semibold text-white">{label}</p>
      )}

      {payload.map((p, i) => (
        <p key={i} className="text-xs" style={{ color: p.color ?? "#CBD5E1" }}>
          {p.name}: <span className="font-semibold">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Pantalla                                                           */
/* ------------------------------------------------------------------ */

const VISTAS = ["resumen", "campo", "detalle", "jugadores", "lista"] as const;

/** «0-1 Pedro Ortiz (min 13): pase de… Hudl 772-776…» → «0-1 Pedro Ortiz (min 13)». */
function textoGolCorto(texto: string) {
  const corte = texto.indexOf(":");

  return (corte > 0 ? texto.slice(0, corte) : texto.split(".")[0]).trim();
}

export function PantallaTransiciones({ modo }: { modo: ModoTransiciones }) {
  /* 13/12/2026: la tarea y «Llevarla al microciclo», sólo con «Qué entrenar» encendido en Ajustes. */
  const verEntrenar = useTextosEntrenar();
  const T = TEXTOS[modo];
  /* 17/11/2026 (ronda 19): el próximo rival, para ver a un toque cómo le marcan o cómo marca. */
  const { partidos: calendarioLab } = useCalendario();
  const relojLab = useAhora();
  /* 21/11/2026: el próximo con la regla de la portada (`proximoPartido`, hora de Madrid y 2,5 h de gracia), no «el primero sin marcador». */
  const proximoRivalLab = useMemo(
    () => nombreEquipo(proximoPartido(calendarioLab, relojLab)?.rival ?? ""),
    [calendarioLab, relojLab],
  );

  const COLOR_ACCION = useMemo(
    () => Object.fromEntries(T.acciones.map((a) => [a.clave, a.color])) as Record<string, string>,
    [T],
  );
  const NOMBRE_ACCION = useMemo(
    () => Object.fromEntries(T.acciones.map((a) => [a.clave, a.nombre])) as Record<string, string>,
    [T],
  );
  const DESENLACES = T.desenlaces;

  /**
   * Las series de las gráficas de barras, en acciones. «Otro» son dos: el
   * despeje y la pérdida inmediata (o la recuperación inmediata), y se marcan
   * y se sueltan juntas.
   */
  const ACCIONES_SERIE = useMemo<Record<string, Accion[]>>(
    () => ({
      [NOMBRE_ACCION.ADELANTE]: ["ADELANTE"],
      [NOMBRE_ACCION.HORIZONTAL_ATRAS]: ["HORIZONTAL_ATRAS"],
      Otro: T.otras,
    }),
    [NOMBRE_ACCION, T],
  );

  const ROTULO: Record<string, string> = {
    zona: "Zona",
    carril: "Carril",
    accion: T.paneles.rotuloSalida,
    desenlace: "Acaba en",
    confianza: "Fiabilidad",
    tramo: "Tramo",
    jugador: "Jugador",
    tipo: T.paneles.columnaTipo,
  };

  /** Lo que se lee en la barra de «Filtrando» para cada valor. */
  const nombreValor = (dimension: string, valor: string) => {
    if (dimension === "accion") return NOMBRE_ACCION[valor] ?? valor;
    if (dimension === "desenlace") return DESENLACES.find((d) => d.clave === valor)?.nombre ?? valor;
    if (dimension === "zona") return dichoZona(valor);
    return valor;
  };

  /** ¿Está marcada la serie entera? */
  const serieActiva = (filtros: Filtros, serie: string) =>
    (ACCIONES_SERIE[serie] ?? []).length > 0 &&
    (ACCIONES_SERIE[serie] ?? []).every((a) => estaActivo(filtros, "accion", a));

  const explicativos = useTextosExplicativos();

  /* Cuatro vistas en vez de un único scroll: el resumen, el campo, el detalle y la lista. */
  const [vista, setVista] = usePestanaUrl("vista", VISTAS, "resumen");
  /*
  | VISUAL / DETALLE (16/11/2026, petición del analista). En «Visual» (lo que se
  | abre) la pantalla es lo que pide trabajo, las conclusiones y el campo con
  | cada robo o pérdida en su sitio, con su conclusión en el título;
  | «Detalle» es la pantalla de siempre, con sus cinco pestañas.
  */
  const [vistaPantalla, setVistaPantalla] = useVistaAnalisis(modo === "robos" ? "laboratorio-transiciones" : "laboratorio-perdidas");
  const enVisual = vistaPantalla === "visual";
  /*
  | Se abre en el último partido analizado, no en «todos»: lo que se quiere
  | mirar el lunes es lo del domingo. «Todos los partidos» sigue a un toque.
  */
  /*
  | 10/11/2026: con `?fecha=&rival=` (lo manda «Post del partido» de Data
  | análisis) se abre en ese partido. Lo que se elija después manda.
  */
  /*
  | RESPALDO DE OPTA (17/11/2026): el partido que aún no está etiquetado en
  | Hudl (ni robos ni pérdidas de ese modo) sale del evento a evento de Opta,
  | con el sello «Desde Opta». Lo etiquetado manda: en cuanto se etiqueta,
  | Opta deja de entrar (lib/opta-respaldo/etiquetado.ts).
  */
  /* 17/11/2026 (ronda 21): la cuenta, compartida con «Post del partido» de Análisis de datos (lib/transiciones/partidos-laboratorio.ts). */
  const { partidos: PARTIDOS } = usePartidosLaboratorio(modo);

  const enlace = usePartidoDeLaUrl();
  const enlazado = partidoEnlazado(PARTIDOS, enlace.fecha, enlace.rival)?.id ?? null;
  const [quienSuelto, setQuien] = useState<string | null>(null);
  /* Derivado y no fijado al montar: cuando llega Opta, el último partido puede ser el suyo. */
  const quienDefecto =
    ultimoPorFecha(
      PARTIDOS.filter((p) => (modo === "robos" ? p.robos : p.perdidas ?? []).length > 0 && !esPretemporada(p.jornada)),
    )?.id ?? "todos";
  const quienElegido = quienSuelto ?? enlazado ?? quienDefecto;
  /** La fila encendida, compartida entre el campo y la tabla. */
  const [resaltado, setResaltado] = useState<string | null>(null);
  /* El menú de cada punto del campo: su vídeo, Hudl y su fila (04/11/2026). */
  const { abre: abreMenu, menu: menuAccion } = useMenuAccion();
  const [porcentajes, setPorcentajes] = useState(false);
  const [conDudosos, setConDudosos] = useState(true);
  /* Lo dudoso no es lo mismo en los dos modos (19/10/2026): en robos es la
     confianza baja, pero en pérdidas —donde no hay ninguna baja— es la media,
     como dice su texto. Con «baja» fijo, «Quitar los dudosos» en pérdidas no
     quitaba nada. */
  const DUDOSA = modo === "robos" ? "baja" : "media";
  /*
  | La pretemporada, fuera salvo que se pida: los amistosos no se leen igual
  | que la liga. Hoy no hay ninguno en los datos y el mando ni sale.
  */
  const [conPretemporada, setConPretemporada] = useState(false);

  /** Lo que se ha pinchado en gráficas, cifras y tabla. */
  const { filtros, alterna, alternaVarios, quita, limpia } = useFiltrosCruzados();

  /*
  | Los partidos, con las filas del modo en «robos»: así todo lo de abajo
  | cuenta robos o pérdidas sin saber cuál de los dos es.
  */
  const todos = useMemo(
    () => PARTIDOS.map((p) => (modo === "robos" ? p : { ...p, robos: p.perdidas ?? [] })),
    [PARTIDOS, modo],
  );

  const partidos = useMemo(
    () =>
      todos.filter(
        (p) =>
          (p.robos.length > 0 || (modo === "robos" && p.bloquesCerrados > 0)) &&
          (conPretemporada || !esPretemporada(p.jornada)),
      ),
    [todos, modo, conPretemporada],
  );

  const quien = partidos.some((p) => p.id === quienElegido) ? quienElegido : "todos";

  /* 30/10/2026: para el sello «Datos hasta la J·» y para decir dónde empieza. */
  const fechasConDato = useMemo(() => partidos.filter((p) => p.robos.length > 0).map((p) => p.fecha), [partidos]);
  const partidosLiga = useMemo(() => partidos.filter((p) => !esPretemporada(p.jornada)).length, [partidos]);

  const primeraConDato = useMemo(
    () => [...partidos].filter((p) => !esPretemporada(p.jornada)).sort((a, b) => a.fecha.localeCompare(b.fecha))[0]?.jornada ?? "",
    [partidos],
  );

  const elegidos = useMemo(
    () => (quien === "todos" ? partidos : partidos.filter((p) => p.id === quien)),
    [partidos, quien],
  );

  const unPartido = quien !== "todos";

  /** Pinchar un partido en la tabla: se queda con él, o vuelve a todos. */
  const alternaPartido = (id: string) => setQuien(quien === id ? "todos" : id);

  /*
  | Cuál se va a actualizar: el que se esté mirando, o el último. Se mira la
  | lista ENTERA: el partido recién dado de alta es justo el que hay que preparar.
  */
  const paraActualizar = useMemo(
    () => (quien === "todos" ? todos[todos.length - 1] : todos.find((p) => p.id === quien)),
    [todos, quien],
  );

  /** Las filas de los partidos elegidos, antes de lo pinchado. */
  const base = useMemo<RoboVisto[]>(() => {
    const lista = elegidos.flatMap((p) =>
      p.robos.map((r) => ({ ...r, partido: p.id, jornada: p.jornada, rival: p.rival, hudlUrl: p.hudlUrl })),
    );
    return conDudosos ? lista : lista.filter((r) => r.confianza !== DUDOSA);
  }, [elegidos, conDudosos, DUDOSA]);

  /*
  | Con todo lo pinchado menos `excepto`. Cada gráfica se pinta sin su propio
  | filtro: la de zonas sigue enseñando las tres con la elegida marcada.
  */
  const filtrados = (excepto: string[] = []) =>
    base.filter((r) => pasaFiltros(r, filtros, LECTORES, excepto));

  /** Las filas que se están contando ahora mismo, ya filtradas. */
  const robos = useMemo(
    () => base.filter((r) => pasaFiltros(r, filtros, LECTORES)),
    [base, filtros],
  );

  /* La columna del vídeo sólo sale si alguna jugada tiene su corte o su minuto en Hudl (J2 no tiene). */
  const conVideo = robos.some((r) => r.video || (r.hudlUrl && r.hudl != null) || esDeOpta(r));

  /** La barra de «Filtrando»: partido, dudosos y todo lo pinchado. */
  const partidoElegido = partidos.find((p) => p.id === quien);
  /* 17/11/2026 (ronda 20): de dónde sale lo que se ve, dicho en cada rótulo. */
  const algunoOpta = partidos.some((p) => p.robos.some(esDeOpta));
  const elegidoDeOpta = Boolean(partidoElegido?.robos.some(esDeOpta));
  const fuenteVista = elegidoDeOpta ? "Opta" : unPartido || !elegidos.some((p) => p.robos.some(esDeOpta)) ? "Vídeo etiquetado" : "Vídeo etiquetado y Opta";
  const chips: ChipFiltro[] = [
    ...(partidoElegido
      ? [
          {
            clave: "partido",
            rotulo: "Partido",
            valor: `${partidoElegido.jornada} · ${nombreEquipo(partidoElegido.rival)}`,
            onQuitar: () => setQuien("todos"),
          },
        ]
      : []),
    ...(conDudosos
      ? []
      : [
          {
            clave: "dudosos",
            rotulo: "Fiabilidad",
            valor: "sin los dudosos",
            onQuitar: () => setConDudosos(true),
          },
        ]),
    ...Object.entries(filtros).flatMap(([dimension, valores]) =>
      valores.map((valor) => ({
        clave: `${dimension}|${valor}`,
        rotulo: ROTULO[dimension] ?? dimension,
        valor: nombreValor(dimension, valor),
        onQuitar: () => quita(dimension, valor),
      })),
    ),
  ];

  const chipsVisibles =
    chips.length === 1 && chips[0].clave === "partido" && robos.length === base.length ? [] : chips;

  const quitaTodo = () => {
    limpia();
    setQuien("todos");
    setConDudosos(true);
  };

  /** Una celda pinchable de la tabla. */
  const celda = (dimension: string, valor: string, texto: React.ReactNode = valor) =>
    valor ? (
      <Filtrable
        activo={estaActivo(filtros, dimension, valor)}
        onClick={() => alterna(dimension, valor)}
      >
        {texto}
      </Filtrable>
    ) : (
      null
    );

  /** Marcar o soltar una serie de barras (una o dos acciones). */
  const alternaSerie = (serie: string) =>
    alternaVarios((ACCIONES_SERIE[serie] ?? []).map((a) => ["accion", a]));

  const cobertura = useMemo(() => {
    const cerrados = elegidos.reduce((a, p) => a + p.bloquesCerrados, 0);
    const totales = elegidos.reduce((a, p) => a + p.bloquesTotales, 0);
    const minutosVideo = Math.round(
      elegidos.reduce((a, p) => a + p.segundosVideo, 0) / 60,
    );
    const minutosVistos = Math.round(
      elegidos.reduce((a, p) => a + p.segundosRevisados, 0) / 60,
    );
    return {
      cerrados,
      totales,
      minutosVideo,
      minutosVistos,
      completo: cerrados === totales && totales > 0,
    };
  }, [elegidos]);

  /* --- reparto de la salida (sin su propio filtro) --- */
  const paraAccion = filtrados(["accion"]);
  const porAccion = T.acciones
    .map((a) => ({
      clave: a.clave,
      nombre: a.nombre,
      valor: paraAccion.filter((r) => r.accion === a.clave).length,
      color: a.color,
    }))
    .filter((d) => d.valor > 0);

  /* Los que sí llegan a pase o conducción: la comparación que importa. */
  const jugados = paraAccion.filter(
    (r) => r.accion === "ADELANTE" || r.accion === "HORIZONTAL_ATRAS",
  );
  const adelante = jugados.filter((r) => r.accion === "ADELANTE").length;

  const nombreAdelante = NOMBRE_ACCION.ADELANTE;
  const nombreHorizontal = NOMBRE_ACCION.HORIZONTAL_ATRAS;

  /* --- por zona: sin el filtro de zona ni el de salida, que son sus ejes --- */
  const paraZona = filtrados(["zona", "accion"]);
  const porZona = ZONAS.map((z) => {
    const dentro = paraZona.filter((r) => zonaDe(r) === z);
    const ade = dentro.filter((r) => r.accion === "ADELANTE").length;
    const hor = dentro.filter((r) => r.accion === "HORIZONTAL_ATRAS").length;
    const otro = dentro.length - ade - hor;
    const sobre = dentro.length || 1;
    return {
      clave: z,
      zona: DichoZona(z),
      total: dentro.length,
      [nombreAdelante]: porcentajes ? Math.round((ade / sobre) * 100) : ade,
      [nombreHorizontal]: porcentajes ? Math.round((hor / sobre) * 100) : hor,
      Otro: porcentajes ? Math.round((otro / sobre) * 100) : otro,
    } as Record<string, string | number>;
  });

  /* --- por carril (sin su propio filtro) --- */
  const paraCarril = filtrados(["carril"]);
  const porCarril = CARRILES.map((c) => {
    const dentro = paraCarril.filter((r) => r.carril === c);
    return {
      clave: c,
      carril: c[0].toUpperCase() + c.slice(1),
      [T.serieTotal]: dentro.length,
      [T.serieAdelante]: dentro.filter((r) => r.accion === "ADELANTE").length,
    } as Record<string, string | number>;
  });

  /* --- desenlaces (la gráfica, sin su propio filtro; las cifras, con todo) --- */
  const conDesenlace = robos.filter((r) => r.desenlace);
  const paraDesenlace = filtrados(["desenlace"]).filter((r) => r.desenlace);
  const porDesenlace = DESENLACES.map((d) => ({
    clave: d.clave,
    nombre: d.nombre,
    color: d.color,
    valor: paraDesenlace.filter((r) => r.desenlace === d.clave).length,
  })).filter((d) => d.valor > 0);

  /* --- cuándo (sin su propio filtro) --- */
  const paraTramo = filtrados(["tramo"]);
  const porTramo = TRAMOS.filter(
    (ini) => ini < 90 || paraTramo.some((r) => tramoDe(r) === nombreTramo(ini)),
  ).map((ini) => {
    const dentro = paraTramo.filter((r) => tramoDe(r) === nombreTramo(ini));
    return {
      clave: nombreTramo(ini),
      tramo: nombreTramo(ini),
      [T.serieTotal]: dentro.length,
      [T.serieAdelante]: dentro.filter((r) => r.accion === "ADELANTE").length,
    } as Record<string, string | number>;
  });

  /** ¿Está elegida esta barra apilada de zonas? Zona y salida a la vez. */
  const hayZonaOSalida = hayFiltro(filtros, "zona") || hayFiltro(filtros, "accion");
  const segmentoActivo = (zona: string, serie: string) =>
    hayZonaOSalida &&
    (!hayFiltro(filtros, "zona") || estaActivo(filtros, "zona", zona)) &&
    (!hayFiltro(filtros, "accion") || serieActiva(filtros, serie));

  /** Pinchar un trozo de barra apilada: su zona y su salida juntas. */
  const alternaSegmento = (zona: string, serie: string) =>
    alternaVarios([
      ["zona", zona],
      ...(ACCIONES_SERIE[serie] ?? []).map((a): [string, string] => ["accion", a]),
    ]);

  /** La leyenda de una gráfica de series, pinchable y con la marcada en oro. */
  const leyenda = (v: string) => {
    const pinchable = Boolean(ACCIONES_SERIE[v]);
    const activa = pinchable && serieActiva(filtros, v);
    return (
      <span
        className="text-xs text-white/60"
        title={pinchable ? TITULO_FILTRO : undefined}
        style={
          pinchable
            ? { ...marcaPieza(activa, hayFiltro(filtros, "accion")), cursor: "pointer", borderRadius: 4, padding: "0 2px" }
            : undefined
        }
      >
        {v}
      </span>
    );
  };

  /** Lo que llega del clic de una leyenda de recharts: el nombre de la serie. */
  const pinchaLeyenda = (dato: { value?: unknown; dataKey?: unknown }) => {
    const serie = String(dato.dataKey ?? dato.value ?? "");
    if (ACCIONES_SERIE[serie]) alternaSerie(serie);
  };

  const duraciones = conDesenlace
    .map((r) => r.duracion)
    .filter((d): d is number => typeof d === "number");
  const duracionMedia = duraciones.length
    ? decimal(duraciones.reduce((a, b) => a + b, 0) / duraciones.length)
    : "";

  const llegadas = conDesenlace.filter(
    (r) => r.desenlace === "REMATE" || r.desenlace === "AREA",
  ).length;

  /* ------------------------------------------------------------------ */
  /*  Este partido frente a la media de los anteriores                   */
  /* ------------------------------------------------------------------ */

  /*
  | Se compara el partido que se está mirando (o el último, si se miran
  | todos) con la media por partido de los que se jugaron antes, con los
  | mismos filtros que lo de abajo: dudosos fuera si están fuera, y lo
  | pinchado en las gráficas también.
  */
  const comparado = useMemo(
    () => partidos.find((p) => p.id === quien) ?? ultimoPorFecha(partidos),
    [partidos, quien],
  );

  const comparativa = useMemo(() => {
    if (!comparado) return null;

    const filasDe = (p: (typeof partidos)[number]): RoboVisto[] =>
      p.robos
        .map((r) => ({ ...r, partido: p.id, jornada: p.jornada, rival: p.rival }))
        .filter((r) => conDudosos || r.confianza !== DUDOSA)
        .filter((r) => pasaFiltros(r, filtros, LECTORES));

    const actuales = filasDe(comparado);
    const partidosAnteriores = anterioresPorFecha(partidos, comparado);
    const anteriores = partidosAnteriores.map(filasDe);
    /* 17/11/2026 (ronda 20): cuántos de los anteriores salen de Opta, para decir con qué se compara. */
    const anterioresOpta = partidosAnteriores.filter((p) => p.robos.some(esDeOpta)).length;

    const jugadas = (f: RoboVisto[]) => f.filter((r) => r.accion === "ADELANTE" || r.accion === "HORIZONTAL_ATRAS");
    const adelante = (f: RoboVisto[]) => f.filter((r) => r.accion === "ADELANTE").length;
    const seguidas = (f: RoboVisto[]) => f.filter((r) => r.desenlace);
    const llegan = (f: RoboVisto[]) => f.filter((r) => r.desenlace === "REMATE" || r.desenlace === "AREA").length;
    const cortas = (f: RoboVisto[]) =>
      f.filter((r) => (modo === "robos" ? r.desenlace === "PERDIDA" : r.desenlace === "RECUPERAMOS")).length;
    const enCampo = (zona: string) => (f: RoboVisto[]) => f.filter((r) => zonaDe(r) === zona).length;
    const duracion = (f: RoboVisto[]) => {
      const t = seguidas(f).map((r) => r.duracion).filter((d): d is number => typeof d === "number");
      return t.length ? t.reduce((a, b) => a + b, 0) / t.length : null;
    };
    const duracionMediaDe = (lista: RoboVisto[][]) => {
      const valores = lista.map(duracion).filter((d): d is number => d !== null);
      return valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : null;
    };

    const robosMode = modo === "robos";
    const segundos = (n: number) => `${decimal(n)} s`;
    /* Un porcentaje apoyado en pocas acciones es un indicio: se dice en la propia fila. */
    const pequena = (base: number) => (base < 15 ? " · muestra pequeña" : "");

    const metricas: MetricaComparada[] = [
      {
        clave: "total",
        nombre: T.serieTotal,
        actual: actuales.length,
        media: mediaPorPartido(anteriores, (f) => f.length),
        rango: rangoDe(anteriores, (f) => f.length),
        mejorAlto: robosMode ? true : false,
        pie: robosMode ? "cuantos más, mejor" : "cuantas menos, mejor",
      },
      {
        clave: "adelante",
        nombre: robosMode ? "Salen hacia delante" : "El rival sale hacia delante",
        actual: porcentajeDe(actuales, (f) => adelante(jugadas(f)), (f) => jugadas(f).length),
        media: porcentajeAgregado(anteriores, (f) => adelante(jugadas(f)), (f) => jugadas(f).length),
        rango: rangoDe(anteriores, (f) => porcentajeDe(f, (x) => adelante(jugadas(x)), (x) => jugadas(x).length)),
        formato: formatoPorcentaje,
        formatoDiferencia: formatoPuntos,
        mejorAlto: robosMode ? true : false,
        pie: `${adelante(jugadas(actuales))} de ${jugadas(actuales).length} que se juegan con pase o conducción${pequena(jugadas(actuales).length)} · ${robosMode ? "más, mejor" : "menos, mejor"}`,
      },
      {
        clave: "llegan",
        nombre: robosMode ? "Acaban en remate o en el área" : "Acaban en remate o en nuestra área",
        actual: porcentajeDe(actuales, (f) => llegan(seguidas(f)), (f) => seguidas(f).length),
        media: porcentajeAgregado(anteriores, (f) => llegan(seguidas(f)), (f) => seguidas(f).length),
        /* 27/11/2026 (ronda 9, fútbol): con su franja, como «Salen hacia delante». */
        rango: rangoDe(anteriores, (f) => porcentajeDe(f, (x) => llegan(seguidas(x)), (x) => seguidas(x).length)),
        formato: formatoPorcentaje,
        formatoDiferencia: formatoPuntos,
        mejorAlto: robosMode ? true : false,
        pie: `${llegan(seguidas(actuales))} de ${seguidas(actuales).length} con desenlace anotado${pequena(seguidas(actuales).length)} · ${robosMode ? "más, mejor" : "menos, mejor"}`,
      },
      {
        clave: "cortas",
        nombre: robosMode ? "La perdemos al momento" : "La recuperamos al momento",
        actual: porcentajeDe(actuales, (f) => cortas(seguidas(f)), (f) => seguidas(f).length),
        media: porcentajeAgregado(anteriores, (f) => cortas(seguidas(f)), (f) => seguidas(f).length),
        rango: rangoDe(anteriores, (f) => porcentajeDe(f, (x) => cortas(seguidas(x)), (x) => seguidas(x).length)),
        formato: formatoPorcentaje,
        formatoDiferencia: formatoPuntos,
        mejorAlto: robosMode ? false : true,
        pie: `${cortas(seguidas(actuales))} de ${seguidas(actuales).length} con desenlace anotado${pequena(seguidas(actuales).length)} · ${robosMode ? "menos, mejor" : "más, mejor"}`,
      },
      {
        clave: "campo",
        nombre: robosMode ? "Robos en el último tercio" : "Pérdidas en nuestro tercio",
        actual: enCampo(robosMode ? "campo rival" : "campo propio")(actuales),
        media: mediaPorPartido(anteriores, enCampo(robosMode ? "campo rival" : "campo propio")),
        /* 08/11/2026: el mínimo y el máximo de los anteriores, para ver si el
           objetivo (la media) es realista. */
        rango: rangoDe(anteriores, enCampo(robosMode ? "campo rival" : "campo propio")),
        mejorAlto: robosMode ? true : false,
        pie: robosMode ? "la presión alta que funciona" : "las que más peligro traen",
      },
      /* 16/11/2026 (análisis, ronda 17): en robos la duración es estilo, sin
         mejor ni peor, y no pinta nada en una tabla de «mejor/peor»; la dice
         una de las conclusiones. En pérdidas sí tiene sentido (cuanto menos
         dure su posesión, mejor). */
      ...(robosMode
        ? []
        : [
            {
              clave: "duracion",
              nombre: "Duración media de su posesión",
              actual: duracion(actuales),
              media: duracionMediaDe(anteriores),
              rango: rangoDe(anteriores, duracion),
              formato: segundos,
              mejorAlto: false,
              pie: "cuanto menos dure su posesión, mejor",
            } satisfies MetricaComparada,
          ]),
    ];

    /*
    | 30/10/2026: la base de la media en cada fila, igual en robos y en
    | pérdidas: «frente a 5 partidos, tendencia». Antes sólo lo decía una
    | línea sobre la tabla (y con 7 partidos, ni eso).
    */
    const nRef = anteriores.length;
    const baseMedia = nRef
      ? `frente a ${nRef === 1 ? "un partido" : `${nRef} partidos`}${nRef < UMBRAL_TENDENCIA_PARTIDOS ? ", tendencia" : ""}`
      : "";

    return {
      partido: `${comparado.jornada} · ${nombreEquipo(comparado.rival)}`,
      /* 16/11/2026: el titular dice «en la J11 (Hércules)», no «hoy». */
      jornada: comparado.jornada,
      rival: nombreEquipo(comparado.rival),
      /* 10/11/2026: las bases de cada porcentaje, dichas una vez. */
      bases: { total: actuales.length, juegan: jugadas(actuales).length, conDesenlace: seguidas(actuales).length },
      anteriores: { n: anteriores.length, opta: anterioresOpta },
      deOpta: comparado.robos.some(esDeOpta),
      /* 27/12/2026 (jueces, análisis): la J17 de Opta frente a una media casi toda del vídeo, que cuenta distinto:
         la diferencia se lee como tendencia, en gris y sin color de alarma. */
      fuentesDistintas: comparado.robos.some(esDeOpta) && anterioresOpta < anteriores.length,
      /* 11/11/2026 (expertos, ronda 2): la base de la media ya no se repite
         en cada fila; la dice una vez el aviso de muestra de la tabla. */
      baseMedia,
      metricas,
      nota:
        quien === "todos"
          ? `Se compara el último partido (${comparado.jornada}) aunque abajo se vean todos. La media es por partido, con los mismos filtros. Verde: mejor que la media; naranja: peor.`
          : undefined,
    };
  }, [comparado, partidos, conDudosos, DUDOSA, filtros, modo, T, quien]);

  /* ------------------------------------------------------------------ */
  /*  El campo: cada robo o pérdida en su tercio y su carril              */
  /* ------------------------------------------------------------------ */

  /* El campo ignora su propio filtro de sitio: lo elegido se marca, lo demás se apaga. */
  const paraCampo = filtrados(["zona", "carril"]);
  const sinSitio = paraCampo.filter((r) => !r.carril || !ZONA_EN_CAMPO[zonaDe(r)]).length;

  const puntosCampo: PuntoCampo[] = paraCampo.map((r) => {
    const desenlace = DESENLACES.find((d) => d.clave === r.desenlace)?.nombre;
    const quienLo = jugadorDe(r) ? `${tipoDe(r)} de ${jugadorDe(r)}` : tipoDe(r) || (modo === "robos" ? "Robo" : "Pérdida");

    return {
      id: idDe(r),
      zona: ZONA_EN_CAMPO[zonaDe(r)] ?? "",
      carril: r.carril,
      color: COLOR_ACCION[r.accion] ?? ACERO,
      anillo: r.desenlace === "REMATE" || r.desenlace === "AREA",
      titulo: `${minutoDe(r) || reloj(r.seg)} · ${quienLo}\n${zonaDe(r)} · ${r.carril === "centro" ? "por el centro" : r.carril ? `por la ${r.carril}` : "carril sin anotar"}\n${T.paneles.rotuloSalida}: ${NOMBRE_ACCION[r.accion] ?? r.accion}${desenlace ? ` · acaba en ${desenlace.toLowerCase()}` : ""}${r.duracion !== null ? ` · ${r.duracion} s` : ""}${r.confianza === "baja" ? "\n(dudoso)" : ""}${textoDe(r) ? `\n${textoDe(r)}` : ""}`,
    };
  });

  /* La cifra de cada cajón: las que salen hacia delante y el resto. */
  const cuentaCajon = (lista: PuntoCampo[]) => {
    const ids = new Set(lista.map((p) => p.id));
    const dentro = paraCampo.filter((r) => ids.has(idDe(r)));
    const ade = dentro.filter((r) => r.accion === "ADELANTE").length;
    const resto = dentro.length - ade;

    return (
      <>
        {/* 16/11/2026 (ronda 18): «3 · 5» no se leía sin leyenda: la flecha marca las que salen hacia delante. */}
        {ade ? <tspan fill={COLOR_ACCION.ADELANTE}>{ade}↑</tspan> : null}
        {ade && resto ? <tspan fill="rgba(255,255,255,0.35)"> · </tspan> : null}
        {resto ? <tspan fill="rgba(255,255,255,0.8)">{resto}</tspan> : null}
        {/* 10/12/2026 (jueces, análisis): casilla con menos de 5, marcada como tendencia (*). */}
        {dentro.length > 0 && dentro.length < 5 ? <tspan fill="rgba(255,255,255,0.55)">*</tspan> : null}
      </>
    );
  };

  /** Lo que dicen las filas que se están viendo (partido y filtro), en pocas frases. */
  const conclusiones = useMemo(() => {
    const total = robos.length;

    if (total === 0) return [];

    const frases: string[] = [];

    const partidosVistos = new Set(robos.map((r) => r.partido)).size;

    const conFiltro = Object.keys(filtros).length > 0 ? " con este filtro" : "";

    /* 10/11/2026: con verbo («Robamos 37 balones»), no la cifra suelta. */
    const verbo = modo === "robos" ? "Robamos" : "Perdimos";
    const balones = total === 1 ? "balón" : "balones";
    frases.push(
      partidosVistos > 1
        ? `${verbo} ${total} ${balones} en ${partidosVistos} partidos${conFiltro}.`
        : `${verbo} ${total} ${balones} en el partido${conFiltro}.`,
    );

    const salen = robos.filter(
      (r) => r.accion === "ADELANTE" || r.accion === "HORIZONTAL_ATRAS",
    );
    const haciaDelante = salen.filter((r) => r.accion === "ADELANTE").length;

    if (salen.length) {
      frases.push(T.conclusiones.adelante(pct(haciaDelante, salen.length), haciaDelante, salen.length));
    }

    const zonas = ZONAS.map((z) => {
      const dentro = robos.filter((r) => zonaDe(r) === z);
      return {
        zona: z,
        total: dentro.length,
        juegan: dentro.filter((r) => r.accion === "ADELANTE" || r.accion === "HORIZONTAL_ATRAS").length,
        adelante: dentro.filter((r) => r.accion === "ADELANTE").length,
      };
    }).sort((a, b) => b.total - a.total);

    const top = zonas[0];

    /* Una sola base por cifra: los que salen adelante se cuentan sobre los que se juegan, como en la tabla. */
    if (top && top.total > 0) {
      /* 08/11/2026: una cifra por línea, cada una con su base. */
      frases.push(...T.conclusiones.zona(top.zona, top.total, total, top.adelante, top.juegan).split(/(?<=.) (?=De es)/));

      /*
      | 16/11/2026 (expertos, ronda 17): «donde más perdemos es en campo
      | rival: 25 de 50» al lado de «pérdidas en campo propio: 5» parecía una
      | contradicción. Son zonas distintas: se dice cuántas son en nuestro
      | campo y la conclusión acaba en una tarea con su referencia.
      */
      if (modo === "perdidas" && top.zona !== "campo propio") {
        const propio = zonas.find((z) => z.zona === "campo propio");
        if (propio) frases.push(`En nuestro tercio, las de más riesgo, perdimos ${propio.total} de ${total}.`);
        /* 17/11/2026 (ronda 19, fútbol): la tarea ya la dice el bloque «Qué entrenamos»; aquí no se repite. */
      }
    }

    const seguidas = robos.filter((r) => r.desenlace);

    if (seguidas.length) {
      const llegan = seguidas.filter(
        (r) => r.desenlace === "REMATE" || r.desenlace === "AREA",
      ).length;
      const pierden = seguidas.filter((r) =>
        modo === "robos" ? r.desenlace === "PERDIDA" : r.desenlace === "RECUPERAMOS",
      ).length;

      frases.push(T.conclusiones.acaba(llegan, pierden, seguidas.length));

      const tiempos = seguidas
        .map((r) => r.duracion)
        .filter((d): d is number => typeof d === "number");

      if (tiempos.length) {
        /* 16/11/2026 (expertos, ronda 18): con un partido, la duración con la
           media de los otros partidos etiquetados (cada partido pesa igual). */
        let media: { s: string; n: number; opta?: number } | null = null;
        if (partidosVistos === 1) {
          const este = robos[0].partido;
          /* 27/11/2026 (ronda 9): se dice de dónde sale cada partido de la media
             («10 del vídeo y 1 de Opta»), no «etiquetados» de todos. */
          const conTiempos = partidos
            .filter((p) => p.id !== este && !esPretemporada(p.jornada))
            .map((p) => ({ opta: p.robos.some(esDeOpta), t: p.robos.filter((r) => r.desenlace && typeof r.duracion === "number").map((r) => r.duracion as number) }))
            .filter((x) => x.t.length > 0);
          const porPartido = conTiempos.map((x) => x.t.reduce((a, b) => a + b, 0) / x.t.length);
          if (porPartido.length >= 2)
            media = { s: decimal(porPartido.reduce((a, b) => a + b, 0) / porPartido.length), n: porPartido.length, opta: conTiempos.filter((x) => x.opta).length };
        }
        frases.push(T.conclusiones.dura(decimal(tiempos.reduce((a, b) => a + b, 0) / tiempos.length), media));
      }
    }

    return frases;
  }, [robos, filtros, T, modo, partidos]);

  /*
  | Qué toca en la semana: la cifra que más se aleja de la media de los
  | anteriores *hacia lo malo*, con la tarea que le corresponde y el atajo a
  | las acciones concretas en «Robo a robo». Sin media, o si nada empeora,
  | no se dice nada.
  */
  const queToca = useMemo(() => {
    if (!comparativa) return null;

    /* 10/11/2026: cada tarea dice también qué se cuenta en ella, la misma
       acción que mide la cifra (regla 14 de los expertos). */
    /* 11/11/2026 (expertos, ronda 2): cada métrica trae su `objetivo` como
       frase entera; «Mantener el rival sale hacia delante» no se leía. */
    const TAREA: Record<string, { tarea: string; cuenta: string; objetivo: (u: string) => string; filtro: [string, string][] }> =
      modo === "robos"
        ? {
            total: { tarea: "recuperación del balón", cuenta: "los robos de cada serie", objetivo: (u) => `Robar más de ${u} balones por partido`, filtro: [] },
            adelante: { tarea: "primera salida tras el robo", cuenta: "de cada robo, si el primer pase o la primera conducción va hacia delante", objetivo: (u) => `Que más del ${u} de los robos salga hacia delante`, filtro: [["accion", "HORIZONTAL_ATRAS"]] },
            llegan: { tarea: "acabar las transiciones en remate o área", cuenta: "los robos que acaban en remate o en el área en los 15 segundos siguientes", objetivo: (u) => `Que más del ${u} de los robos acabe en remate o en el área`, filtro: [["accion", "ADELANTE"]] },
            cortas: { tarea: "cuidar el balón recién robado", cuenta: "los balones robados que volvemos a perder en la misma transición", objetivo: (u) => `Que menos del ${u} de los balones robados se pierda al momento`, filtro: [["desenlace", "PERDIDA"]] },
            campo: { tarea: "presión alta tras pérdida en el último tercio", cuenta: "los robos en el último tercio", objetivo: (u) => `Robar más de ${u} balones en el último tercio`, filtro: [["zona", "campo rival"]] },
          }
        : {
            total: { tarea: "seguridad con balón", cuenta: "las pérdidas de cada serie", objetivo: (u) => `Perder menos de ${u} balones por partido`, filtro: [] },
            adelante: { tarea: "contrapresión tras la pérdida", cuenta: "de cada pérdida, si el rival consigue salir hacia delante", objetivo: (u) => `Que el rival salga hacia delante en menos del ${u} de nuestras pérdidas`, filtro: [["accion", "ADELANTE"]] },
            llegan: { tarea: "protección del área tras pérdida", cuenta: "las pérdidas que acaban en remate o en nuestra área en los 15 segundos siguientes", objetivo: (u) => `Que menos del ${u} de nuestras pérdidas acabe en remate o en nuestra área`, filtro: [["desenlace", "REMATE"], ["desenlace", "AREA"]] },
            cortas: { tarea: "recuperación inmediata", cuenta: "los balones perdidos que recuperamos en la misma transición", objetivo: (u) => `Recuperar al momento más del ${u} de los balones perdidos`, filtro: [["accion", "RECUPERAMOS"]] },
            campo: { tarea: "salida de balón desde nuestro tercio", cuenta: "las pérdidas en nuestro tercio", objetivo: (u) => `Perder menos de ${u} balones en nuestro tercio`, filtro: [["zona", "campo propio"]] },
          };

    /* 10/12/2026 (jueces, marketing): la que se sale de lo normal manda sobre
       la que más se aleja de la media dentro de lo normal. En la J15 «la
       recuperamos al momento» (38,2 %, fuera de 39,3-60) salía «peor» en las
       barras y el bloque decía «Sin alarma» con otra cifra. */
    const fueraDeRango = (m: MetricaComparada) =>
      !!m.rango && m.rango[0] !== m.rango[1] && m.actual !== null &&
      (m.actual < Math.min(m.rango[0], m.rango[1]) || m.actual > Math.max(m.rango[0], m.rango[1]));
    let peor: { m: MetricaComparada; peso: number; fuera: boolean } | null = null;
    /* Si nada cae por debajo de la media, la que menos ventaja tiene: se cierra igual con una tarea. */
    let justa: { m: MetricaComparada; holgura: number } | null = null;

    for (const m of comparativa.metricas) {
      if (m.mejorAlto !== true && m.mejorAlto !== false) continue;
      if (m.actual === null || m.media === null || !TAREA[m.clave]) continue;

      const d = m.actual - m.media;

      /* 07/11/2026: una diferencia de 0,2 puntos no manda tarea. Por debajo
         de 5 puntos en un porcentaje (o de un 10 % de la media en un
         recuento) la métrica está en la media y la tarea pasa a la que se
         desvía de verdad. */
      const margen = m.formato === formatoPorcentaje ? 5 : Math.max(0.5, Math.abs(m.media) * 0.1);

      const holgura = (m.mejorAlto ? d : -d) / Math.max(Math.abs(m.media), 1);
      if (!justa || holgura < justa.holgura) justa = { m, holgura };

      if (Math.abs(d) < margen || (d > 0) === m.mejorAlto) continue;

      const peso = Math.abs(d) / Math.max(Math.abs(m.media), 1);
      const fuera = fueraDeRango(m);

      if (!peor || (fuera && !peor.fuera) || (fuera === peor.fuera && peso > peor.peso)) peor = { m, peso, fuera };
    }

    const elegida = peor?.m ?? justa?.m;
    if (!elegida) return null;
    const mantener = !peor;

    const m = elegida;
    const formato = m.formato ?? numeroCorto;
    const { tarea, cuenta, objetivo, filtro } = TAREA[m.clave];

    /* La base de la cifra («11 de 66») y, con pocos partidos detrás, que es tendencia. */
    const base = m.pie?.match(/^\d+ de \d+/)?.[0];
    const nRef = comparativa.anteriores.n;
    const deDonde = baseDeAnteriores(nRef, comparativa.anteriores.opta);
    const aviso = ` (media de ${nRef === 1 ? "un solo partido" : `${nRef} partidos`}${deDonde}${nRef < UMBRAL_TENDENCIA_PARTIDOS || comparativa.deOpta ? ", tendencia" : ""})`;

    const rango = m.rango && m.rango[0] !== m.rango[1] ? ` (en los ${nRef} partidos anteriores${deDonde}, de ${formato(m.rango[0])} a ${formato(m.rango[1])})` : "";

    const criterio = `criterio de éxito, ${m.nombre.toLowerCase()} ${m.mejorAlto ? "por encima de" : "por debajo de"} ${formato(m.media!)} en el próximo partido${rango}`;

    /* 11/11/2026 (experto de fútbol): la más justa puede quedar por debajo de
       la media aunque dentro de la franja «igual» (37 frente a 38,4): decir
       «ninguna cae por debajo» era falso. */
    const porDebajo = (m.mejorAlto ? m.actual! < m.media! : m.actual! > m.media!);
    const cifra = `${formato(m.actual!)}${base ? ` (${base})` : ""}`;

    /*
    | 16/11/2026 (expertos, ronda 17): «Todas las cifras están en nuestra
    | media o mejor» junto a «robar más de 38,4: 37» se contradecía. Si la
    | más justa queda por debajo, se dice «ligeramente por debajo, dentro de
    | lo normal». Y el párrafo va en tres líneas: dónde estamos, la tarea y
    | el criterio de éxito.
    */
    /*
    | 17/11/2026 (ronda 19, fútbol): una cifra dentro del rango de los partidos
    | anteriores no es carencia. La tarea sólo sale cuando queda FUERA del rango
    | (o se aleja de la media y no hay rango con el que medirlo). Si no, el
    | bloque dice «Sin alarma esta semana» y no propone tarea.
    */
    const dentroDelRango = m.rango && m.rango[0] !== m.rango[1] ? m.actual! >= Math.min(m.rango[0], m.rango[1]) && m.actual! <= Math.max(m.rango[0], m.rango[1]) : false;
    const alarma = !mantener && !dentroDelRango;
    /* Un partido de Opta frente a medias del vídeo: fuentes distintas, se lee como tendencia. */
    const tendencia = nRef < UMBRAL_TENDENCIA_PARTIDOS || comparativa.deOpta;
    const baseTitular = ` · media de ${nRef === 1 ? "un partido" : `${nRef} partidos`}${tendencia ? ", tendencia" : ""}`;

    /* 27/12/2026 (jueces, partido): con «Qué entrenar» apagado, el titular era un objetivo pegado a un dato («Recuperar al
       momento más del 45,3 %…: en la J17…»). Ahora una sola frase: «Contra el Huesca, la recuperamos al momento: 32,6 % (30 de 92);
       nuestra media, 45,3 %». La base de la media, al ⓘ. */
    const frase = `Contra el ${comparativa.rival}, ${m.nombre.charAt(0).toLowerCase()}${m.nombre.slice(1)}: ${cifra}; nuestra media, ${formato(m.media!)}`;
    const baseInfo = `Media de ${nRef === 1 ? "un solo partido" : `los ${nRef} partidos anteriores`}${deDonde}${tendencia ? "; se lee como tendencia" : ""}.${comparativa.fuentesDistintas ? " Este partido sale de Opta y la media es casi toda del vídeo etiquetado, que cuenta distinto: fuentes distintas." : ""}`;
    const barra = { valor: m.actual!, media: m.media!, tope: m.formato === formatoPorcentaje ? 100 : Math.max(m.actual!, m.media!, m.rango ? Math.max(m.rango[0], m.rango[1]) : 0) * 1.1 };

    if (!alarma) {
      const rangoCorto = m.rango && m.rango[0] !== m.rango[1] ? `, dentro de lo normal (de ${formato(Math.min(m.rango[0], m.rango[1]))} a ${formato(Math.max(m.rango[0], m.rango[1]))})` : "";
      return {
        alarma: false,
        lineas: [
          `Lo más justo: ${m.nombre.toLowerCase()}, ${cifra} frente a ${formato(m.media!)} de media${rangoCorto}. Sin tarea nueva; se vigila en el próximo partido.`,
          /* 14/12/2026 (jueces, partido): el criterio de la alarma, en una línea. */
          "Hay alarma cuando la cifra se sale de lo que hicimos en los partidos anteriores (de la más baja a la más alta); dentro de ese margen, se vigila.",
        ],
        titular: `${m.nombre}: ${cifra} frente a ${formato(m.media!)}${baseTitular}`,
        /* 14/12/2026 (jueces, partido): «Sin alarma» junto a «▲ algo peor» en la fila se contradecía. Si la más justa
           queda por debajo de la media (dentro de lo normal), el rótulo lo dice con las mismas palabras que la fila. */
        rotulo: `${porDebajo ? "Algo peor, dentro de lo normal" : "Sin alarma esta semana"}${tendencia ? " · tendencia" : ""}`,
        /* 27/12/2026 (jueces, marketing): la pastilla dice de qué cifra habla («Robos en el último tercio: 2 (media 5,4) · tendencia»). */
        rotuloCifra: `${m.nombre}: ${formato(m.actual!)} (media ${formato(m.media!)})${porDebajo ? ", algo peor" : ""}${tendencia ? " · tendencia" : ""}`,
        clave: m.clave,
        frase,
        baseInfo,
        barra,
        fuentesDistintas: comparativa.fuentesDistintas,
        filtro,
      };
    }

    const situacion = mantener
      ? porDebajo
        ? `Ninguna cifra se sale de lo normal; la más justa, ligeramente por debajo de la media: ${m.nombre.toLowerCase()}, ${cifra} frente a ${formato(m.media!)}${aviso}.`
        : `Todas las cifras mejoran nuestra media; la que menos margen tiene: ${m.nombre.toLowerCase()}, ${cifra} frente a ${formato(m.media!)}${aviso}.`
      : `${m.nombre}: ${cifra} frente a ${formato(m.media!)}${aviso}.`;

    return {
      alarma: true,
      lineas: [
        situacion,
        `En el campo: tarea de ${tarea}${mantener ? "" : " en la semana"}, contando ${cuenta}.`,
        `${criterio.charAt(0).toUpperCase()}${criterio.slice(1)}.`,
      ],
      /* 08/11/2026: el titular destacado encima de la tabla. 16/11/2026: el
         partido elegido no es «hoy»: se nombra la jornada y el rival. */
      /* 17/11/2026 (ronda 19, marketing): la base de la media, también en el titular. */
      titular: `${objetivo(formato(m.media!))}: en la ${comparativa.jornada} (${comparativa.rival}), ${cifra}${baseTitular}`,
      /* 16/11/2026 (expertos, ronda 18): el rótulo sigue el sentido del dato;
         37 robos frente a 38,4 no es «para mantenerlo». */
      rotulo: mantener ? (porDebajo ? "Qué entrenamos para corregirlo" : "Qué entrenamos para mantenerlo") : "Lo que pide trabajo esta semana",
      rotuloCifra: `${m.nombre}: ${formato(m.actual!)} (media ${formato(m.media!)})${tendencia ? " · tendencia" : ""}`,
      clave: m.clave,
      frase,
      baseInfo,
      barra,
      fuentesDistintas: comparativa.fuentesDistintas,
      filtro,
    };
  }, [comparativa, modo]);

  /*
  | 08/11/2026: en pérdidas, la salida del rival hacia delante lleva su
  | lectura aunque esté en la media: qué significa y qué objetivo deja.
  */
  const lecturaSalida = useMemo(() => {
    if (modo !== "perdidas" || !comparativa) return undefined;

    const m = comparativa.metricas.find((x) => x.clave === "adelante");

    if (!m || m.actual === null || m.media === null) return undefined;

    const f = m.formato ?? numeroCorto;
    const d = m.actual - m.media;
    /*
    | 20/11/2026 (ronda 4, análisis): «Objetivo, mantenerse por debajo del
    | 58,2 %» era la media sin tarea ni qué contar. Ahora cada caso dice la
    | tarea del campo, qué se cuenta y el criterio con la franja de los
    | anteriores (no sólo la media).
    */
    const nRef = comparativa.anteriores.n;
    const franja = m.rango && m.rango[0] !== m.rango[1] ? ` (de ${f(Math.min(m.rango[0], m.rango[1]))} a ${f(Math.max(m.rango[0], m.rango[1]))} en los ${nRef} anteriores)` : "";
    const tarea = "Tarea: contrapresión en los 5 segundos siguientes a la pérdida, contando de cada pérdida si el rival consigue salir hacia delante.";

    if (Math.abs(d) < 2) {
      return `El rival sale hacia delante en el ${f(m.actual)} de las pérdidas que juega, igual que la media (${f(m.media)}): la contrapresión rinde como siempre. ${tarea} Criterio de éxito, bajar del ${f(m.media)}${franja}.`;
    }

    /*
    | 27/11/2026 (ronda 9, fútbol): la conclusión sigue a la etiqueta de la fila.
    | Dentro de la franja de los anteriores es «lo normal»: ni «funcionó» ni
    | tarea nueva. Fuera de ella, sí se lee. El criterio, con la franja (no con
    | la media y la franja mezcladas).
    */
    const lo = m.rango ? Math.min(m.rango[0], m.rango[1]) : null;
    const hi = m.rango ? Math.max(m.rango[0], m.rango[1]) : null;
    const dentro = lo !== null && hi !== null && lo !== hi && m.actual >= lo && m.actual <= hi;
    const base = m.pie?.match(/^\d+ de \d+/)?.[0];
    const cifra = `${f(m.actual)}${base ? ` (${base})` : ""}`;

    if (dentro) {
      return `El rival sale hacia delante en el ${cifra}, ${d > 0 ? "algo por encima" : "algo por debajo"} de la media (${f(m.media)}), dentro de lo normal${franja}. Sin tarea nueva: se mantiene la contrapresión de los 5 segundos y se sigue contando.`;
    }

    if (lo === null || hi === null || lo === hi) {
      return d > 0
        ? `El rival sale hacia delante en el ${cifra}, por encima de la media (${f(m.media)}): nos sorprende tras perder. ${tarea} Criterio de éxito, volver por debajo del ${f(m.media)}.`
        : `El rival sale hacia delante en el ${cifra}, por debajo de la media (${f(m.media)}). Sin tarea nueva: se mantiene la contrapresión de los 5 segundos y se sigue contando.`;
    }

    return d > 0
      ? `El rival sale hacia delante en el ${cifra}, por encima de lo normal${franja}: nos sorprende tras perder. ${tarea} Criterio de éxito, volver por debajo del ${f(hi ?? m.media)}.`
      : `El rival sale hacia delante en el ${cifra}, por debajo de lo normal${franja}: la contrapresión funcionó. Sin tarea nueva: se repite la contrapresión de los 5 segundos y se cuenta igual. Criterio, seguir por debajo del ${f(lo ?? m.media)}.`;
  }, [modo, comparativa]);

  /* ------------------------------------------------------------------ */
  /*  Por jugador                                                        */
  /* ------------------------------------------------------------------ */

  /*
  | Con todos los filtros menos el del propio jugador: al elegir uno se ven
  | los demás, con él marcado. Sólo entran los partidos con jugador (los del
  | timeline de Hudl); los mirados a ojo se dicen aparte.
  */
  const paraJugador = filtrados(["jugador"]);
  const conJugador = elegidos.filter((p) => p.robos.some((r) => r.jugador));
  const sinJugador = elegidos.filter((p) => p.robos.length > 0 && !p.robos.some((r) => r.jugador));
  const fuera = paraJugador.filter((r) => !jugadorDe(r)).length;
  const columnasJugador = COLUMNAS_JUGADOR[modo];

  const frasesJugador = (() => {
    const cuenta = new Map<string, RoboVisto[]>();

    for (const r of paraJugador) {
      const q = jugadorDe(r);
      if (q) cuenta.set(q, [...(cuenta.get(q) ?? []), r]);
    }

    const lista = [...cuenta.entries()].map(([jugador, filas]) => ({ jugador, filas }));

    if (lista.length === 0) return [];

    const frases: string[] = [];
    const porTotal = [...lista].sort((a, b) => b.filas.length - a.filas.length);
    const [primero, segundo] = porTotal;

    /* 27/11/2026 (ronda 9, análisis): con su base, contra qué se compara
       (la mediana de los que aparecen) y «tendencia» con menos de 15. */
    const totalJug = lista.reduce((a, l) => a + l.filas.length, 0);
    const cuantos = porTotal.map((l) => l.filas.length).sort((a, b) => a - b);
    const mitad = Math.floor(cuantos.length / 2);
    const mediana = cuantos.length % 2 ? cuantos[mitad] : (cuantos[mitad - 1] + cuantos[mitad]) / 2;
    frases.push(
      `${primero.jugador} es el que más ${modo === "robos" ? "roba" : "pierde"}: ${primero.filas.length} de ${totalJug}${lista.length >= 3 ? ` (la mediana del equipo, ${decimal(mediana)} por jugador)` : ""}${segundo ? `, por delante de ${segundo.jugador} (${segundo.filas.length})` : ""}${primero.filas.length < 15 ? "; con menos de 15, tendencia" : ""}.`,
    );

    const llegan = [...lista]
      .map((l) => ({ ...l, n: l.filas.filter(llegaAlArea).length }))
      .sort((a, b) => b.n - a.n)[0];

    if (llegan && llegan.n > 0) {
      frases.push(
        modo === "robos"
          ? `Los robos de ${llegan.jugador} son los que más acaban en remate o área (${llegan.n}).`
          : `Las pérdidas más caras son de ${llegan.jugador}: ${llegan.n} acaban en remate o en nuestra área.`,
      );
    }

    const zona = modo === "robos" ? "campo rival" : "campo propio";
    const enZona = [...lista]
      .map((l) => ({ ...l, n: l.filas.filter((r) => zonaDe(r) === zona).length }))
      .sort((a, b) => b.n - a.n)[0];

    if (enZona && enZona.n > 0) {
      frases.push(
        modo === "robos"
          ? `En el último tercio roba sobre todo ${enZona.jugador} (${enZona.n}).`
          : `En nuestro tercio pierde sobre todo ${enZona.jugador} (${enZona.n}).`,
      );
    }

    return frases;
  })();

  /*
  | El titular del campo en «Visual».
  | 17/12/2026 (estilo visual común, los tres jueces): era un titular oro de dos
  | líneas y cinco de letra pequeña. Ahora: una frase de una línea con la cifra
  | («15 de 32 robos en medio campo»), un Heroe con el % frente a los otros
  | partidos y, si se juzga, un segundo Heroe con la cifra clave (robos en campo
  | rival, más es mejor; pérdidas en nuestro campo, menos es mejor) frente a la
  | media. El resto (población, «de los mismos», tendencia, fuente), al ⓘ.
  | Mismas cuentas que antes: sólo cambia la forma.
  */
  const tituloCampo = (() => {
    if (!robos.length) return null;
    const zonas = (["campo rival", "medio campo", "campo propio"] as const).map((z) => ({ z, n: robos.filter((r) => zonaDe(r) === z).length }));
    const top = [...zonas].sort((a, b) => b.n - a.n)[0];
    const dicho = dichoZona;
    /* 14/12/2026 (jueces, tercera vuelta): el resto con su recuento («9 de 32 en campo rival»), la misma población que la cifra grande. */
    const resto = zonas
      .filter((x) => x.z !== top.z && x.n > 0)
      .map((x) => `${x.n} de ${robos.length} en ${dicho(x.z)} (${pct(x.n, robos.length)} %)`)
      .join(" y ");
    /* 16/11/2026 (expertos, ronda 18): con un partido y sin filtro, la misma
       zona en los otros partidos etiquetados, para leer si es lo de siempre. */
    let enOtrosCorto = "";
    let enOtrosPct: number | null = null;
    const vistos = new Set(robos.map((r) => r.partido));
    if (vistos.size === 1 && Object.keys(filtros).length === 0) {
      const otros = partidos.filter((p) => !vistos.has(p.id) && !esPretemporada(p.jornada)).flatMap((p) => p.robos);
      const nOtros = partidos.filter((p) => !vistos.has(p.id) && !esPretemporada(p.jornada) && p.robos.length > 0).length;
      if (otros.length && nOtros >= 2) {
        const nTop = otros.filter((r) => zonaDe(r) === top.z).length;
        enOtrosCorto = `en los otros ${nOtros} partidos, ${pct(nTop, otros.length)} %`;
        enOtrosPct = (nTop / otros.length) * 100;
      }
    }
    const unPartido = vistos.size === 1 ? partidos.find((p) => vistos.has(p.id)) : null;
    const poblacion = unPartido ? `${unPartido.jornada} · ${nombreEquipo(unPartido.rival)}, este partido` : `${vistos.size} ${vistos.size === 1 ? "partido" : "partidos"} de la temporada`;
    const tendenciaMuestra = unPartido && robos.length < 40 ? `Tendencia: un partido y ${robos.length} ${T.unidad}; la referencia es la de los otros partidos.` : null;
    /* 17/11/2026 (ronda 20, análisis): 35,4 % frente a 32,3 % no es «sobre todo»: a menos de 5 puntos del segundo, reparto parejo. */
    const segundo = [...zonas].sort((a, b) => b.n - a.n)[1];
    if (segundo && ((top.n - segundo.n) / robos.length) * 100 < 5) {
      return {
        frase: `Reparto parejo: ${zonas.map((x) => `${pct(x.n, robos.length)} % en ${dicho(x.z)}`).join(", ")} (${robos.length} ${robos.length === 1 ? T.unidadUna : T.unidad})`,
        heroes: null as ReactNode,
        entrenar: null as ReactNode,
        info: (
          <>
            <span className="block font-semibold">{poblacion}</span>
            {tendenciaMuestra ? <span className="mt-1 block">{tendenciaMuestra}</span> : null}
          </>
        ),
        corto: !!tendenciaMuestra,
        pastillaEnTarjeta: false,
      };
    }
    const propio = zonas.find((x) => x.z === "campo propio");
    const clave = zonas.find((x) => x.z === (modo === "robos" ? "campo rival" : "campo propio"));
    /* Sólo con un partido y sin filtros: la media de la comparativa es la de ese partido frente a los anteriores. */
    const claveCampo = unPartido && Object.keys(filtros).length === 0 && comparativa && comparado && unPartido.id === comparado.id ? comparativa.metricas.find((m) => m.clave === "campo") ?? null : null;
    const pastillaEnTarjeta = !!(claveCampo && clave && claveCampo.media != null && queToca && !queToca.alarma && queToca.clave === "campo");
    const pctTop = robos.length ? (top.n / robos.length) * 100 : 0;
    const riesgo = modo === "robos" ? "En el último tercio, los que más valen" : "En nuestro tercio, las de más riesgo";
    const heroes = (
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <Heroe
          etiqueta={`En ${dicho(top.z)}`}
          valor={pct(top.n, robos.length).replace(/,0$/, "")}
          unidad={`% · ${top.n} de ${robos.length}`}
          delta={enOtrosPct != null ? <Delta puntos={pctTop - enOtrosPct} sufijo={` frente al ${enOtrosCorto.split(", ").pop()} de los otros`} /> : undefined}
          pie={modo === "robos" ? "Es donde más robamos" : "Es donde más balones perdemos"}
        />
        {claveCampo && clave ? (
          <Heroe
            etiqueta={`${modo === "robos" ? "En el último tercio" : "En nuestro tercio"} · ${claveCampo.mejorAlto ? "más es mejor" : "menos es mejor"}`}
            valor={clave.n}
            unidad={`de ${robos.length} · ${pct(clave.n, robos.length)} %`}
            delta={
              claveCampo.media != null ? (
                <>
                  {/* 27/12/2026 (jueces): «27, frente a 14,5 de media»; con la J de Opta frente a medias del vídeo, en gris («fuentes distintas, tendencia»). */}
                  <DeltaCuenta
                    dif={clave.n - claveCampo.media}
                    sentido={comparativa!.fuentesDistintas ? null : claveCampo.mejorAlto ? "mas" : "menos"}
                    texto={`frente a ${numeroCorto(claveCampo.media)} de media (${comparativa!.anteriores.n} anteriores)${comparativa!.fuentesDistintas ? " · fuentes distintas, tendencia" : ""}`}
                  />
                  {/* 27/12/2026 (jueces, análisis): «Algo peor, dentro de lo normal» dentro de la tarjeta de la que habla. */}
                  {pastillaEnTarjeta && queToca ? <Pastilla color={ESTADO.neutro} titulo={queToca.titular}>{queToca.rotulo}</Pastilla> : null}
                </>
              ) : undefined
            }
            pie={`${riesgo}${modo === "perdidas" ? " · la misma cuenta que Análisis de datos" : ""}`}
          />
        ) : modo === "perdidas" && propio ? (
          <Heroe etiqueta="En nuestro tercio · menos es mejor" valor={propio.n} unidad={`de ${robos.length} · ${pct(propio.n, robos.length)} %`} pie="Las de más riesgo · la misma cuenta que Análisis de datos" />
        ) : null}
      </div>
    );
    /* Qué entrenamos, junto al titular: sólo con «Qué entrenar y microciclo» encendido. */
    const entrenar =
      verEntrenar && claveCampo && clave && claveCampo.media != null ? (
        <p className="mt-3 rounded-lg border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] px-2.5 py-1.5 text-[12.5px] leading-snug text-white/85">
          <b className="text-[var(--rmcf-gold-ink)]">Qué entrenamos · </b>
          {modo === "robos"
            ? `presión alta tras pérdida en el último tercio, contando los robos en el último tercio de cada serie. Objetivo: más de ${numeroCorto(claveCampo.media)} por partido (la media de los ${comparativa!.anteriores.n} anteriores).`
            : `salida de balón desde nuestro tercio, contando las pérdidas en nuestro tercio de cada serie. Objetivo: menos de ${numeroCorto(claveCampo.media)} por partido (la media de los ${comparativa!.anteriores.n} anteriores).`}
        </p>
      ) : null;
    return {
      frase: `${top.n} de ${robos.length} ${T.unidad} en ${dicho(top.z)}`,
      heroes,
      entrenar,
      info: (
        <>
          <span className="block font-semibold">{poblacion}</span>
          <span className="mt-1 block">
            {top.n} de {robos.length} {T.unidad} en {dicho(top.z)} · {pct(top.n, robos.length)} %{enOtrosCorto ? ` (${enOtrosCorto})` : ""}.
          </span>
          {resto ? <span className="mt-1 block">De los mismos {robos.length}: {resto}.</span> : null}
          {tendenciaMuestra ? <span className="mt-1 block">{tendenciaMuestra}</span> : null}
        </>
      ),
      corto: !!tendenciaMuestra,
      pastillaEnTarjeta,
    };
  })();

  /* 16/11/2026 (expertos, ronda 18): quién más roba o pierde en lo que se ve, para su ficha a un toque. */
  const masDeTodos = (() => {
    const cuenta = new Map<string, number>();
    for (const r of robos) {
      const q = jugadorDe(r);
      if (q) cuenta.set(q, (cuenta.get(q) ?? 0) + 1);
    }
    return [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  })();
  const enlacesRapidos = [
    {
      href: enlaceConPartido(modo === "robos" ? "/laboratorio/perdidas" : "/laboratorio/transiciones", partidoElegido ?? { fecha: "", rival: "" }).replace(/\?fecha=&rival=$/, ""),
      texto: modo === "robos" ? "Pérdidas de este partido" : "Robos de este partido",
      icono: modo === "robos" ? ArrowLeftRight : Crosshair,
    },
    partidoElegido ? { href: urlPostDelPartido(partidoElegido.fecha, partidoElegido.rival), texto: `Post del partido · ${partidoElegido.jornada}`, icono: BarChart3 } : { texto: "" },
    /* 28/11/2026 (estilo): el plan contra el próximo rival, entre los cuatro a la vista. */
    proximoRivalLab ? { href: `/match-preparation?equipo=${encodeURIComponent(proximoRivalLab)}`, texto: `Plan contra el ${proximoRivalLab}`, icono: FileText } : { texto: "" },
    masDeTodos
      ? { href: `/individual?nombre=${encodeURIComponent(masDeTodos[0])}`, texto: `Ficha de ${masDeTodos[0]}, el que más ${modo === "robos" ? "roba" : "pierde"} (${masDeTodos[1]} de ${robos.length})`, icono: Users }
      : { texto: "" },
    /* 17/11/2026 (ronda 19, análisis y marketing): y su seguimiento y sus percentiles, con él ya elegido. */
    masDeTodos ? { href: `/individual?nombre=${encodeURIComponent(masDeTodos[0])}&pestana=seguimiento`, texto: "Su seguimiento", icono: ClipboardList } : { texto: "" },
    masDeTodos ? { href: `/data-analisis?area=individual&jugador=${encodeURIComponent(masDeTodos[0])}`, texto: "Sus percentiles", icono: BarChart3 } : { texto: "" },
    /* 10/12/2026 (jueces, marketing): los clips de este partido, en Coding con el partido ya elegido. */
    partidoElegido?.fecha ? { href: `/coding?ambito=partido&dia=${encodeURIComponent(partidoElegido.fecha.slice(0, 10))}`, texto: modo === "robos" ? "Clips de estos robos (Coding)" : "Clips de estas pérdidas (Coding)", icono: Video } : { texto: "" },
    /* 20/11/2026 (ronda 4): el balón parado y el plan del próximo rival, en el mismo orden que en faltas. */
    { href: partidoElegido ? enlaceConPartido("/laboratorio/faltas", partidoElegido) : "/laboratorio/faltas", texto: partidoElegido ? "Sus faltas" : "Faltas", icono: Timer },
    proximoRivalLab ? { href: `/scout-rival-abp?equipo=${encodeURIComponent(proximoRivalLab)}`, texto: `ABP del ${proximoRivalLab}`, icono: Shield } : { texto: "" },
    /* El próximo rival, en su ficha de goles: cómo le marcan (17/11/2026). */
    /* 18/11/2026: en el pop-up de la portada, sin salir del laboratorio. */
    proximoRivalLab ? { golesEnVideo: { equipo: proximoRivalLab, lado: modo === "robos" ? ("contra" as const) : ("favor" as const) }, texto: modo === "robos" ? `Cómo le marcan al ${proximoRivalLab}` : `Cómo marca el ${proximoRivalLab}`, icono: Video } : { texto: "" },
  ];

  /*
  | 16/11/2026 (expertos, ronda 18): en «Visual» el campo con su conclusión va
  | lo primero, antes del texto de «qué entrenamos»; en «Detalle» sigue en su
  | pestaña «En el campo».
  */
  /* 28/11/2026 (estilo, análisis y marketing): «lo que pide esta semana», en
     Visual justo bajo el campo (iba tras el bloque frente al rival y las barras). */
  /*
  | 17/12/2026 (estilo visual común, jueces): sin alarma, «Algo peor, dentro de
  | lo normal» era un párrafo suelto entre bloques; ahora es una Pastilla gris
  | en la cabecera del bloque del campo, con la cifra y el criterio en su ⓘ.
  */
  const pastillaQueToca =
    queToca && !queToca.alarma ? (
      <span className="inline-flex min-w-0 max-w-full items-center gap-0.5">
        {enVisual && tituloCampo?.pastillaEnTarjeta ? null : (
          <Pastilla color={ESTADO.neutro} titulo={queToca.titular}>
            {queToca.rotuloCifra}
          </Pastilla>
        )}
        <InfoTip etiqueta="Frente a nuestra media">
          <span className="block font-semibold">{queToca.titular}.</span>
          {verEntrenar ? <span className="mt-1 block">Sin tarea nueva; se vigila en el próximo partido.</span> : null}
          {queToca.lineas[1] ? <span className="mt-1 block">{queToca.lineas[1]}</span> : null}
        </InfoTip>
      </span>
    ) : null;
  const bloqueQueToca = (
      queToca && !queToca.alarma ? (
              enVisual ? null : <div className="mt-5">{pastillaQueToca}</div>
            ) : queToca ? (
              /* 27/12/2026 (jueces, partido): un titular de una frase y una barra con la raya de la media; la base, al ⓘ.
                 Con fuentes distintas (Opta frente al vídeo), sin color de alarma. */
              <div className={`mt-5 rounded-2xl border px-4 py-3 ${queToca.alarma && !queToca.fuentesDistintas ? "border-amber-400/40 bg-amber-400/[0.06]" : "border-white/10 bg-white/[0.03]"}`}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${queToca.alarma && !queToca.fuentesDistintas ? "text-amber-300" : "text-white/60"}`}>{verEntrenar ? queToca.rotulo : "Frente a nuestra media"}</p>
                  <InfoTip etiqueta="Frente a nuestra media: la base">{queToca.baseInfo}</InfoTip>
                  {queToca.fuentesDistintas ? <Pastilla color={ESTADO.neutro}>fuentes distintas · tendencia</Pastilla> : null}
                </div>
                <p className="mt-1 text-base font-semibold text-white sm:text-lg">{verEntrenar ? queToca.titular : queToca.frase}</p>
                <BarraConMedia
                  valor={queToca.barra.valor}
                  media={queToca.barra.media}
                  tope={queToca.barra.tope}
                  color={queToca.fuentesDistintas ? ESTADO.neutro : ORO}
                  etiqueta={`${queToca.frase} (la raya es nuestra media)`}
                />
                {(verEntrenar ? queToca.lineas.slice(1) : []).map((l, i) => (
                  <p key={i} className="mt-1 text-sm leading-relaxed text-white/75">
                    {l}
                  </p>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    limpia();
                    if (queToca.filtro.length) alternaVarios(queToca.filtro);
                    setVista("lista");
                    setVistaPantalla("detalle");
                  }}
                  className="mt-2 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-sm text-white/80 transition hover:border-[#C8A96B]/40"
                >
                  {modo === "robos" ? "Ver esos robos, uno a uno" : "Ver esas pérdidas, una a una"}
                </button>
                {/* 11/11/2026 (expertos, ronda 2): de la tarea al microciclo, donde se programa. */}
                {queToca.alarma && verEntrenar && (
                <Link
                  href="/microcycles"
                  className="ml-2 mt-2 inline-block rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-sm text-white/80 transition hover:border-[#C8A96B]/40"
                >
                  Llevarla al microciclo
                </Link>
                )}
              </div>
            ) : null
  );

  /* Tocar un punto (en el campo o en la lista de la casilla): su vídeo, Hudl y su fila. */
  const abrePunto = (id: string, origen: { currentTarget: EventTarget | null; clientX?: number; clientY?: number }) => {
    const r = paraCampo.find((x) => idDe(x) === id);

    if (!r) return;

    const opciones = opcionesDeAccion({
      video: r.video,
      opta: enlaceOptaDe(r),
      hudl: r.hudlUrl && r.hudl != null ? { url: r.hudlUrl, seg: Math.round(r.hudl) } : null,
      fila: robos.some((x) => idDe(x) === id) ? id : null,
      /* La tabla vive en su pestaña: hay que ir a ella antes. */
      aLaTabla: () => {
        setVista("lista");
        setVistaPantalla("detalle");
      },
    });

    /* Sin vídeo ni fila, el punto hace lo de siempre: filtra su cajón. */
    if (!abreMenu(origen, puntosCampo.find((p) => p.id === id)?.titulo.split("\n")[0] ?? "", opciones))
      alternaVarios([
        ["zona", zonaDe(r)],
        ["carril", r.carril],
      ]);
  };

  /*
  | 14/12/2026 (jueces, tercera vuelta): al tocar una casilla (un tercio y un
  | carril), su lista debajo del campo: minuto, quién y cómo sale, y cada fila
  | abre su vídeo, Hudl y su fila. Con puntos amontonados ya no hay que
  | acertar con el dedo.
  */
  const casilla = (filtros.zona?.length === 1 && filtros.carril?.length === 1) ? { zona: filtros.zona[0], carril: filtros.carril[0] } : null;
  const enCasilla = casilla ? [...robos].filter((r) => zonaDe(r) === casilla.zona && r.carril === casilla.carril).sort((a, b) => a.seg - b.seg) : [];

  /*
  | 17/12/2026 (estilo visual común, los tres jueces): el campo va en un Bloque
  | del kit: «¿Dónde robamos?» + ⓘ, una frase de una línea con la cifra, los
  | Heroe y el campo. La leyenda de lectura («Se lee…», «Por tercio…»), la
  | fuente y la base pasan al ⓘ; bajo el campo sólo quedan los colores (que
  | filtran) y «Toca un punto».
  */
  const porTercio =
    paraCampo.length - sinSitio > 0
      ? [...ZONAS_CAMPO]
          .reverse()
          .map((z) => {
            const n = paraCampo.filter((r) => r.carril && ZONA_EN_CAMPO[zonaDe(r)] === z).length;
            return `${dichoTercio(z)} ${n} de ${paraCampo.length - sinSitio}${n > 0 && n < 5 ? " (tendencia)" : ""}`;
          })
          .join(" · ")
      : "";
  const bloqueCampo = (
    <Bloque
      className="mt-5"
      titulo={modo === "robos" ? "¿Dónde robamos?" : "¿Dónde perdemos el balón?"}
      frase={enVisual && tituloCampo ? tituloCampo.frase : undefined}
      accion={enVisual ? pastillaQueToca : undefined}
      info={
        <>
          {enVisual && tituloCampo ? tituloCampo.info : null}
          <span className="mt-1 block">Fuente: {fuenteVista} · {robos.length} {robos.length === 1 ? T.unidadUna : T.unidad}.</span>
          <span className="mt-1 block">
            Cada {T.unidadUna} en su tercio y su carril; el color dice cómo sale, el anillo que acaba en remate o en el área. Pincha una casilla, un tercio o un carril para filtrar.
          </span>
          <span className="mt-1 block">
            Se lee: «3↑ · 5» = 8 {T.unidad} en esa casilla, 3 salen hacia delante (↑) y 5 no · {paraCampo.length - sinSitio} de {paraCampo.length} en el campo · * menos de 5 en la casilla: tendencia.
          </span>
          {porTercio ? <span className="mt-1 block">Por tercio: {porTercio}.</span> : null}
        </>
      }
    >
      {enVisual && tituloCampo?.heroes ? <div className="mb-3">{tituloCampo.heroes}</div> : null}
      {enVisual && tituloCampo?.entrenar ? <div className="mb-3">{tituloCampo.entrenar}</div> : null}
      <div className="min-w-0 overflow-hidden rounded-xl border border-white/10">
        {paraCampo.length === 0 ? (
          <p className="p-4 text-sm text-white/45 sm:p-5">{base.length === 0 ? T.vacio : T.vacioFiltro}</p>
        ) : (
          <CampoZonas
            onPunto={abrePunto}
            puntos={puntosCampo}
            zonas={ZONAS_CAMPO}
            carriles={CARRILES_CAMPO}
            resaltado={resaltado}
            onResaltar={setResaltado}
            zonasMarcadas={(filtros.zona ?? []).map((z) => ZONA_EN_CAMPO[z] ?? z)}
            carrilesMarcados={filtros.carril ?? []}
            onCajon={(zona, carril) =>
              alternaVarios([
                ["zona", ZONA_DEL_CAMPO[zona] ?? zona],
                ["carril", carril],
              ])
            }
            onZona={(zona) => alterna("zona", ZONA_DEL_CAMPO[zona] ?? zona)}
            onCarril={(carril) => alterna("carril", carril)}
            cuenta={cuentaCajon}
            unidad={{ una: T.unidadUna, varias: T.unidad }}
            ariaLabel={`Campo con ${T.unidad} por tercio y carril`}
            leyenda={
              <>
                {T.acciones.map((a) => (
                  <button
                    key={a.clave}
                    type="button"
                    onClick={() => alterna("accion", a.clave)}
                    aria-pressed={estaActivo(filtros, "accion", a.clave)}
                    title={TITULO_FILTRO}
                    style={marcaPieza(estaActivo(filtros, "accion", a.clave), hayFiltro(filtros, "accion"))}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1 transition hover:opacity-100"
                  >
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: a.color }} />
                    {a.nombre}
                  </button>
                ))}
                <span className="inline-flex items-center gap-1.5">
                  {/* 27/11/2026 (ronda 9, marketing): el anillo dibujado igual que en el campo; con la clase, en modo día no se veía. */}
                  <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" className="shrink-0"><circle cx="8" cy="8" r="6.5" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeOpacity="0.9" /><circle cx="8" cy="8" r="3.6" fill="rgba(255,255,255,0.55)" stroke="rgba(8,11,15,0.8)" strokeWidth="1" /></svg> {modo === "robos" ? "acaba en remate o en el área" : "acaba en remate o en nuestra área"}
                </span>
                {/* 20/11/2026 (ronda 4, marketing): como en faltas, que se sepa que cada punto abre su vídeo. */}
                {/* 27/12/2026 (jueces, fútbol): cómo se lee la cifra de cada casilla, a la vista y no sólo en el ⓘ. */}
                <span>«3↑ · 5»: 3 salen hacia delante y 5 no · * menos de 5, tendencia</span>
                <span className="font-semibold">Toca un punto: su vídeo, Hudl y su fila</span>
                {/* «Se lee…» y «Por tercio…», al ⓘ del bloque (17/12/2026). */}
                {/* En línea: el pie del campo es verde oscuro en los dos temas
                    y la clase se volvía tinta oscura en modo día. */}
                {sinSitio > 0 && (
                  <span style={{ color: "rgba(255,255,255,0.6)" }}>{sinSitio} sin carril anotado: no están en el campo</span>
                )}
              </>
            }
          />
        )}
        {casilla && enCasilla.length > 0 ? (
          <div className="border-t border-white/10 px-3 py-3 sm:px-4" aria-label={`${T.unidad} de la casilla`}>
            <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/60">
              {DichoZona(casilla.zona)} · {casilla.carril === "centro" ? "por el centro" : `por la ${casilla.carril}`} · {enCasilla.length} {enCasilla.length === 1 ? T.unidadUna : T.unidad}
            </p>
            <ol className="mt-2 grid min-w-0 gap-1 sm:grid-cols-2">
              {enCasilla.map((r) => (
                <li key={idDe(r)} className="min-w-0">
                  <button
                    type="button"
                    onClick={(e) => abrePunto(idDe(r), e)}
                    className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-left text-[12.5px] transition hover:border-[#C8A96B]/50"
                  >
                    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR_ACCION[r.accion] ?? ACERO }} />
                    <span className="shrink-0 font-semibold tabular-nums text-[var(--rmcf-gold-ink)]">{minutoDe(r) || reloj(r.seg)}</span>
                    <span className="min-w-0 flex-1 truncate text-white/85">
                      {jugadorDe(r) || tipoDe(r) || (modo === "robos" ? "Robo" : "Pérdida")}
                      <span className="text-white/55"> · {NOMBRE_ACCION[r.accion] ?? r.accion}</span>
                    </span>
                    {r.video ? <span aria-hidden className="shrink-0 text-[11px] text-[var(--rmcf-gold-ink)]">▶</span> : null}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
      {/* 17/11/2026 (ronda 20): por qué no coincide con Análisis de datos y con
          Opta. 20/11/2026 (ronda 4): bajo el mapa y plegada; la pantalla abre
          con la conclusión, no con el método. */}
      {enVisual && partidoElegido ? (
        <ContrasteOpta
          modo={modo}
          partido={{ rival: partidoElegido.rival, fecha: partidoElegido.fecha, jornada: partidoElegido.jornada }}
          aqui={base.length}
          deOpta={elegidoDeOpta}
        />
      ) : null}
    </Bloque>
  );

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      {menuAccion}
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          {/* 28/11/2026 (estilo, los tres jueces): `laminas-quietas`, como en faltas; «¿Y frente al rival?» salía al 35 % (revelado al hacer scroll). */}
          <div className="laminas-quietas min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader
              area="RMCF Castilla · Análisis del partido"
              title={T.titulo}
              /* 11/11/2026 (marketing): la misma cabecera en robos y en pérdidas. */
              /* 17/12/2026 (estilo visual común): la entradilla y «desde la Jn», al ⓘ; «A un toque», a «Ir a ▾» (la ficha del jugador primero). */
              aside={
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <InfoTip etiqueta={`Qué es: ${T.titulo}`}>
                    {/* 17/11/2026 (ronda 20, fútbol): con partidos de Opta, no se dice «visto en el vídeo» de todos. */}
                    <span className="block">
                      {`${T.largo}. ${
                        algunoOpta
                          ? `Cada ${T.unidadUna}, del vídeo etiquetado; los partidos aún sin etiquetar, del evento a evento de Opta.`
                          : modo === "perdidas"
                            ? "Cada pérdida, vista y etiquetada en el vídeo."
                            : "Cada robo, visto y etiquetado en el vídeo."
                      }`}
                    </span>
                    {primeraConDato && !/^J0*1$/i.test(primeraConDato.trim()) ? (
                      <span className="mt-1 block">
                        {partidosLiga} {partidosLiga === 1 ? "partido etiquetado" : "partidos etiquetados"} en vídeo, desde la {primeraConDato}: es el primer partido etiquetado {modo === "robos" ? "robo a robo" : "pérdida a pérdida"}, y las medias sólo comparan partidos etiquetados igual.
                      </span>
                    ) : null}
                  </InfoTip>
                  <IrA enlaces={[enlacesRapidos[3], ...enlacesRapidos.filter((_, i) => i !== 3)]} />
                </div>
              }
            />

            {/* 10/11/2026: «¿Por qué no coincide con Data Análisis?» baja al
                resumen, junto a las dos cifras (la nuestra y la de Opta). */}

            {/* 16/11/2026 (expertos, ronda 17): un solo sello, con el mismo
                recuento que la línea de debajo y sin la franja «incompleta». */}
            <SelloDeFechas fuente={algunoOpta ? "Vídeo etiquetado y Opta" : "Vídeo etiquetado"} fechas={fechasConDato} queEs={T.unidad} cuantos={partidosLiga} compacto pendiente="entra en cuanto su vídeo esté etiquetado o Opta publique su evento a evento" />

            {/* 17/11/2026: los partidos de lo que se ve que salen de Opta (aún sin etiquetar en Hudl). */}
            <SelloOpta className="mt-2" partidos={elegidos.filter((p) => p.robos.some(esDeOpta)).map((p) => ({ jornada: p.jornada, rival: p.rival }))} />

            {/* 30/10/2026 «desde la Jn» y 16/11/2026 «A un toque»: desde el 17/12/2026, en el ⓘ y en «Ir a ▾» de la cabecera. */}

            {/* ---------------- mandos ---------------- */}

            {/* 17/12/2026 (estilo visual común): una sola fila de mandos con el alto del kit: partido, «Nº | %» en Segmentos, los dudosos, lo revisado (Pastilla) y Visual/Detalle. */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {/* 16/11/2026 (marketing, ronda 17): un selector de partido, con
                  la última jornada por defecto, en vez de once botones. */}
              <label className="flex min-w-0 max-w-full items-center gap-2 text-xs text-white/60">
                <span className="sr-only">Partido</span>
                <select
                  value={quien}
                  onChange={(e) => setQuien(e.target.value)}
                  aria-label="Partido"
                  className="min-h-[38px] min-w-0 max-w-full rounded-xl border border-[#C8A96B]/45 bg-white/[0.03] px-3 text-xs font-semibold text-white"
                >
                  {[...partidos]
                    .sort((a, b) => b.fecha.localeCompare(a.fecha))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.jornada} · {nombreEquipo(p.rival, "corto")}
                      </option>
                    ))}
                  <option value="todos">Temporada entera</option>
                </select>
              </label>

              <Segmentos
                etiqueta="Ver en número o en %"
                valor={porcentajes ? "pct" : "num"}
                onCambia={(v) => setPorcentajes(v === "pct")}
                opciones={[
                  { k: "num", t: "Nº" },
                  { k: "pct", t: "%" },
                ]}
              />

              <Explicativo>
              <button
                type="button"
                onClick={() => setConDudosos((v) => !v)}
                title={explicativos ? T.dudosos : undefined}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-white/70 transition hover:border-white/20"
              >
                <Eye size={14} />
                {conDudosos ? "Quitar los dudosos" : "Incluir los dudosos"}
              </button>
              </Explicativo>

              {/*
                Cuánto partido lleva revisado. Mientras falten bloques, los
                totales son de esos minutos y no del partido.
              */}
              <Explicativo>
              <Pastilla color={cobertura.completo ? ESTADO.neutro : ESTADO.medio}>
                {cobertura.completo
                  ? `Revisado entero · ${cobertura.minutosVideo} min`
                  : `Revisado ${cobertura.minutosVistos} de ${cobertura.minutosVideo} min`}
              </Pastilla>
              </Explicativo>
              <ConmutadorVista vista={vistaPantalla} onCambia={setVistaPantalla} className="sm:ml-auto" />
            </div>

            {/* 10/11/2026: con sólo el partido elegido (que ya se ve encendido
                arriba) y nada más, la barra decía «37 de 37» y «Quitar filtros»:
                no sale. */}
            {(chipsVisibles.length > 0 || HAY_PRETEMPORADA) && (
            <BarraFiltros
              chips={chipsVisibles}
              onLimpiar={quitaTodo}
              cuenta={{ vistas: robos.length, total: base.length, unidad: T.unidad }}
              pretemporada={
                HAY_PRETEMPORADA
                  ? { incluida: conPretemporada, onCambiar: setConPretemporada }
                  : undefined
              }
              className="mt-3"
            />
            )}

            {!enVisual && (
            <div className="mt-4">
              <Pestanas
                etiqueta="Vistas"
                valor={vista}
                onCambia={setVista}
                opciones={[
                  { clave: "resumen", label: "Resumen", icono: LayoutDashboard },
                  { clave: "campo", label: "En el campo", icono: MapIcon },
                  { clave: "detalle", label: "Detalle", icono: BarChart3 },
                  { clave: "jugadores", label: "Por jugador", icono: Users },
                  { clave: "lista", label: modo === "robos" ? "Robo a robo" : "Pérdida a pérdida", icono: List, cuenta: robos.length },
                ]}
              />
            </div>
            )}

            {(vista === "resumen" || enVisual) && (
            <>
            {enVisual && bloqueCampo}
            {enVisual && bloqueQueToca}
            {/* 22/11/2026: el Castilla frente al rival o rivales que se elijan (Opta). */}
            {enVisual && <FrenteAlRival area={modo === "robos" ? "robos" : "perdidas"} rivalPartido={partidoElegido?.rival ?? ""} className="mt-5" radarPlegado />}
            {/* 05/12/2026 (jueces, análisis): del rival del partido, su ABP y sus goles, ya con él elegido. */}
            {enVisual && partidoElegido?.rival ? (
              /* 17/12/2026 (estilo visual común): la fila de chips, a un «Ir a ▾» con el nombre del rival. */
              <IrA
                etiqueta={`De ${nombreEquipo(partidoElegido.rival, "corto")}`}
                className="mt-2"
                enlaces={[
                  { href: `/scout-rival-abp?equipo=${encodeURIComponent(partidoElegido.rival)}`, texto: "Su ABP", icono: Shield },
                  { href: urlGolesDelEquipo(partidoElegido.rival), texto: "Sus goles", icono: Video },
                  { href: urlGolesDelEquipo(partidoElegido.rival, "contra"), texto: "Cómo le marcan", icono: Video },
                ]}
              />
            ) : null}
            {/* 17/11/2026 (ronda 19, análisis): en Visual, cada cifra frente a la media en barras, antes de «qué entrenamos». */}
            {/* 14/12/2026 (jueces, segunda vuelta): plegado; arriba ya va la referencia de los otros partidos. */}
            {enVisual && comparativa ? (
              <details className="group rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2">
                <summary className="dedo-44 cursor-pointer list-none text-[13px] font-semibold text-white/80 hover:text-white">
                  {comparativa.jornada} frente a los {comparativa.anteriores.n} anteriores, cifra a cifra <span className="text-white/45 group-open:hidden">▾ ver</span><span className="hidden text-white/45 group-open:inline">▴ plegar</span>
                </summary>
              <BarrasFrenteAMedia
                metricas={comparativa.metricas}
                anteriores={comparativa.anteriores.n}
                /* 20/11/2026 (ronda 4, análisis): cuántos de los anteriores son de Opta, en el título (cuentan distinto). */
                titulo={`${comparativa.jornada} (${comparativa.rival}${comparativa.deOpta ? ", Opta" : ""}) frente a los ${comparativa.anteriores.n} anteriores${comparativa.anteriores.opta ? ` (${comparativa.anteriores.opta} de Opta, que cuenta distinto)` : ""}`}
                /* 05/12/2026 (jueces, marketing): por qué no coincide con «¿Y frente al rival?» de arriba. */
                pie={`Aquí, sólo nuestros partidos; «¿Y frente al rival?» de arriba es Opta de toda la temporada de los dos equipos, por eso las cifras no coinciden. Los anteriores: ${comparativa.anteriores.n - comparativa.anteriores.opta} del vídeo etiquetado${comparativa.anteriores.opta ? ` y ${comparativa.anteriores.opta} de Opta` : ""}.${comparativa.deOpta ? " Este partido sale de Opta: fuentes distintas, se lee como tendencia." : ""}`}
                tendencia={comparativa.deOpta}
              />
              </details>
            ) : null}
            {/* ---------------- este partido frente a los anteriores ---------------- */}

            {/* 29/10/2026: en el móvil se deja a la derecha el ancho del botón ⋮
                flotante, que tapaba la columna DIFERENCIA («−5,3» salía «−5,»). */}
            {/* 08/11/2026: lo que pide trabajo, como titular encima de la tabla
                (antes era un renglón más de la tabla y la última conclusión). */}
            {/* 20/11/2026 (jueces, ronda 5): sin alarma, una línea; el bloque repetía una fila de las barras. */}
            {!enVisual && bloqueQueToca}

            {comparativa && !enVisual && (
              <div className="pr-12 sm:pr-0">
              <ComparativaPartido
                partido={comparativa.partido}
                anteriores={{
                  ...comparativa.anteriores,
                  rotulo:
                    comparativa.anteriores.n > 1
                      ? `media de los ${comparativa.anteriores.n} anteriores${baseDeAnteriores(comparativa.anteriores.n, comparativa.anteriores.opta)} (de ${partidos.length} en la temporada)`
                      : undefined,
                }}
                metricas={comparativa.metricas}
                nota={explicativos ? comparativa.nota : undefined}
                className="mt-5"
              />
              {/* 10/11/2026: por qué «18 de 30» y «13 de 37» no tienen la misma base. */}
              <p className="mt-2 text-[12px] leading-relaxed text-white/60">
                <b className="text-white/80">Base de cada porcentaje.</b>{" "}
                {modo === "robos" ? "«Salen hacia delante»" : "«El rival sale hacia delante»"} se cuenta sobre {comparativa.bases.juegan === comparativa.bases.total ? `los ${comparativa.bases.total}` : `los ${comparativa.bases.juegan} de ${comparativa.bases.total}`} que se juegan con pase o conducción
                {comparativa.bases.total > comparativa.bases.juegan ? ` (los otros ${comparativa.bases.total - comparativa.bases.juegan} no siguen con un pase ni una conducción)` : ""}; el remate o el área y {modo === "robos" ? "«la perdemos al momento»" : "«la recuperamos al momento»"}, sobre {comparativa.bases.conDesenlace === comparativa.bases.total ? `los ${comparativa.bases.total}` : `los ${comparativa.bases.conDesenlace} de ${comparativa.bases.total}`} con el desenlace anotado.
              </p>
              {partidoElegido && (
                <ContrasteOpta
                  modo={modo}
                  partido={{ rival: partidoElegido.rival, fecha: partidoElegido.fecha, jornada: partidoElegido.jornada }}
                  aqui={comparativa.bases.total}
                  deOpta={elegidoDeOpta}
                />
              )}
              </div>
            )}

            {/* 17/12/2026 (estilo visual común, jueces): tres a la vista, el resto plegado. */}
            <ConclusionesCortas items={[...conclusiones, lecturaSalida]} className="mt-5" />

            {/* ---------------- cifras ---------------- */}

            {/* 30/10/2026: con un solo partido el total ya está en la tabla de arriba
                (y en el filtro): la tarjeta repetía «38 robos · 1 partido» (marketing). */}
            {/* 08/11/2026: con un partido y su tabla, las tarjetas repetían las
                mismas cifras (60 %, 40 %, 16,8 s): sólo salen en temporada. */}
            {(unPartido && comparativa) || enVisual ? null : (
            <div className={`mt-5 grid grid-cols-2 gap-3 ${unPartido ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
              {unPartido ? null : (
              <Cifra
                valor={String(robos.length)}
                rotulo={T.serieTotal}
                pie={explicativos ? `en ${cobertura.minutosVistos} min revisados` : `${elegidos.length} ${elegidos.length === 1 ? "partido" : "partidos"}`}
                icono={Crosshair}
              />
              )}

              <Cifra
                valor={`${pct(adelante, jugados.length)} %`}
                rotulo={T.cifras.adelante}
                pie={`${adelante} de ${jugados.length} con pase o conducción`}
                color={COLOR_ACCION.ADELANTE}
                icono={ArrowUp}
                onClick={() => alterna("accion", "ADELANTE")}
                activo={estaActivo(filtros, "accion", "ADELANTE")}
                atenuado={hayFiltro(filtros, "accion")}
              />

              <Cifra
                valor={`${pct(jugados.length - adelante, jugados.length)} %`}
                rotulo={T.cifras.horizontal}
                pie={`${jugados.length - adelante} de ${jugados.length}`}
                color={ACERO}
                icono={ArrowLeftRight}
                onClick={() => alterna("accion", "HORIZONTAL_ATRAS")}
                activo={estaActivo(filtros, "accion", "HORIZONTAL_ATRAS")}
                atenuado={hayFiltro(filtros, "accion")}
              />

              {duracionMedia ? (
                <Cifra
                  valor={`${duracionMedia} s`}
                  rotulo={T.cifras.duracion}
                  pie={conDesenlace.length ? T.cifras.llegan(llegadas, conDesenlace.length) : undefined}
                  icono={Timer}
                />
              ) : null}
            </div>
            )}

            {/* 10/11/2026: lo que da Opta y el vídeo no (el grupo, y el partido con su definición). */}
            {!enVisual && (
            <OptaLaboratorio
              modo={modo}
              partido={partidoElegido ? { rival: partidoElegido.rival, fecha: partidoElegido.fecha, jornada: partidoElegido.jornada } : null}
            />
            )}

            </>
            )}

            {vista === "campo" && !enVisual && bloqueCampo}

            {!enVisual && vista === "detalle" && (
            <>
            {/* ---------------- qué pasa con el balón ---------------- */}

            <div className="mt-5 grid gap-4 lg:grid-cols-2">
              <Panel
                title={T.paneles.accion}
                subtitle={explicativos ? T.paneles.accionSub : undefined}
                icon={Target}
              >
                {paraAccion.length === 0 ? (
                  <p className="text-sm text-white/45">
                    {base.length === 0 ? T.vacio : T.vacioFiltro}
                  </p>
                ) : (
                  <div className="h-[280px]">
                    <ResponsiveConVistas width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={porAccion}
                          dataKey="valor"
                          nameKey="nombre"
                          innerRadius={62}
                          outerRadius={100}
                          paddingAngle={2}
                          stroke="none"
                          onClick={(_, i) => {
                            const d = porAccion[i];
                            if (d) alterna("accion", d.clave);
                          }}
                        >
                          {porAccion.map((d) => (
                            <Cell
                              key={d.clave}
                              fill={d.color}
                              {...marcaSvg(
                                estaActivo(filtros, "accion", d.clave),
                                hayFiltro(filtros, "accion"),
                              )}
                            />
                          ))}

                          <LabelList
                            dataKey="valor"
                            position="outside"
                            fill="#CBD5E1"
                            fontSize={12}
                            formatter={(v: unknown) => {
                              const n = Number(v);
                              if (!Number.isFinite(n)) return "";
                              return porcentajes
                                ? `${pct(n, paraAccion.length)} %`
                                : String(n);
                            }}
                          />
                        </Pie>

                        <Tooltip content={<Pista />} />

                        <Legend
                          verticalAlign="bottom"
                          iconType="circle"
                          onClick={(dato) => {
                            const d = porAccion.find((x) => x.nombre === dato.value);
                            if (d) alterna("accion", d.clave);
                          }}
                          formatter={(v) => {
                            const d = porAccion.find((x) => x.nombre === v);
                            return (
                              <span
                                className="text-xs text-white/60"
                                title={TITULO_FILTRO}
                                style={{
                                  ...marcaPieza(
                                    Boolean(d && estaActivo(filtros, "accion", d.clave)),
                                    hayFiltro(filtros, "accion"),
                                  ),
                                  cursor: "pointer",
                                  borderRadius: 4,
                                  padding: "0 2px",
                                }}
                              >
                                {v}
                              </span>
                            );
                          }}
                        />
                      </PieChart>
                    </ResponsiveConVistas>
                  </div>
                )}
              </Panel>

              <Panel
                title={T.paneles.zona}
                subtitle={
                  porcentajes
                    ? "Reparto dentro de cada zona"
                    : `${T.serieTotal} por zona del campo`
                }
                icon={MapIcon}
                analisis={
                  explicativos && robos.length > 3 ? (
                    <p className="mx-4 mb-4 border-l-2 border-[#C8A96B]/40 pl-3 text-[12px] leading-relaxed text-white/60 sm:mx-5">
                      {T.paneles.zonaAnalisis}
                    </p>
                  ) : undefined
                }
              >
                <div className="h-[280px]">
                  <ResponsiveConVistas width="100%" height="100%">
                    <BarChart data={porZona}>
                      <CartesianGrid stroke="#1E232A" vertical={false} />

                      <XAxis
                        dataKey="zona"
                        tick={{ fill: "#94A3B8", fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />

                      <YAxis
                        tick={{ fill: "#94A3B8", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        unit={porcentajes ? "%" : ""}
                      />

                      <Tooltip content={<Pista />} cursor={{ fill: "#ffffff08" }} />

                      <Legend
                        iconType="circle"
                        onClick={pinchaLeyenda}
                        formatter={(v) => leyenda(String(v))}
                      />

                      {/* Cada trozo se pincha y filtra por su zona Y su salida; la leyenda, sólo por la salida. */}
                      {(
                        [
                          { serie: nombreAdelante, color: COLOR_ACCION.ADELANTE, radio: [0, 0, 0, 0] },
                          { serie: nombreHorizontal, color: COLOR_ACCION.HORIZONTAL_ATRAS, radio: [0, 0, 0, 0] },
                          { serie: "Otro", color: ACERO, radio: [8, 8, 0, 0] },
                        ] as { serie: string; color: string; radio: [number, number, number, number] }[]
                      ).map(({ serie, color, radio }) => (
                        <Bar
                          key={serie}
                          dataKey={serie}
                          stackId="z"
                          fill={color}
                          radius={radio}
                          onClick={(_, i) => {
                            const z = porZona[i];
                            if (z) alternaSegmento(String(z.clave), serie);
                          }}
                        >
                          {porZona.map((z) => (
                            <Cell
                              key={String(z.clave)}
                              fill={color}
                              {...marcaSvg(segmentoActivo(String(z.clave), serie), hayZonaOSalida)}
                            />
                          ))}
                        </Bar>
                      ))}
                    </BarChart>
                  </ResponsiveConVistas>
                </div>
              </Panel>
            </div>

            {/* ---------------- desenlace y momento ---------------- */}

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <Panel
                title={T.paneles.desenlace}
                subtitle={
                  paraDesenlace.length
                    ? `${paraDesenlace.length} jugadas seguidas hasta el final`
                    : "todavía sin seguimiento completo"
                }
                icon={Crosshair}
              >
                {porDesenlace.length === 0 ? (
                  <p className="text-sm text-white/45">
                    Los bloques con seguimiento del desenlace aún no han llegado.
                  </p>
                ) : (
                  <div className="h-[280px]">
                    <ResponsiveConVistas width="100%" height="100%">
                      <BarChart data={porDesenlace} layout="vertical" margin={{ left: 24 }}>
                        <CartesianGrid stroke="#1E232A" horizontal={false} />

                        <XAxis
                          type="number"
                          tick={{ fill: "#94A3B8", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                        />

                        <YAxis
                          type="category"
                          dataKey="nombre"
                          width={140}
                          tick={{ fill: "#94A3B8", fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                        />

                        <Tooltip content={<Pista />} cursor={{ fill: "#ffffff08" }} />

                        <Bar
                          dataKey="valor"
                          name="Jugadas"
                          radius={[0, 8, 8, 0]}
                          onClick={(_, i) => {
                            const d = porDesenlace[i];
                            if (d) alterna("desenlace", d.clave);
                          }}
                        >
                          {porDesenlace.map((d) => (
                            <Cell
                              key={d.clave}
                              fill={d.color}
                              {...marcaSvg(
                                estaActivo(filtros, "desenlace", d.clave),
                                hayFiltro(filtros, "desenlace"),
                              )}
                            />
                          ))}

                          <LabelList
                            dataKey="valor"
                            position="right"
                            fill="#CBD5E1"
                            fontSize={12}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveConVistas>
                  </div>
                )}
              </Panel>

              <Panel
                title={T.paneles.cuando}
                subtitle={
                  explicativos
                    ? "Por cuartos de hora del partido (el descuento, en el último de su parte); en los partidos sin minuto, del vídeo"
                    : undefined
                }
                icon={Clock}
              >
                <div className="h-[280px]">
                  <ResponsiveConVistas width="100%" height="100%">
                    <BarChart data={porTramo}>
                      <CartesianGrid stroke="#1E232A" vertical={false} />

                      <XAxis
                        dataKey="tramo"
                        tick={{ fill: "#94A3B8", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />

                      <YAxis
                        tick={{ fill: "#94A3B8", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />

                      <Tooltip content={<Pista />} cursor={{ fill: "#ffffff08" }} />

                      <Legend
                        iconType="circle"
                        onClick={pinchaLeyenda}
                        formatter={(v) => leyenda(String(v))}
                      />

                      {/* Las dos barras de un tramo filtran por ese tramo. */}
                      {(
                        [
                          { serie: T.serieTotal, color: ACERO },
                          { serie: T.serieAdelante, color: COLOR_ACCION.ADELANTE },
                        ] as const
                      ).map(({ serie, color }) => (
                        <Bar
                          key={serie}
                          dataKey={serie}
                          fill={color}
                          radius={[8, 8, 0, 0]}
                          onClick={(_, i) => {
                            const t = porTramo[i];
                            if (t) alterna("tramo", String(t.clave));
                          }}
                        >
                          {porTramo.map((t) => (
                            <Cell
                              key={String(t.clave)}
                              fill={color}
                              {...marcaSvg(
                                estaActivo(filtros, "tramo", String(t.clave)),
                                hayFiltro(filtros, "tramo"),
                              )}
                            />
                          ))}
                        </Bar>
                      ))}
                    </BarChart>
                  </ResponsiveConVistas>
                </div>
              </Panel>
            </div>

            {/* ---------------- carriles ---------------- */}

            {porCarril.some((c) => Number(c[T.serieTotal]) > 0) && (
              <div className="mt-4">
                <Panel
                  title="Por qué carril"
                  subtitle={
                    explicativos ? "Sólo los bloques con el etiquetado ampliado" : undefined
                  }
                  icon={MapIcon}
                >
                  <div className="h-[220px]">
                    <ResponsiveConVistas width="100%" height="100%">
                      <BarChart data={porCarril}>
                        <CartesianGrid stroke="#1E232A" vertical={false} />

                        <XAxis
                          dataKey="carril"
                          tick={{ fill: "#94A3B8", fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                        />

                        <YAxis
                          tick={{ fill: "#94A3B8", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                        />

                        <Tooltip content={<Pista />} cursor={{ fill: "#ffffff08" }} />

                        <Legend
                          iconType="circle"
                          onClick={pinchaLeyenda}
                          formatter={(v) => leyenda(String(v))}
                        />

                        {/* Las dos barras de un carril filtran por ese carril. */}
                        {(
                          [
                            { serie: T.serieTotal, color: ACERO },
                            { serie: T.serieAdelante, color: COLOR_ACCION.ADELANTE },
                          ] as const
                        ).map(({ serie, color }) => (
                          <Bar
                            key={serie}
                            dataKey={serie}
                            fill={color}
                            radius={[8, 8, 0, 0]}
                            onClick={(_, i) => {
                              const c = porCarril[i];
                              if (c) alterna("carril", String(c.clave));
                            }}
                          >
                            {porCarril.map((c) => (
                              <Cell
                                key={String(c.clave)}
                                fill={color}
                                {...marcaSvg(
                                  estaActivo(filtros, "carril", String(c.clave)),
                                  hayFiltro(filtros, "carril"),
                                )}
                              />
                            ))}
                          </Bar>
                        ))}
                      </BarChart>
                    </ResponsiveConVistas>
                  </div>
                </Panel>
              </div>
            )}

            </>
            )}

            {!enVisual && vista === "jugadores" && (
            <>
            {/* ---------------- por jugador ---------------- */}

            <Conclusiones items={frasesJugador} className="mt-5" />

            <div className="mt-4">
              <Panel
                title={modo === "robos" ? "Quién roba" : "Quién pierde el balón"}
                subtitle={
                  conJugador.length === 0
                    ? undefined
                    : `${
                        quien === "todos"
                          ? `Temporada: suma de ${conJugador.length} ${conJugador.length === 1 ? "partido" : "partidos"} con jugador (${conJugador.map((p) => p.jornada).join(", ")})`
                          : `${conJugador[0].jornada} · ${nombreEquipo(conJugador[0].rival)}`
                      }${sinJugador.length ? `. ${sinJugador.map((p) => p.jornada).join(" y ")} no ${sinJugador.length === 1 ? "entra" : "entran"}: se ${sinJugador.length === 1 ? "miró" : "miraron"} a ojo y no ${sinJugador.length === 1 ? "tiene" : "tienen"} jugador` : ""}. Pulsa un nombre para filtrar la pantalla por él; pulsa una cabecera para ordenar`
                }
                icon={Users}
                bodyClassName="p-0"
              >
                {conJugador.length === 0 ? (
                  <SinJugador>
                    {base.length === 0
                      ? T.vacio
                      : quien === "todos"
                        ? "Ninguno de estos partidos tiene jugador: se miraron a ojo, imagen a imagen. El jugador sale del timeline de Hudl, desde el J4."
                        : `Este partido se miró a ojo, imagen a imagen: no tiene jugador. El jugador sale del timeline de Hudl, desde el J4.`}
                  </SinJugador>
                ) : paraJugador.every((r) => !jugadorDe(r)) ? (
                  <SinJugador>{T.vacioFiltro}</SinJugador>
                ) : (
                  <PorJugador
                    filas={paraJugador}
                    jugadorDe={jugadorDe}
                    sitioDe={sitioDe}
                    partidoDe={partidoDeFila}
                    total={{
                      rotulo: T.serieTotal,
                      explica: modo === "robos" ? "Robos del jugador con los filtros de la pantalla" : "Pérdidas del jugador con los filtros de la pantalla",
                    }}
                    columnas={columnasJugador}
                    marcados={filtros.jugador ?? []}
                    onJugador={(j) => alterna("jugador", j)}
                  />
                )}
              </Panel>

              {explicativos && conJugador.length > 0 && (
                <p className="mt-3 text-[11px] leading-relaxed text-white/40">
                  {modo === "robos"
                    ? "«Salen adelante»: lo primero tras el robo es un pase o una conducción hacia delante (el % es sobre los que se juegan). «Remate o área»: la jugada que nace del robo acaba en remate o con balón en el área rival (el % es sobre los que tienen desenlace). El campo en miniatura es el del partido de verdad: el Castilla ataca hacia la derecha y, cuanto más oro, más robos en esa casilla."
                    : "«Caras»: la posesión del rival que nace de la pérdida acaba en remate o en nuestra área (el % es sobre las que tienen desenlace). «Salen adelante»: lo primero que hace el rival es un pase o una conducción hacia delante. «Recuperada»: la volvemos a recuperar antes de que nos llegue. El campo en miniatura es el del partido de verdad: el Castilla ataca hacia la derecha y, cuanto más oro, más pérdidas en esa casilla."}
                  {fuera > 0 ? ` Con estos filtros quedan fuera ${fuera} ${fuera === 1 ? T.unidadUna : T.unidad} sin jugador.` : ""}
                  {" "}El jugador sale del timeline de Hudl (la sesión por jugador); no se mira cuántos minutos jugó cada uno.
                </p>
              )}
            </div>
            </>
            )}

            {!enVisual && vista === "lista" && (
            <>
            {/* ---------------- listado ---------------- */}

            <div className="mt-4">
              <Panel
                title={T.paneles.lista}
                subtitle={explicativos ? T.paneles.listaSub : undefined}
                icon={Crosshair}
                bodyClassName="p-0"
              >
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-[0.12em] text-white/40">
                        <th className="px-4 py-3">Min.</th>
                        {explicativos && <th className="px-4 py-3">Vídeo</th>}
                        {quien === "todos" && <th className="px-4 py-3">Partido</th>}
                        <th className="px-4 py-3">{T.paneles.columnaTipo}</th>
                        <th className="px-4 py-3">Zona</th>
                        <th className="px-4 py-3">Carril</th>
                        <th className="px-4 py-3">{T.paneles.rotuloSalida}</th>
                        <th className="px-4 py-3">Acaba en</th>
                        {explicativos && <th className="px-4 py-3">Fiabilidad</th>}
                        {explicativos && <th className="px-4 py-3">Qué pasó</th>}
                        {conVideo && <th className="px-4 py-3">Jugada</th>}
                      </tr>
                    </thead>

                    <tbody>
                      {robos.map((r) => (
                        <tr
                          key={idDe(r)}
                          data-fila-accion={idDe(r)}
                          onMouseEnter={() => setResaltado(idDe(r))}
                          onMouseLeave={() => setResaltado(null)}
                          className={`border-b border-white/5 align-top hover:bg-white/[0.02] ${
                            resaltado === idDe(r) ? "bg-[#C8A96B]/10" : ""
                          }`}
                        >
                          <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums text-white/80">
                            {(explicativos ? minutoDe(r) : minutoDe(r).replace(/\s*\([^)]*\)/, "")) || null}
                          </td>

                          {explicativos && (
                            <td className="whitespace-nowrap px-4 py-3 tabular-nums text-white/45">
                              {reloj(r.seg)}
                            </td>
                          )}

                          {quien === "todos" && (
                            <td className="whitespace-nowrap px-4 py-3 text-white/50">
                              <Filtrable activo={false} onClick={() => alternaPartido(r.partido)}>
                                {r.jornada}
                              </Filtrable>
                            </td>
                          )}

                          <td className="whitespace-nowrap px-4 py-3 text-white/70">
                            {jugadorDe(r) ? (
                              <>
                                {celda("jugador", jugadorDe(r))}
                                <span className="block text-[11px] text-white/40">
                                  {celda("tipo", tipoDe(r))}
                                </span>
                              </>
                            ) : (
                              null
                            )}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-white/60">
                            {celda("zona", zonaDe(r), DichoZona(zonaDe(r)))}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-white/40">
                            {celda("carril", r.carril)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3">
                            <button
                              type="button"
                              onClick={() => alterna("accion", r.accion)}
                              aria-pressed={estaActivo(filtros, "accion", r.accion)}
                              title={TITULO_FILTRO}
                              className="cursor-pointer rounded-full px-2 py-0.5 text-xs font-semibold"
                              style={{
                                background: `${COLOR_ACCION[r.accion] ?? ACERO}22`,
                                color: COLOR_ACCION[r.accion] ?? ACERO,
                                ...(estaActivo(filtros, "accion", r.accion)
                                  ? marcaPieza(true, true)
                                  : {}),
                              }}
                            >
                              {NOMBRE_ACCION[r.accion] ?? r.accion}
                            </button>
                          </td>

                          <td className="whitespace-nowrap px-4 py-3 text-white/60">
                            {celda(
                              "desenlace",
                              r.desenlace,
                              DESENLACES.find((d) => d.clave === r.desenlace)?.nombre ??
                                r.desenlace,
                            )}
                            {r.duracion != null ? (
                              <span className="ml-1 text-white/30">· {r.duracion}s</span>
                            ) : null}
                          </td>

                          {explicativos && (
                          <td className="whitespace-nowrap px-4 py-3 text-xs">
                            <span
                              className={
                                r.confianza === "alta"
                                  ? "text-emerald-300/80"
                                  : r.confianza === "media"
                                  ? "text-white/45"
                                  : "text-amber-300/70"
                              }
                            >
                              {celda("confianza", r.confianza)}
                            </span>
                          </td>
                          )}

                          {explicativos && (
                            <td className="min-w-[280px] px-4 py-3 text-xs leading-relaxed text-white/45">
                              {textoDe(r) || null}
                            </td>
                          )}

                          {conVideo && (
                            <td className="px-4 py-3">
                              <VerAccion
                                video={r.video}
                                hudl={r.hudlUrl && r.hudl != null ? { url: r.hudlUrl, seg: Math.round(r.hudl) } : undefined}
                                opta={enlaceOptaDe(r)}
                                que={T.verQue}
                              />
                            </td>
                          )}
                        </tr>
                      ))}

                      {robos.length === 0 && (
                        <tr>
                          <td
                            colSpan={6 + (quien === "todos" ? 1 : 0) + (explicativos ? 3 : 0) + (conVideo ? 1 : 0)}
                            className="px-4 py-8 text-center text-white/40"
                          >
                            {base.length === 0 ? T.vacio : T.vacioFiltro}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </div>

            {/* ---------------- goles ---------------- */}

            {elegidos.some((p) => p.goles.length > 0) && (
              <div className="mt-4">
                <Panel title="Goles del partido" icon={Target}>
                  <ul className="space-y-1.5 text-sm text-white/60">
                    {elegidos.flatMap((p) =>
                      p.goles.map((g) => (
                        <li key={`${p.id}-${g.seg}`}>
                          {explicativos ? (
                            <>
                              <span className="font-semibold tabular-nums text-white/80">{reloj(g.seg)}</span> · {g.texto}
                            </>
                          ) : (
                            <span className="text-white/75">{textoGolCorto(g.texto)}</span>
                          )}
                        </li>
                      )),
                    )}
                  </ul>
                </Panel>
              </div>
            )}

            </>
            )}

            <Explicativo>
              {modo === "robos" ? (
                <div className="mt-4">
                  <ComoActualizar
                    videoPorDefecto={paraActualizar?.video ?? ""}
                    partidoPorDefecto={paraActualizar?.id ?? ""}
                  />
                </div>
              ) : (
                <p className="mt-4 text-xs leading-relaxed text-white/40">
                  Las pérdidas salen solas del timeline de Hudl con el análisis del partido
                  (Ajustes → «Actualizar análisis del partido»), o a mano con{" "}
                  <code className="text-white/60">node scripts/partido/perdidas.cjs &lt;partido&gt;</code>{" "}
                  y después <code className="text-white/60">node scripts/transiciones-datos.mjs</code>.
                  Los dos primeros partidos (J2 y J3) se miraron imagen a imagen y no tienen pérdidas.
                </p>
              )}

              <p className="mt-6 text-xs leading-relaxed text-white/30">{T.criterio}</p>
            </Explicativo>
          </div>
        </section>
      </div>
    </main>
  );
}

export default PantallaTransiciones;

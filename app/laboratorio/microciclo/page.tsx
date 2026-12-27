"use client";

/**
 * CREAR O EDITAR UN MICROCICLO EN LA HOJA DE REGISTRO.
 *
 * Dos caminos (01/10/2026):
 *
 * - **Crear el siguiente**: la semana sale del calendario y, por defecto, se
 *   rellena con lo que ya está escrito en la hoja —el último microciclo con
 *   tareas, atado por MD—, así que se parte de la semana anterior y se cambia
 *   lo que toque.
 * - **Editar uno que ya está**: se elige cualquiera de la hoja, se carga con
 *   TODAS sus columnas (`registroFilas`, no el CSV) y al escribir se
 *   sustituyen sus filas en el mismo sitio. Las columnas que el editor no
 *   maneja —la evaluación y el análisis post— viajan intactas.
 *
 * La pestaña de registro de tareas es de donde come todo lo que analiza
 * microciclos —`/microcycles`, la transferencia de Data Análisis, el microciclo
 * de ABP, el calendario de micros—, y hasta ahora sólo se podía rellenar a mano
 * en Google Sheets, fila a fila. Esto la escribe desde aquí.
 *
 * ESTÁ PENSADA PARA TERMINARLA EN CINCO MINUTOS
 *
 * - **La semana viene hecha**: los días salen del calendario del Castilla, con
 *   su MD, y el número de microciclo, el rival y la fila del partido también.
 * - **Se puede copiar otra semana**: una semana se parece mucho a la anterior,
 *   así que se traen sus tareas atadas por MD —el MD-2 de aquélla al MD-2 de
 *   ésta— y se cambia lo que toque.
 * - **Las opciones son lo que ya está escrito en la hoja**, ordenado por lo que
 *   más se usa: escribir «Ataque CP» de otra manera rompe los agrupados de las
 *   pantallas que leen esto.
 * - **El borrador no se pierde**: se guarda en este navegador mientras se
 *   rellena, así que cerrar la pestaña sin querer no cuesta el trabajo.
 *
 * LO QUE NO SE MANDA NUNCA: «Carga Ponderada», «Carga cognitiva» y «Demanda
 * Cognitiva». Son fórmulas de la hoja; las filas nuevas se crean clonando la de
 * arriba para heredarlas (y de paso, el formato y las listas desplegables). Ver
 * `scripts/apps-script/registro-tareas.gs`.
 *
 * Está en obras a propósito: escribe en la hoja de verdad, así que primero se
 * mira lo que va a escribir y se pulsa a conciencia.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  CalendarClock,
  CheckCircle2,
  ArrowDown,
  ArrowUp,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  ClipboardCopy,
  Pencil,
  Copy,
  Eraser,
  ExternalLink,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  Moon,
  Dumbbell,
  Trophy,
  Sparkles,
  Undo2,
  Redo2,
  ImageDown,
  FileDown,
  MessageSquareText,
  Mail,
  Send,
  Kanban,
  ListChecks,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { useHistorial } from "@/hooks/useHistorial";
import { TableroSemana } from "@/components/microciclo/TableroSemana";
import { RejillaSemana } from "@/components/microciclo/RejillaSemana";
import { guardaPendientesMicro, leePendientesMicro } from "@/lib/laboratorio/pendientes-micro";
import { ponEnCelda, tareasDeEntreno, tipoCanonico } from "@/lib/registro/rejilla";
import { CopiarDia, type CopiaElegida } from "@/components/microciclo/CopiarDia";
import { PegarSemana } from "@/components/microciclo/PegarSemana";
import { BuscaEjercicio } from "@/components/microciclo/BuscaEjercicio";
import {
  avisosDelDia,
  camposDeEjercicio,
  catalogoDeEjercicios,
  conMinutosHabituales,
  diasDeLaHoja,
  faseHabitual,
  fechaCorta,
  minutosHabituales,
  pegaEnDia,
  sesionTipo,
  tareaDeLaHoja,
  tareasQueSePierden,
  ultimosDelMd,
  type Ejercicio,
  type MicroDeLaHoja,
  type SesionTipo,
} from "@/lib/registro/rellenar";
import { LaminaSemana, LAMINA } from "@/components/microciclo/LaminaSemana";
import {
  avisosDeLaSemana,
  conPartido,
  copiaDia,
  cuentasDeLaSemana,
  esCompeticion,
  plural,
  textoDeCuentas,
  mueveTarea as mueveTareaEnSemana,
  referenciaPorMd,
  resumenDeLaSemana,
  textoDelPartido,
} from "@/lib/registro/semana";
import { capturaNodo } from "@/lib/export/captura";
import { apodo, pdfDeHojas } from "@/lib/export/lienzos";
import { descargaEnMarcha, descargas, encargaDescarga } from "@/lib/trabajos/descargas";

import { AbpHeader, Button, Field, Notice, Panel, Select } from "@/components/abp/ui";
import { ValoracionTarea } from "@/components/registro/ValoracionTarea";
import { CamposCognitivos } from "@/components/registro/CamposCognitivos";
import { propuestaCognitiva } from "@/lib/registro/propuesta";
import type { RegistroTarea } from "@/lib/abp/registro";
import { comaDecimal, cuentaMicros, esFilaDePartido, rivalDelMicro, type CuentaMicro, type FilaCuenta } from "@/lib/microciclo/cuenta";
import { carenciaDelMicro, fasesEnContenido, filasDeCarencia, nombreCarencia, textoBaseCarencia } from "@/lib/microciclo/carencia";
import { diasDeCarga, mediasDeCargaPorMd, textoMediaMd, type TareaDeCarga } from "@/lib/microciclo/carga-md";
import { fechasDePartido } from "@/lib/microciclo/semana-de-hoy";
import { estadoDelDia } from "@/lib/sesion-dia/estado-dia";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { loadRegistro, type RegistroDataset } from "@/lib/abp/registro";
import { DiaConectado } from "@/components/sesion-dia/DiaConectado";
import { EnlacesDelRival, enlacesDelRival, useJornadasRivales } from "@/components/rivals/EnlacesDelRival";
import { Bloque, Desplegable, ESTADO, Heroe, InfoTip, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { FASES_CANON } from "@/lib/microciclo/carencia";
import { nombreCorto } from "@/lib/abp/informe-graficos";
import { mismoEquipo } from "@/lib/abp/jornada";
import { useDiasConectados } from "@/hooks/useDiasConectados";
import { aplicaPropuesta, aplicaTodasLasPropuestas, enlaza, planDeRegistro, planDeSesionNueva, propuestasDeLaSesion, sesionDeFecha, type Propuesta } from "@/lib/sesion-dia/conexion";
import {
  FASES_ABP,
  copiaDeTarea,
  copiaEstructura,
  filasDelMicro,
  microDeFilas,
  minutosAbp,
  minutosDe,
  renumera,
  revisaMicro,
  sugerenciasDelRegistro,
  tareaDeCompeticion,
  tareaEnBlanco,
  tareaVacia,
  tareasQueSeEscriben,
  fechaIsoDeHoja,
  type MicroNuevo,
  type SesionNueva,
  type Sugerencias,
  type TareaNueva,
} from "@/lib/registro/hoja";
import {
  alrededorDe,
  diaLargoDelCalendario,
  horaDelCalendarioLocal,
  soloDia,
  type PartidoCastilla,
  type PartidoNuestro,
} from "@/lib/castilla/calendario";
import { cargaCalendario } from "@/hooks/useCalendario";
import { diaKeyDe, etiquetaDia } from "@/lib/abp/ventana";
import { confirmar } from "@/lib/avisos";

const DIA_MS = 86_400_000;

/*
| EL MD QUE SE LEE, EL DE LOS CALENDARIOS (10/12/2026, jueces de fútbol). El
| lunes 14 salía MD-6 aquí y MD+2 en /micro_calendar y /calendar_general.
| Manda la regla común (lib/microciclo/semana-de-hoy.ts, mdDelCalendario): el
| día después del partido es MD+1 y el siguiente, MD+2, si el próximo partido
| queda a más de dos días. Sólo cambia el rótulo: la hoja guarda su MD.
*/
function mdVisto(fecha: string, md: string, fechaPost: string | null | undefined) {
  if (!fechaPost) return md;
  if (fecha === fechaPost) return "MD+1";

  const n = /^MD-(\d+)$/.exec(md.trim().toUpperCase().replace(/\s+/g, ""));
  const segundo = new Date(Date.parse(`${fechaPost}T12:00:00Z`) + DIA_MS).toISOString().slice(0, 10);

  return n && Number(n[1]) > 2 && fecha === segundo ? "MD+2" : md;
}

const TEMPORADA = "2026 - 2027";

/** Lo habitual en la hoja: cuatro tareas por sesión y unos 50′. */
const TAREAS_POR_SESION = 4;

const MINUTOS_HABITUALES = { minimo: 35, maximo: 75 };

/** El borrador vive aquí mientras se rellena. */
const BORRADOR = "rmcf-microciclo-borrador";

/**
 * Los días del microciclo, del calendario.
 *
 * Del día siguiente al partido anterior hasta el del próximo, los dos
 * incluidos. El día de después del partido se propone vacío —descanso— y el
 * día del partido trae su fila de competición, que es como está escrito en la
 * hoja toda la temporada.
 */
type DiaVentana = { fecha: string; dia: string; md: string; esPartido: boolean; postPartido: boolean };

/**
 * La semana propuesta en barras (17/11/2026, r20, jueces): lo primero que se
 * ve, encima de los interruptores. Cada día de entreno, la carga media de su
 * MD en la temporada (UA = minutos × intensidad); el libre, vacío; el partido,
 * en oro sin barra. El titular dice el día que más carga.
 */
/*
| 28/11/2026 (jueces, estilo): el gráfico lleva su eje (UA) y una referencia:
| la media de un día de entreno de la temporada (todas las MD, pesadas por sus
| días), en línea discontinua. Cada barra va en ámbar si su MD carga por encima
| de esa media y en verde si por debajo. El partido ya no es una barra beige
| vacía: es un trofeo con «partido». Pulsar una barra pasa el día a entreno o
| a libre (lo mismo que los interruptores de las tarjetas, que siguen debajo).
*/
function BarrasSemana({
  dias,
  cargaMd,
  libres,
  onCambia,
  fechaPost,
}: {
  dias: { fecha: string; md: string; esPartido: boolean }[];
  cargaMd?: Map<string, { ua: number; n: number }> | null;
  libres: Set<string>;
  /** Si llega, cada barra es un botón: entreno ↔ libre. */
  onCambia?: (fecha: string, libre: boolean) => void;
  fechaPost?: string | null;
}) {
  if (!cargaMd || !dias.length) return null;

  /*
  | 14/12/2026 (2.ª vuelta, marketing): los días libres de más de 6 antes del
  | partido (la semana libre, «lun 21 a dom 27») no se dibujan como barras
  | vacías: el gráfico enseña sólo la semana del partido, como las tarjetas de
  | debajo. Si alguno pasa a entreno, vuelve a salir.
  */
  const fechaPartido = dias.find((d) => d.esPartido)?.fecha ?? "";
  const esLejano = (d: { fecha: string; esPartido: boolean }) =>
    Boolean(fechaPartido) && !d.esPartido && libres.has(d.fecha) && Date.parse(`${fechaPartido}T12:00:00Z`) - Date.parse(`${d.fecha}T12:00:00Z`) > 6 * 86_400_000;
  const lejanos = dias.filter(esLejano);
  const diasVistos = lejanos.length >= 2 ? dias.filter((d) => !esLejano(d)) : dias;

  const filas = diasVistos.map((d) => {
    /* 05/12/2026: el MD+1 con la media de los MD+1 (la misma que su tarjeta). */
    const c = !d.esPartido ? cargaMd.get(normalizaMd(d.fecha === fechaPost ? "MD+1" : d.md)) : undefined;

    return { ...d, libre: libres.has(d.fecha), ua: c && !libres.has(d.fecha) ? c.ua : 0, base: c?.ua ?? 0, n: c?.n ?? 0 };
  });
  const pico = [...filas].sort((a, b) => b.ua - a.ua)[0];

  if (!pico || pico.ua <= 0) return null;

  /* La media de un día de entreno de la temporada: cada MD pesa por sus días. */
  const valores = [...cargaMd.values()].filter((c) => c.ua > 0 && c.n > 0);
  const diasBase = valores.reduce((s, c) => s + c.n, 0);
  const media = diasBase > 0 ? Math.round(valores.reduce((s, c) => s + c.ua * c.n, 0) / diasBase) : 0;
  /* Holgura arriba para la cifra de la barra más alta. */
  const tope = Math.max(1, ...filas.map((f) => f.ua), media) * 1.18;
  const alto = (ua: number) => `${Math.min(100, (100 * ua) / tope)}%`;
  const diaCorto = (fecha: string) => etiquetaDia(fecha).split(" ")[0].slice(0, 3).toLocaleLowerCase("es");

  return (
    <figure className="mb-3 min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3" aria-label="Carga de la semana propuesta">
      {/* 17/12/2026 (estilo visual común): el titular en una línea con su cifra; la base y la leyenda larga, al ⓘ. */}
      <figcaption className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold text-white">
        <span className="min-w-0">
          Más carga el {etiquetaDia(pico.fecha).split(" ")[0]} ({pico.md}): <span className="font-mono tabular-nums">≈ {pico.ua} UA</span>
        </span>
        <InfoTip etiqueta="Cómo se lee: carga de la semana">
          UA = unidades de carga (minutos × intensidad). Cada barra es la carga media de su MD en la temporada ({pico.md}: media de {pico.n} días). La media de cada MD sale de los {diasBase} días ya entrenados esta temporada con carga apuntada; la raya discontinua es la media de un día de entreno. Oro: por encima de esa media; gris: por debajo.
          {onCambia ? " Pulsa una barra para pasar el día a entreno o libre." : ""}
          {lejanos.length >= 2 ? ` Los ${lejanos.length} días libres anteriores (${etiquetaDia(lejanos[0].fecha)} a ${etiquetaDia(lejanos[lejanos.length - 1].fecha)}) no se dibujan.` : ""}
        </InfoTip>
      </figcaption>

      <div className="mt-2 flex min-w-0 gap-1.5">
        {/* El eje: la unidad arriba y el cero abajo. */}
        <div className="flex h-28 w-7 shrink-0 flex-col justify-between text-right text-[12px] tabular-nums text-white/55" aria-hidden>
          <span className="font-semibold">UA</span>
          <span>0</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative h-28 border-b border-l border-white/15">
            {media > 0 ? (
              /* 27/12/2026 (jueces): el rótulo tapaba la cifra del martes en el móvil; en el gráfico sólo la raya, su cifra va a la leyenda. */
              <div className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-white/45" style={{ bottom: alto(media) }} aria-hidden />
            ) : null}

            <ul className="absolute inset-0 flex items-end gap-1.5 px-1">
              {filas.map((f) => {
                const sobre = media > 0 && f.ua > media;
                const rotulo = f.esPartido
                  ? "Partido"
                  : f.libre
                    ? `${f.md}: libre${f.base ? ` (de media, ≈ ${f.base} UA)` : ""}`
                    : `${f.md}: ≈ ${f.ua} UA (media de ${f.n} días)${media ? `, ${sobre ? "por encima" : "por debajo"} de la media de un día de entreno` : ""}`;
                const barra = f.esPartido ? (
                  <Trophy size={14} className="mb-1 text-[#C8A96B]" aria-hidden />
                ) : f.libre ? (
                  <span className="block h-1.5 w-full max-w-[40px] rounded-t-sm border border-dashed border-white/30" />
                ) : (
                  <>
                    <span className="font-mono text-[12px] font-semibold tabular-nums text-white/80">{f.ua}</span>
                    {/* 17/12/2026 (estilo visual común): oro por encima de la media, gris tinta por debajo (antes ámbar y verde inventados). */}
                    <span
                      /* 27/12/2026 (jueces): bg-white/30 (la /25 no se traducía en modo día y la barra no se veía). */
                      className={`block w-full max-w-[40px] rounded-t-md ${sobre ? "" : "bg-white/30"}`}
                      style={{ height: alto(f.ua), background: sobre ? ORO_CP : undefined }}
                    />
                  </>
                );

                return (
                  <li key={f.fecha} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={rotulo}>
                    {onCambia && !f.esPartido ? (
                      <button
                        type="button"
                        onClick={() => onCambia(f.fecha, !f.libre)}
                        aria-pressed={!f.libre}
                        aria-label={`${etiquetaDia(f.fecha)}, ${rotulo}. Pulsa para pasarlo a ${f.libre ? "entreno" : "libre"}`}
                        className="flex h-full w-full flex-col items-center justify-end gap-0.5 rounded-t-md transition hover:bg-white/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]"
                      >
                        {barra}
                      </button>
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-end gap-0.5">{barra}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* 20/11/2026 (jueces): «MD-4» se partía en dos líneas a 390 px. */}
          <ul className="mt-1 flex gap-1.5 px-1" aria-hidden>
            {filas.map((f) => (
              <li key={f.fecha} className="min-w-0 flex-1 text-center leading-tight">
                <span className="block truncate text-[12px] text-white/55">{diaCorto(f.fecha)}</span>
                <span className={`block whitespace-nowrap text-[12px] font-semibold ${f.esPartido ? "text-[#C8A96B]" : "text-white/70"}`}>
                  {f.esPartido ? "partido" : f.libre ? "libre" : mdVisto(f.fecha, f.md, fechaPost)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {media > 0 ? (
        /* 17/12/2026 (estilo visual común): la leyenda en una línea; la base, al ⓘ del titular. */
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/60">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: ORO_CP }} aria-hidden /> por encima de la media
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-white/30" aria-hidden /> por debajo
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-3 border-t border-dashed border-white/45" aria-hidden /> raya = media de un día, <span className="font-mono tabular-nums">≈ {media} UA</span>
          </span>
          <span className="font-mono tabular-nums text-white/50">base: {diasBase} días</span>
        </p>
      ) : null}
    </figure>
  );
}

/** Los días que abarca el microciclo, con su MD, sin tareas todavía. */
function diasDeVentana(proximo: PartidoNuestro, anterior: PartidoNuestro | null): DiaVentana[] {
  const partido = soloDia(proximo.cuando);

  const desde = anterior ? soloDia(anterior.cuando) : "";

  const dias: string[] = [];

  const inicio = desde
    ? Date.parse(`${desde}T12:00:00Z`) + DIA_MS
    : Date.parse(`${partido}T12:00:00Z`) - 5 * DIA_MS;

  for (let momento = inicio; momento <= Date.parse(`${partido}T12:00:00Z`); momento += DIA_MS) {
    dias.push(new Date(momento).toISOString().slice(0, 10));
  }

  /*
  | TODOS los días que hay entre un partido y el siguiente (10/10/2026).
  |
  | Antes se recortaba a los últimos siete —«un microciclo largo no cabe en
  | el plan de ABP»— y una semana de viernes a domingo, que son nueve días,
  | perdía el sábado y el domingo de después del partido: justo los que hay
  | que decidir si son libres. El plan de ABP sigue guardando un día por
  | letra y se apaña con los siete últimos; aquí lo que importa es que la
  | hoja de registro tenga cada día con su fecha. Sólo se acota un parón
  | largo (selección, Navidad) a dos semanas.
  */
  const ultimos = dias.slice(-14);

  return ultimos.map((fecha, indice) => {
    const md = Math.round(
      (Date.parse(`${partido}T12:00:00Z`) - Date.parse(`${fecha}T12:00:00Z`)) / DIA_MS,
    );

    return {
      fecha,
      dia: diaKeyDe(fecha),
      md: md === 0 ? "MD" : `MD-${md}`,
      esPartido: md === 0,
      postPartido: indice === 0 && Boolean(desde) && ultimos.length > 4,
    };
  });
}

/**
 * Cuántas semanas de liga de la temporada entrenan cada MD (16/11/2026,
 * jueces): la propuesta de días sale de ahí, no de «todo entreno».
 */
export type UsoDeMd = {
  base: number;
  veces: Map<string, number>;
  /** Si se contó sólo con semanas de la misma duración, cuántos días tienen (17/11/2026). */
  dias?: number;
  /** Los días de la semana que se prepara. */
  diasSemana?: number;
};

/** Con menos semanas de liga que éstas no se propone por lo entrenado: sólo libre el MD+1. */
const BASE_USO_MD = 5;

const normalizaMd = (md: string) => md.trim().toUpperCase().replace(/\s+/g, "");

/**
 * Lo que se propone libre si nadie dice otra cosa: el día después del
 * partido y, con base (5 semanas de liga o más), los MD que se entrenan en
 * menos de la mitad de las semanas de la temporada.
 */
const libresPorDefecto = (dias: DiaVentana[], uso?: UsoDeMd | null) =>
  dias
    .filter(
      (uno) =>
        !uno.esPartido &&
        (uno.postPartido || (uso && uso.base >= BASE_USO_MD ? (uso.veces.get(normalizaMd(uno.md)) ?? 0) * 2 < uso.base : false)),
    )
    .map((uno) => uno.fecha);

/**
 * Las sesiones del microciclo, con los días libres que se han marcado antes.
 *
 * El día del partido trae su fila de competición, que es como está escrito en
 * la hoja toda la temporada; los libres van sin tareas y los de entreno con
 * cuatro huecos, que no se escriben mientras sigan vacíos.
 */
function armaSesiones(
  proximo: PartidoNuestro,
  anterior: PartidoNuestro | null,
  libres?: string[],
): SesionNueva[] {
  const dias = diasDeVentana(proximo, anterior);
  const marcados = new Set(libres ?? libresPorDefecto(dias));

  return dias.map((uno) => {
    if (uno.esPartido) return { fecha: uno.fecha, dia: uno.dia, md: uno.md, tareas: [tareaDeCompeticion(uno.dia)] };

    if (marcados.has(uno.fecha)) return { fecha: uno.fecha, dia: uno.dia, md: uno.md, tareas: [], libre: true };

    return {
      fecha: uno.fecha,
      dia: uno.dia,
      md: uno.md,
      tareas: Array.from({ length: TAREAS_POR_SESION }, (_, i) => tareaVacia(uno.dia, i + 1)),
    };
  });
}

/** «lunes 26» → «Lunes 26», para los títulos. */
const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

/* ------------------------------------------------------------------ */
/*  LOS DÍAS: ENTRENO O LIBRE                                          */
/* ------------------------------------------------------------------ */

/**
 * La tira de días de la semana, para marcar cuáles son libres.
 *
 * Se usa antes de crear el microciclo —para que la semana nazca ya con sus
 * libres— y después, para cambiar de idea sin rehacer nada.
 */
function TiraDias({
  dias,
  libres,
  onCambia,
  fechaPost,
  uso,
  cargaMd,
  plegableEnMovil = false,
}: {
  /** 28/11/2026 (jueces, estilo): en el móvil las tarjetas se pliegan; el gráfico de encima ya cambia entreno/libre. */
  plegableEnMovil?: boolean;
  /** UA media de cada MD en la temporada (17/11/2026): una barra por día. */
  cargaMd?: Map<string, { ua: number; n: number }>;
  dias: { fecha: string; md: string; esPartido: boolean }[];
  libres: Set<string>;
  onCambia: (fecha: string, libre: boolean) => void;
  /** El día siguiente al partido anterior: se rotula MD+1, como en el resto de la plataforma. */
  fechaPost?: string | null;
  /** En cuántas semanas de liga se entrena cada MD (con base suficiente). */
  uso?: UsoDeMd | null;
}) {
  const [abiertas, setAbiertas] = useState(false);
  const plegadas = plegableEnMovil && !abiertas;
  /*
  | 14/12/2026 (jueces de marketing): con dos semanas a la vista, los días
  | lejanos (más de 6 antes del partido) que van libres eran una fila de «0 de
  | 23 semanas de liga». Se pliegan tras un botón; si alguno pasa a entreno
  | (aquí o en el gráfico de encima), vuelve a salir.
  */
  const [verLejanos, setVerLejanos] = useState(false);
  const fechaPartido = dias.find((d) => d.esPartido)?.fecha ?? "";
  const esLejano = (uno: { fecha: string; esPartido: boolean }) =>
    Boolean(fechaPartido) && !uno.esPartido && libres.has(uno.fecha) && Date.parse(`${fechaPartido}T12:00:00Z`) - Date.parse(`${uno.fecha}T12:00:00Z`) > 6 * 86_400_000;
  const lejanos = dias.filter(esLejano);
  const diasVistos = verLejanos || lejanos.length < 2 ? dias : dias.filter((d) => !esLejano(d));

  return (
    /* Tantas casillas como días haya: nueve de viernes a domingo, siete de
       domingo a domingo. En móvil, de dos en dos. 16/11/2026 (jueces): con
       casillas de 150 px como mínimo —a 118 px «Entreno | Libre» se pisaban
       a 1440—; si no caben en una fila, pasan a dos. */
    /* max-md:pr-12 (17/11/2026, jueces): el botón flotante ⋮ caía sobre una casilla en el móvil. */
    /* 20/11/2026 (jueces): a 390 px «Entreno / Libre» se salía de la tarjeta y a 1440 el sábado se cortaba: una columna en el móvil y rejilla que envuelve (3-4 por fila). */
    /* 20/11/2026 (fútbol, ronda 5): sin el pr-12 del móvil, que dejaba una franja vacía a la derecha; casillas a todo lo ancho. */
    <div className="w-full min-w-0 space-y-1.5">
    {plegableEnMovil ? (
      <button
        type="button"
        onClick={() => setAbiertas((v) => !v)}
        aria-expanded={abiertas}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1 text-[13px] font-semibold text-white/80 sm:hidden"
      >
        {abiertas ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}
        {abiertas ? "Plegar los días" : `Día a día (${dias.length})`}
      </button>
    ) : null}
    {lejanos.length >= 2 ? (
      <button
        type="button"
        onClick={() => setVerLejanos((v) => !v)}
        aria-expanded={verLejanos}
        className={`${plegadas ? "hidden sm:inline-flex" : "inline-flex"} min-h-9 items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1 text-[12px] font-semibold text-white/70 hover:text-white`}
      >
        {verLejanos ? <ChevronDown size={13} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
        {verLejanos ? "Plegar los días lejanos" : `${lejanos.length} días libres antes de la semana del partido (${etiquetaDia(lejanos[0].fecha)} a ${etiquetaDia(lejanos[lejanos.length - 1].fecha)})`}
      </button>
    ) : null}
    <div className={`${plegadas ? "hidden sm:grid" : "grid"} w-full grid-cols-1 gap-2 min-[480px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4`}>
      {diasVistos.map((uno) => {
        const libre = libres.has(uno.fecha);
        /* 05/12/2026 (jueces): el día después del partido lleva la media de los MD+1, no la del MD que tenga en la hoja («≈ 295 UA · 4 MD-5» en un MD+1). */
        const mdCarga = uno.fecha === fechaPost ? "MD+1" : uno.md;
        const carga = !uno.esPartido ? cargaMd?.get(normalizaMd(mdCarga)) : undefined;
        const maxCarga = Math.max(1, ...[...(cargaMd?.values() ?? [])].map((c) => c.ua));

        return (
          <div
            key={uno.fecha}
            className={`w-full min-w-0 rounded-xl border px-3 py-2.5 transition ${
              uno.esPartido
                ? "border-[#C8A96B]/50 bg-[#C8A96B]/10"
                : libre
                  ? "border-white/10 bg-white/[0.02]"
                  : "border-white/20 bg-white/[0.05]"
            }`}
          >
            <p className="text-[14px] font-semibold capitalize text-white/90">{etiquetaDia(uno.fecha)}</p>
            {/*
            | 11/11/2026: el día de después del partido se lee MD+1 (recuperación),
            | como en la portada y en Mis tareas. Sólo cambia el rótulo: si ese día
            | se entrena, la fila de la hoja lleva su MD de siempre.
            */}
            {/* 14/12/2026 (2.ª vuelta, marketing): la letra de la tarjeta, de 11-12 a 13 px. */}
            <p className="text-[13px] text-white/60" title={!uno.esPartido && uso ? `Se entrena en ${uso.veces.get(normalizaMd(uno.md)) ?? 0} de ${uso.base} semanas de liga de la temporada` : undefined}>
              {uno.fecha === fechaPost ? <span title={`En la hoja: ${uno.md}`}>MD+1 · recuperación</span> : mdVisto(uno.fecha, uno.md, fechaPost) !== uno.md ? <span title={`En la hoja: ${uno.md}`}>{mdVisto(uno.fecha, uno.md, fechaPost)}</span> : uno.md}
              {/* 17/12/2026 (estilo visual común, fútbol): una sola base por tarjeta, la de la carga (la del gráfico); las semanas de liga que entrenan este MD, al pasar el ratón (y al ⓘ del bloque). */}
              {!uno.esPartido && uso ? (
                <span className="sr-only">
                  {" "}
                  · {uso.veces.get(normalizaMd(uno.md)) ?? 0} de {uso.base} semanas de liga
                </span>
              ) : null}
            </p>
            {/* La carga media de ese MD en la temporada; atenuada si el día va libre. */}
            {carga ? (
              <div className={`mt-1.5 ${libre ? "opacity-40" : ""}`} title={`${mdCarga}: ${carga.ua} UA de media en ${carga.n} días de la temporada`}>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-[#C8A96B]" style={{ width: `${(100 * carga.ua) / maxCarga}%` }} />
                </div>
                {/* 17/11/2026 (r20, jueces): contra qué se compara, en la propia tarjeta. */}
                <p className="mt-0.5 text-[13px] tabular-nums text-white/70">
                  {/* 27/11/2026 (jueces): «19 de 19» y «media de 20 MD-1» no son la misma población; se dice cuál es cada una. */}
                  {/* 27/11/2026 (marketing, ronda 9): la base, una vez debajo de la rejilla; aquí sólo la cifra y cuántos días. */}
                  {/* 27/12/2026: el mismo texto que /micro_calendar («≈ 162 UA · media de 20 MD-1»). */}
                  <span className="font-mono">{textoMediaMd(mdCarga, carga)}</span>
                  {carga.n < 5 ? (
                    <span className="ml-1.5 align-middle">
                      <Pastilla color={ESTADO.neutro} titulo={`Sólo ${carga.n} días de base`}>tendencia</Pastilla>
                    </span>
                  ) : null}
                </p>
              </div>
            ) : null}

            {uno.esPartido ? (
              <p className="mt-2 flex items-center gap-1 text-[13px] font-medium text-[#C8A96B]">
                <Trophy size={13} aria-hidden /> Partido
              </p>
            ) : (
              /* 17/12/2026 (estilo visual común): Entreno / Libre con el selector del kit (Segmentos), a todo el ancho de la tarjeta. */
              <div className="mt-2 [&>div]:flex [&>div]:w-full [&_button]:flex-1 [&_button]:justify-center">
                <Segmentos
                  etiqueta={`${etiquetaDia(uno.fecha)}: entreno o libre`}
                  valor={libre ? "libre" : "entreno"}
                  onCambia={(v) => onCambia(uno.fecha, v === "libre")}
                  opciones={[
                    { k: "entreno", t: <><Dumbbell size={11} aria-hidden /> Entreno</> },
                    { k: "libre", t: <><Moon size={11} aria-hidden /> Libre</> },
                  ]}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
    {/* 17/12/2026 (estilo visual común): la nota de la barra de cada día pasa al ⓘ del bloque B. */}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LOS PASOS                                                          */
/* ------------------------------------------------------------------ */

const PASOS = [
  { titulo: "La semana", detalle: "Días libres y semana de partida" },
  { titulo: "El contenido", detalle: "Tareas, tiempos e intensidad de cada día" },
  { titulo: "Revisar y escribir", detalle: "Carga de la semana y «Escribir en la hoja»" },
] as const;

/*
| «Paso 1 de 3» (11/11/2026): los tres pasos eran tres cajas iguales y
| parecían pestañas que se podían pulsar. Ahora es un avance: una barra, el
| paso de ahora resaltado, los hechos con su marca y los que faltan con
| candado y lo que los abre. No se pulsa nada: es una guía.
*/
function Pasos({ actual }: { actual: 1 | 2 | 3 }) {
  return (
    <nav aria-label="Avance del microciclo" className="rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50">
          Paso {actual} de {PASOS.length}
        </p>
        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-white/10" aria-hidden>
          <div className="h-full rounded-full bg-[#C8A96B]" style={{ width: `${(actual / PASOS.length) * 100}%` }} />
        </div>
      </div>

      <ol className="mt-2.5 grid gap-2 sm:grid-cols-3">
        {PASOS.map((paso, i) => {
          const n = i + 1;
          const hecho = n < actual;
          const ahora = n === actual;

          return (
            <li key={paso.titulo} aria-current={ahora ? "step" : undefined} className="flex min-w-0 items-start gap-2">
              <span
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  hecho
                    ? "bg-white/10 text-white/80"
                    : ahora
                      ? "bg-[#C8A96B] text-black"
                      : "border border-dashed border-white/20 text-white/40"
                }`}
              >
                {/* 16/11/2026 (jueces): sin candado ni «(bloqueado)»; los pasos que vienen, en gris con lo que llevan. */}
                {hecho ? <CheckCircle2 size={13} aria-hidden /> : n}
              </span>
              <div className="min-w-0">
                <p className={`text-[13px] font-semibold ${ahora ? "text-white" : hecho ? "text-white/75" : "text-white/45"}`}>
                  {paso.titulo}
                  <span className="sr-only">{hecho ? " (hecho)" : ahora ? " (ahora)" : " (después)"}</span>
                </p>
                <p className="text-[12px] text-white/45">{hecho ? "Hecho" : paso.detalle}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/*  UNA TAREA                                                          */
/* ------------------------------------------------------------------ */

function FilaTarea({
  tarea,
  sugerencias,
  historico,
  onCambia,
  onDuplicar,
  onQuitar,
  onSubir,
  onBajar,
  conValoracion,
  catalogo,
  md,
}: {
  tarea: TareaNueva;
  sugerencias: Sugerencias;
  /** Los ejercicios de la hoja, para rellenar la tarea entera de una vez. */
  catalogo: Ejercicio[];
  /** El MD del día: sus ejercicios salen primero. */
  md: string;
  /**
   * La nota y el análisis post son de DESPUÉS de la sesión: en un día que
   * todavía no ha llegado sólo ocupan sitio (21/10/2026). Salen en los días
   * ya pasados, o si la tarea ya trae su valoración.
   */
  conValoracion: boolean;
  /** Las tareas de la hoja: de ellas sale la propuesta de los campos de la demanda cognitiva. */
  historico: RegistroTarea[];
  onCambia: (cambio: Partial<TareaNueva>) => void;
  onDuplicar: () => void;
  onQuitar: () => void;
  /** Sin función, el botón no sale: la primera no sube, la última no baja. */
  onSubir?: () => void;
  onBajar?: () => void;
}) {
  const [abierta, setAbierta] = useState(false);

  const numero = (valor: string) => Math.max(0, Math.round(Number(valor) || 0));

  const esAbp = FASES_ABP.includes(tarea.fase);

  /* La propuesta se rehace al cambiar lo que define la tarea, no con cada número que se teclea. */
  const propuesta = useMemo(
    () => propuestaCognitiva({ formato: tarea.formato, tipoTarea: tarea.tipoTarea, contenidoPrincipal: tarea.contenidoPrincipal, contenidoSecundario: tarea.contenidoSecundario, fase: tarea.fase }, historico),
    [tarea.formato, tarea.tipoTarea, tarea.contenidoPrincipal, tarea.contenidoSecundario, tarea.fase, historico],
  );

  /* Lo que suele durar esta tarea (su ejercicio o su tipo): va de pista en el campo vacío, nunca como dato. */
  const habitual = useMemo(
    () => minutosHabituales(tarea, catalogo),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo cambia con lo que define la tarea
    [tarea.tipoTarea, tarea.contenidoPrincipal, tarea.contenidoSecundario, tarea.formato, catalogo],
  );

  const esPartido = /-COMP$/i.test(tarea.tarea);

  return (
    <div
      className={`rounded-xl border p-2.5 ${
        esAbp ? "border-[#C8A96B]/25 bg-[#C8A96B]/[0.04]" : "border-white/[0.07] bg-white/[0.02]"
      }`}
    >
      {/* Rellenar la tarea entera con un ejercicio ya hecho (02/11/2026). */}
      {!esPartido && (
        <div className="mb-2">
          <BuscaEjercicio
            catalogo={catalogo}
            md={md}
            onElige={(ejercicio) => {
              onCambia(camposDeEjercicio(ejercicio, tarea));
              toast.success("Tarea rellenada", {
                description: `Como la última vez${/^\d{4}-/.test(ejercicio.ultima) ? ` (${fechaCorta(ejercicio.ultima)})` : ""}.${ejercicio.tiempo > 0 && !tarea.tiempo ? ` Suele durar ${ejercicio.tiempo}′.` : ""}`,
              });
            }}
          />
        </div>
      )}

      <div className="grid gap-2 md:grid-cols-[86px_1.3fr_1fr_76px_76px_76px_128px] md:items-end">
        <Field label="Tarea" value={tarea.tarea} onChange={(v) => onCambia({ tarea: v })} />

        <Field
          label="Tipo de tarea"
          value={tarea.tipoTarea}
          onChange={(v) => {
            /* Al elegir un tipo conocido con la fase vacía, se propone la fase con la que más se ha escrito. */
            const fase = !tarea.fase && sugerencias.tipos.includes(v) ? faseHabitual(v, catalogo) : "";

            onCambia(fase ? { tipoTarea: v, fase } : { tipoTarea: v });
          }}
          suggestions={sugerencias.tipos}
          placeholder="Rondo Complejo"
        />

        <Select
          label="Fase"
          value={tarea.fase}
          options={["", ...sugerencias.fases]}
          onChange={(v) => onCambia({ fase: v })}
        />

        <Field
          label="Tiempo"
          type="number"
          value={tarea.tiempo ? String(tarea.tiempo) : ""}
          onChange={(v) => onCambia({ tiempo: numero(v) })}
          placeholder={habitual ? `${habitual.tiempo}′` : undefined}
        />

        {/*
        | Hasta 10, no hasta 5 (21/10/2026). La cabecera de la hoja dice
        | «(1-5)», pero el cuerpo técnico puntúa del 1 al 10 toda la temporada
        | (en la hoja hay 85 tareas con intensidad 6-10). Con el tope en 5,
        | retocar un 9 al editar lo dejaba en 5 y la carga caía a la mitad.
        */}
        <Field
          label="Int."
          type="number"
          value={tarea.intensidad ? String(tarea.intensidad) : ""}
          onChange={(v) => onCambia({ intensidad: Math.min(10, numero(v)) })}
          placeholder={habitual && habitual.intensidad > 0 ? String(habitual.intensidad) : undefined}
        />

        <Field
          label="Cog."
          type="number"
          value={tarea.exigCog ? String(tarea.exigCog) : ""}
          onChange={(v) => onCambia({ exigCog: Math.min(10, numero(v)) })}
        />

        <div className="mb-1 flex gap-1">
          <button
            type="button"
            onClick={onSubir}
            disabled={!onSubir}
            title="Subir esta tarea"
            className="flex h-9 w-7 items-center justify-center rounded-lg text-white/30 transition hover:bg-white/[0.06] hover:text-white/70 disabled:opacity-20"
          >
            <ArrowUp size={14} aria-hidden />
          </button>

          <button
            type="button"
            onClick={onBajar}
            disabled={!onBajar}
            title="Bajar esta tarea"
            className="flex h-9 w-7 items-center justify-center rounded-lg text-white/30 transition hover:bg-white/[0.06] hover:text-white/70 disabled:opacity-20"
          >
            <ArrowDown size={14} aria-hidden />
          </button>

          <button
            type="button"
            onClick={onDuplicar}
            title="Duplicar esta tarea"
            className="flex h-9 w-8 items-center justify-center rounded-lg text-white/30 transition hover:bg-white/[0.06] hover:text-white/70"
          >
            <Copy size={14} aria-hidden />
          </button>

          <button
            type="button"
            onClick={onQuitar}
            title="Quitar esta tarea"
            className="flex h-9 w-8 items-center justify-center rounded-lg text-white/30 transition hover:bg-white/[0.06] hover:text-rose-300"
          >
            <Trash2 size={14} aria-hidden />
          </button>
        </div>
      </div>

      <div className="mt-2 grid gap-2 md:grid-cols-2">
        <Field
          label="Contenido principal"
          value={tarea.contenidoPrincipal}
          onChange={(v) => onCambia({ contenidoPrincipal: v })}
          suggestions={sugerencias.principales}
          placeholder="Ataque CP"
        />

        <Field
          label="Contenido secundario"
          value={tarea.contenidoSecundario}
          onChange={(v) => onCambia({ contenidoSecundario: v })}
          suggestions={sugerencias.secundarios}
          placeholder="Último tercio"
        />
      </div>

      {/* Los seis campos de la demanda cognitiva, a la vista y con la propuesta de la hoja en gris (13/10/2026). */}
      <div className="mt-2 rounded-lg border border-white/[0.06] bg-white/[0.015] p-2">
        <CamposCognitivos tarea={tarea} propuesta={propuesta} onCambia={onCambia} />
      </div>

      {/* La valoración tras la sesión: la nota y el análisis post (columnas «Evaluación» y «Análisis Post»). */}
      {(conValoracion || tarea.extra?.["Evaluación"] !== undefined || tarea.extra?.["Análisis Post"] !== undefined) && (
        <div className="mt-2 rounded-lg border border-white/[0.06] bg-white/[0.015] p-2">
          <ValoracionTarea extra={tarea.extra} opciones={sugerencias.analisis} onCambia={(extra) => onCambia({ extra })} />
        </div>
      )}

      <button
        type="button"
        onClick={() => setAbierta((abierto) => !abierto)}
        className="mt-2 flex items-center gap-1 text-[10px] uppercase tracking-[0.16em] text-white/35 transition hover:text-white/60"
      >
        {abierta ? <ChevronDown size={12} aria-hidden /> : <ChevronRight size={12} aria-hidden />}
        Formato, grupo, densidad y observaciones
      </button>

      {abierta && (
        <div className="mt-2 grid gap-2 md:grid-cols-4">
          <Field
            label="Formato"
            value={tarea.formato}
            onChange={(v) => onCambia({ formato: v })}
            suggestions={sugerencias.formatos}
            placeholder="8v8+6"
          />

          <Field
            label="Grupo"
            value={tarea.grupo}
            onChange={(v) => onCambia({ grupo: v })}
            suggestions={sugerencias.grupos}
          />

          <Field
            label="Jugadores convocados"
            type="number"
            value={tarea.jugadores ? String(tarea.jugadores) : ""}
            onChange={(v) => onCambia({ jugadores: numero(v) })}
          />

          <Field
            label="Densidad"
            type="number"
            value={tarea.densidad ? String(tarea.densidad) : ""}
            onChange={(v) => onCambia({ densidad: numero(v) })}
          />

          <div className="md:col-span-2">
            <Field
              label="Observaciones"
              value={tarea.observaciones}
              onChange={(v) => onCambia({ observaciones: v })}
            />
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  ELEGIR UN MICROCICLO DE LA HOJA                                    */
/* ------------------------------------------------------------------ */

/** Las tareas del registro en la forma que cuenta lib/microciclo/cuenta.ts. */
const filasDeCuenta = (todas: RegistroTarea[], temporada?: string): FilaCuenta[] =>
  todas
    .filter((t) => !temporada || t.temporada.replace(/\s+/g, "") === temporada.replace(/\s+/g, ""))
    .map((t) => ({
      micro: t.micro,
      rival: t.rival,
      md: t.md,
      fecha: t.fecha,
      tarea: t.tarea,
      fase: t.fase,
      tipo: t.tipoTarea,
      contenidoPrincipal: t.contenidoPrincipal,
      tiempo: t.tiempo,
      evaluacion: t.evaluacion,
    }));

/*
| «Micro 20 · Hércules (14 de entreno + partido · 4 días · valoración 6,7)»
| (07/11/2026). Antes contaba a su manera —con las filas sin MD y el 2B dentro
| del 2— y salía 18 donde Microciclos dice 15. Ahora la cuenta es la misma
| (lib/microciclo/cuenta.ts), la nota lleva coma y dice qué es, y el 2B sale
| junto al 2, que es el que se abre.
*/
/*
| «GIMNÀSTIC TARRAGONA» → «Gimnàstic Tarragona» (11/11/2026): la hoja guarda
| el rival en mayúsculas y en un desplegable se leía a gritos. Las siglas del
| club (CF, UD, SD…) y la letra del filial (B, C) siguen en mayúsculas.
*/
const SIGLAS = new Set(["CF", "FC", "UD", "SD", "CD", "AD", "UE", "RCD", "CE", "CP", "UB", "UCAM", "RMCF", "B", "C", "II"]);
const MINUSCULAS = new Set(["de", "del", "la", "las", "los", "el", "y"]);

/* 17/11/2026 (r20, jueces): el nombre corto de los calendarios y Microciclos
   («Nàstic», no «Gimnàstic Tarragona»), de la misma tabla (lib/abp/informe-graficos). */
function rivalLegible(rival: string) {
  const largo = rivalLargo(rival);

  return largo ? nombreCorto(largo) : largo;
}

function rivalLargo(rival: string) {
  const limpio = rivalDelMicro(rival).trim();

  if (!limpio || limpio !== limpio.toUpperCase()) return limpio;

  return limpio
    .split(/\s+/)
    .map((palabra, i) => {
      if (SIGLAS.has(palabra.replace(/\./g, ""))) return palabra;
      const baja = palabra.toLocaleLowerCase("es");
      if (i > 0 && MINUSCULAS.has(baja)) return baja;
      return baja.replace(/(^|[.\-'])(\p{L})/gu, (_, sep: string, letra: string) => sep + letra.toLocaleUpperCase("es"));
    })
    .join(" ");
}

/*
| La etiqueta corta del desplegable (11/11/2026): «Micro 21 · Gimnàstic
| Tarragona · 10 tareas · 3 días · val. 6,0». Antes era una frase con
| paréntesis («10 tareas de entreno + partido · 3 días · valoración media 6,0
| en 6») que no se leía de un golpe. El número sigue siendo el de
| lib/microciclo/cuenta.ts, como en Microciclos.
*/
/* 27/12/2026 (marketing): `corto` = «M24 · Jaén · 16 tareas · 5 días» para el desplegable del paso C (a 390 px cortaba «val. 6…»; la valoración ya sale en la ficha de debajo). */
function etiquetaMicroHoja(uno: { micro: number; rival: string; tareas: number; temporada?: string }, todas: RegistroTarea[], corto = false) {
  const semanas = cuentaMicros(filasDeCuenta(todas, uno.temporada)).filter((c) => Math.floor(c.micro + 1e-9) === uno.micro);

  const trozo = (c: CuentaMicro) => {
    const partes = [
      c.rival ? rivalLegible(c.rival) : "",
      c.tareasEntreno === 0 && c.partidos
        ? c.partidos === 1 ? "sólo el partido" : `sólo ${c.partidos} partidos`
        : `${c.tareasEntreno} ${c.tareasEntreno === 1 ? "tarea" : "tareas"}`,
      c.entrenos > 0 ? `${c.entrenos} ${c.entrenos === 1 ? "día" : "días"}` : "",
      /* 17/11/2026 (jueces): con menos de la mitad valoradas, la valoración es provisional y se dice con su base. */
      c.valoradas && !corto
        ? c.valoradas * 2 < c.tareasEntreno
          ? `val. provisional ${comaDecimal(c.valoracion)} · ${c.valoradas} de ${c.tareasEntreno}`
          : `val. ${comaDecimal(c.valoracion)}`
        : "",
    ].filter(Boolean);

    return [c.etiqueta, ...partes].join(" · ");
  };

  const pre = corto ? "M" : "Micro ";

  if (!semanas.length) return `${pre}${uno.micro}${uno.rival ? ` · ${rivalLegible(uno.rival)}` : ""}`;

  return `${pre}${semanas.map(trozo).join(" y ")}`;
}

function EligeMicro({
  micros,
  todas,
  abriendo,
  onAbrir,
}: {
  micros: { micro: number; rival: string; tareas: number }[];
  todas: RegistroTarea[];
  abriendo: boolean;
  onAbrir: (numero: number) => void;
}) {
  const [elegido, setElegido] = useState("");

  const valor = elegido || String(micros[0]?.micro ?? "");

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="min-w-[260px] flex-1">
        <Select
          label="Microciclo"
          value={valor}
          options={micros.map((uno) => ({
            value: String(uno.micro),
            label: etiquetaMicroHoja(uno, todas),
          }))}
          onChange={setElegido}
        />
      </div>

      <Button icon={Pencil} disabled={!valor || abriendo} onClick={() => onAbrir(Number(valor))}>
        {abriendo ? "Leyendo la hoja…" : "Abrir para editar"}
      </Button>
    </div>
  );
}

/** «4h 32'» / «45'». */
const minutosLegibles = (n: number) => {
  const h = Math.floor(n / 60);
  const m = Math.round(n % 60);

  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}'` : `${m}'`;
};

/*
| LO QUE SE VA A COPIAR, ANTES DE CREAR (07/11/2026). Elegir la semana de
| origen era a ciegas: ahora se ve cuántas tareas y minutos lleva cada MD, y el
| total frente a la media de la temporada (sin el partido, en los micros con
| tareas). Lo que no tiene minutos no enseña minutos.
*/
/** Colores de las fases en la barra de lo que se copia (17/12/2026): oro el ataque, tintas para el resto. */
const COLOR_FASE = [ORO_CP, "#4F8FE8", "#1B9E77", "#E8772E"] as const;

/** Barra de fases de un micro (17/12/2026, estilo visual común): ofensiva, defensiva, transiciones y el resto (ABP, sin fase). */
function BarraFases({ porFase, otras, total }: { porFase: number[]; otras: number; total: number }) {
  if (!total) return null;
  const trozos = [
    ...FASES_CANON.map((f, i) => ({ nombre: f.nombre, n: porFase[i] ?? 0, color: COLOR_FASE[i] })),
    { nombre: "ABP y otras", n: otras, color: "" },
  ].filter((t) => t.n > 0);
  const cifra = (n: number) => (Number.isInteger(n) ? String(n) : comaDecimal(n));

  return (
    <div className="mt-2 min-w-0">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={`Por fase: ${trozos.map((t) => `${t.nombre} ${cifra(t.n)}`).join(", ")}`}>
        {trozos.map((t) => (
          <span key={t.nombre} className={`h-full ${t.color ? "" : "bg-white/25"}`} style={{ width: `${(100 * t.n) / total}%`, background: t.color || undefined }} title={`${t.nombre}: ${cifra(t.n)} de ${total}`} />
        ))}
      </div>
      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-white/60">
        {trozos.map((t) => (
          <span key={t.nombre} className="inline-flex items-center gap-1">
            <span className={`h-2 w-2 rounded-full ${t.color ? "" : "bg-white/25"}`} style={{ background: t.color || undefined }} aria-hidden />
            {t.nombre} <span className="font-mono tabular-nums text-white/80">{cifra(t.n)}</span>
          </span>
        ))}
      </p>
    </div>
  );
}

function ResumenOrigen({
  micro,
  todas,
  mdSemana = [],
  onElige,
  microsHoja = [],
  tipoEnBlanco = false,
  onTipoEnBlanco,
  diasSemana = [],
}: {
  micro: number | null;
  todas: RegistroTarea[];
  /** Los MD de entreno de la semana nueva («MD-5»…«MD-1»): para avisar de los que quedan en blanco. */
  mdSemana?: string[];
  /** Cambia el micro de origen (la propuesta de uno que sí tiene esos MD). */
  onElige?: (micro: number) => void;
  /** Las semanas de la hoja, para la sesión tipo de cada MD (16/11/2026). */
  microsHoja?: MicroDeLaHoja[];
  /** Los días que quedan en blanco se rellenan con su sesión tipo al crear. */
  tipoEnBlanco?: boolean;
  onTipoEnBlanco?: (si: boolean) => void;
  /** Los días de entreno de la semana nueva, para la vista previa del paso 2. */
  diasSemana?: { fecha: string; md: string }[];
}) {
  const datos = useMemo(() => {
    if (!micro) return null;

    const cuentas = cuentaMicros(filasDeCuenta(todas));
    /* Las de entreno con la misma regla que /microcycles (10/11/2026): el partido es la fila de competición del MD. */
    const suyas = todas.filter(
      (t) => t.micro === micro && t.md.trim() && t.tarea.trim() && !esFilaDePartido({ md: t.md, fase: t.fase, tipo: t.tipoTarea, contenidoPrincipal: t.contenidoPrincipal }),
    );

    if (!suyas.length) return null;

    const porMd = new Map<string, { tareas: number; minutos: number; nombres: string[] }>();

    for (const t of suyas) {
      const md = t.md.trim().toUpperCase().replace(/\s+/g, "");
      const uno = porMd.get(md) ?? { tareas: 0, minutos: 0, nombres: [] };

      uno.tareas += 1;
      uno.minutos += t.tiempo || 0;
      const nombre = (t.tipoTarea || t.contenidoPrincipal).trim();
      if (nombre) uno.nombres.push(nombre);
      porMd.set(md, uno);
    }

    const orden = (md: string) => {
      const m = md.match(/^MD([+-])(\d+)$/);

      return m ? (m[1] === "-" ? -Number(m[2]) : 10 + Number(m[2])) : 0;
    };

    /*
    | 11/11/2026: la media sólo con los micros que tienen tareas de entreno y
    | tiempo (el que sólo tiene el partido o está sin minutos la bajaba), y con
    | su base dicha: «19 micros con tiempo».
    */
    const conMinutos = cuentas.filter((c) => c.tareasEntreno > 0 && c.minutosEntreno > 0);
    const conTareas = cuentas.filter((c) => c.tareasEntreno > 0);
    const baseMedia = conMinutos.length >= 3 ? conMinutos : conTareas;
    const media = conMinutos.length >= 3 ? conMinutos.reduce((s, c) => s + c.minutosEntreno, 0) / conMinutos.length : 0;
    const mediaTareas = baseMedia.length >= 3 ? baseMedia.reduce((s, c) => s + c.tareasEntreno, 0) / baseMedia.length : 0;

    /* Los MD de la semana que el micro de origen no tiene: quedan en blanco. */
    const normaliza = (md: string) => md.trim().toUpperCase().replace(/\s+/g, "");
    const faltan = [...new Set(mdSemana.map(normaliza))].filter((md) => md && !porMd.has(md));

    /*
    | El último micro que sí los tiene todos, para proponerlo (11/11/2026):
    | sólo una semana de liga —con su partido y un rival—, porque la semana
    | introductoria o la de sin partido no se parecen a la que se prepara
    | (antes salía «Partir del micro 1», la de pretemporada).
    */
    const mdsDe = new Map<number, Set<string>>();
    for (const t of todas) {
      if (!t.md.trim() || !t.tarea.trim() || esFilaDePartido({ md: t.md, fase: t.fase, tipo: t.tipoTarea, contenidoPrincipal: t.contenidoPrincipal })) continue;
      const set = mdsDe.get(t.micro) ?? new Set<string>();
      set.add(normaliza(t.md));
      mdsDe.set(t.micro, set);
    }
    const deLiga = (c: CuentaMicro | undefined) =>
      Boolean(c && c.partidos > 0 && c.rival && rivalDelMicro(c.rival) !== "Sin partido" && !/introduct|pretemporada|amistos/i.test(c.rival));
    const cuentaDe = (m: number) => cuentas.find((c) => c.micro === m);
    const candidato = faltan.length
      ? [...mdsDe.entries()]
          .filter(([m, mds]) => m !== micro && deLiga(cuentaDe(m)) && mdSemana.every((md) => mds.has(normaliza(md))))
          .sort((a, b) => b[0] - a[0])[0]?.[0] ?? null
      : null;
    const propuesto = candidato === null ? null : { micro: candidato, rival: rivalLegible(cuentaDe(candidato)?.rival ?? "") };

    const propia = cuentaDe(micro);
    const mediaDias = baseMedia.length >= 3 ? baseMedia.reduce((s, c) => s + c.entrenos, 0) / baseMedia.length : 0;

    /* La sesión tipo de cada MD que quedaría en blanco (16/11/2026): para «Rellenar con la semana tipo». */
    const tipos = new Map(
      faltan
        .map((md) => [md, sesionTipo(microsHoja, md)] as const)
        .filter((par): par is readonly [string, SesionTipo] => par[1] !== null),
    );

    /*
    | 17/12/2026 (estilo visual común, fútbol): lo que se copia, por fase, en
    | una barra (como el anillo de /microcycles). Sólo presentación: la misma
    | regla que la carencia (una tarea con dos fases cuenta media en cada una).
    */
    const porFase = FASES_CANON.map(() => 0);
    let otras = 0;
    for (const t of suyas) {
      const partes = String(t.fase ?? "").split(/[,;/+]|\sy\s/).map((x) => x.trim()).filter(Boolean);
      if (!partes.length) {
        otras += 1;
        continue;
      }
      for (const parte of partes) {
        const i = FASES_CANON.findIndex((c) => c.re.test(parte));
        if (i >= 0) porFase[i] += 1 / partes.length;
        else otras += 1 / partes.length;
      }
    }

    return {
      porFase,
      otras,
      tipos,
      conTiempo: suyas.filter((t) => (t.tiempo || 0) > 0).length,
      faltan,
      propuesto,
      baseMicros: baseMedia.length,
      baseConTiempo: conMinutos.length >= 3,
      dias: [...porMd.entries()].sort((a, b) => orden(a[0]) - orden(b[0])),
      tareas: suyas.length,
      diasEntreno: propia?.entrenos ?? porMd.size,
      minutos: suyas.reduce((s, t) => s + (t.tiempo || 0), 0),
      media,
      mediaTareas,
      mediaDias,
    };
  }, [micro, todas, mdSemana, microsHoja]);

  /*
  | 27/11/2026 (jueces): «Así empieza el paso 2» copiaba L-T1 Juego de
  | Posesión, que en el micro de origen no se hizo. Con los equipos de
  | Jugadores sesión de esos días, las tareas del plan que no se hicieron se
  | marcan por MD antes de crear («no se hizo en el M22»).
  */
  const fechasOrigen = useMemo(
    () => (micro ? [...new Set(todas.filter((t) => t.micro === micro).map((t) => fechaIsoDeHoja(t.fecha)).filter((f): f is string => Boolean(f)))].sort() : []),
    [micro, todas],
  );
  const { almacen: almacenOrigen } = useDiasConectados(fechasOrigen, { entreno: false });
  const noHechasPorMd = useMemo(() => {
    const out = new Map<string, string[]>();

    for (const f of fechasOrigen) {
      const equipos = sesionDeFecha(almacenOrigen?.sesiones, f);

      if (!equipos) continue;
      const plan = planDeRegistro(todas, f);
      const enlace = enlaza(equipos.tareas, plan);
      const md = (todas.find((t) => t.micro === micro && fechaIsoDeHoja(t.fecha) === f)?.md ?? "").trim().toUpperCase().replace(/\s+/g, "");

      if (!md) continue;
      plan.forEach((p, k) => {
        if (enlace.includes(k)) return;
        out.set(md, [...(out.get(md) ?? []), `${p.codigo} ${(p.tipo || p.contenidoPrincipal).trim()}`.trim()]);
      });
    }

    return out;
  }, [fechasOrigen, almacenOrigen, todas, micro]);

  /*
  | 11/12/2026 (jueces): si el micro que se copia no tiene defensa ni
  | transiciones, la vista previa del paso 2 lo marca en el MD-4 y el MD-3
  | (donde lo pide el aviso de arriba). Misma cuenta que /microcycles.
  */
  const faltaDefensa = useMemo(() => {
    if (!micro) return [] as string[];
    const filas = filasDeCarencia(todas.map((t) => ({ ...t, tipo: t.tipoTarea })));
    const c = carenciaDelMicro(filas, micro);
    const sinFase = (c?.faltan ?? []).filter((n) => n !== "organización ofensiva");
    /* 27/12/2026 (jueces de fútbol): lo que ya sale en el contenido principal (TAD…) no se marca como falta. */
    const enContenido = fasesEnContenido(filas, micro, sinFase);

    return sinFase.filter((n) => !enContenido.some((e) => e.fase === n));
  }, [micro, todas]);

  if (!datos) return null;

  const listaMd = (mds: string[]) => (mds.length === 1 ? mds[0] : `${mds.slice(0, -1).join(", ")} y ${mds[mds.length - 1]}`);
  const hayMedia = datos.mediaTareas > 0;
  const conColTiempo = datos.minutos > 0;

  /*
  | Lo que se copia frente a la media, en la MISMA unidad (11/11/2026): antes
  | decía «10 tareas» arriba y «11,5 tareas y 2h 35' por semana» debajo, sin
  | días ni minutos del copiado para comparar. Ahora son dos filas con las
  | mismas tres columnas: tareas, días de entreno y minutos.
  */
  const celda = "px-2 py-1 text-right tabular-nums";

  /*
  | 16/11/2026 (jueces, segunda vuelta): tres cifras grandes —tareas, días y
  | minutos— con la media de la temporada debajo; la tabla y la explicación,
  | plegadas en «Detalle». Y «Ver el micro», que abre su ficha en Microciclos
  | en otra pestaña para revisar sus tareas antes de copiarlas.
  */
  const cifras = [
    { etiqueta: "Tareas", valor: String(datos.tareas), media: hayMedia ? comaDecimal(datos.mediaTareas) : "" },
    { etiqueta: "Días de entreno", valor: String(datos.diasEntreno), media: hayMedia ? comaDecimal(datos.mediaDias) : "" },
    /* 17/11/2026 (jueces): sin minutos no se nombra el tiempo; en su sitio, tareas por día. */
    conColTiempo
      ? { etiqueta: "Tiempo", valor: minutosLegibles(datos.minutos), media: datos.media > 0 ? minutosLegibles(datos.media) : "" }
      : {
          etiqueta: "Tareas por día",
          valor: datos.diasEntreno > 0 ? comaDecimal(datos.tareas / datos.diasEntreno) : "",
          media: hayMedia && datos.mediaDias > 0 ? comaDecimal(datos.mediaTareas / datos.mediaDias) : "",
        },
  ].filter((c) => c.valor);

  return (
    <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 text-[13px] font-semibold text-white/85">Lo que se copia del micro {micro}</p>
        <a
          href={`/microcycles?micro=${micro}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[12px] font-semibold text-[#C8A96B] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]"
        >
          Ver el micro {micro}
          <ExternalLink size={12} aria-hidden />
        </a>
      </div>

      {/* 17/12/2026 (estilo visual común, fútbol): la barra de fases de lo que se copia, a la vista. */}
      <BarraFases porFase={datos.porFase} otras={datos.otras} total={datos.tareas} />

      {/* 11/12/2026 (marketing): plegado por defecto; el resumen en una línea y las cifras, al abrir. */}
      <details className="mt-1.5 group/copia">
        <summary className="cursor-pointer text-[12px] text-white/60 hover:text-white/85">
          {cifras.map((c) => `${c.valor} ${c.etiqueta.toLowerCase()}`).join(" · ")}
          <span className="ml-1.5 text-[#C8A96B] group-open/copia:hidden">Ver cifras</span>
        </summary>
      {/* 01/12/2026 (S23): «media 12,0» en un renglón y la base una sola vez debajo; en tres columnas de 100 px la media iba en tres renglones. */}
      <dl className="mt-2 grid grid-cols-3 gap-1.5 sm:gap-2">
        {cifras.map((c) => (
          <div key={c.etiqueta} className="min-w-0 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-2 sm:px-2.5">
            <dt className="text-[11px] font-semibold uppercase leading-tight tracking-[0.04em] text-white/50 sm:tracking-[0.1em]">{c.etiqueta}</dt>
            <dd className="mt-0.5 text-xl font-semibold tabular-nums text-white">{c.valor}</dd>
            {/* 20/11/2026 (marketing, ronda 5): la media con su base. */}
            {c.media ? (
              <dd className="whitespace-nowrap text-[11px] tabular-nums text-white/55">
                media {c.media}
              </dd>
            ) : null}
          </div>
        ))}
      </dl>
      {cifras.some((c) => c.media) ? (
        <p className="mt-1 text-[11px] text-white/45">Media de {datos.baseMicros} micros de la temporada.</p>
      ) : null}

      <details className="mt-2">
        <summary className="cursor-pointer text-[12px] font-semibold text-white/60 hover:text-white/85">Detalle</summary>
      <table className="mt-1.5 w-full max-w-md text-[11px] text-white/70">
        <thead>
          <tr className="text-white/45">
            <th scope="col" className="px-2 py-1 text-left font-medium" />
            <th scope="col" className={`${celda} font-medium`}>Tareas</th>
            <th scope="col" className={`${celda} font-medium`}>Días</th>
            {/* 16/11/2026 (jueces, segunda vuelta): sin minutos en el origen, la columna no sale; lo dice la línea de abajo. */}
            {conColTiempo && <th scope="col" className={`${celda} font-medium`}>Tiempo</th>}
          </tr>
        </thead>
        <tbody>
          <tr className="font-semibold text-white/85">
            <th scope="row" className="px-2 py-1 text-left font-semibold">Micro {micro}</th>
            <td className={celda}>{datos.tareas}</td>
            <td className={celda}>{datos.diasEntreno}</td>
            {/* El tiempo planificado: la suma de los minutos de sus tareas. */}
            {conColTiempo && <td className={celda}>{minutosLegibles(datos.minutos)}</td>}
          </tr>
          {hayMedia && (
            <tr className="border-t border-white/10">
              <th scope="row" className="px-2 py-1 text-left font-normal" title={`${datos.baseMicros} micros ${datos.baseConTiempo ? "con tiempo" : "con tareas de entreno"}`}>
                Media de la temporada
              </th>
              <td className={celda}>{comaDecimal(datos.mediaTareas)}</td>
              <td className={celda}>{comaDecimal(datos.mediaDias)}</td>
              {conColTiempo && <td className={celda}>{datos.media > 0 ? minutosLegibles(datos.media) : ""}</td>}
            </tr>
          )}
        </tbody>
      </table>
      {/*
      | La base de cada cifra (16/11/2026, jueces): «Sin tiempo» junto a «2h 33'»
      | no decía qué faltaba. Ahora el tiempo es el planificado —la suma de los
      | minutos de sus tareas— y se dice cuántas lo llevan.
      */}
      <p className="mt-1 px-2 text-[12px] leading-relaxed text-white/55">
        {conColTiempo
          ? `Tiempo planificado = suma de los minutos de sus tareas${datos.conTiempo === datos.tareas ? ` (las ${datos.tareas} lo llevan)` : ` · ${datos.tareas} tareas, ${datos.conTiempo} con tiempo`}.`
          : `Sus ${datos.tareas} tareas no llevan minutos en la hoja: se ponen en el paso 2 («Minutos habituales» en cada día).${
              datos.media > 0 ? ` La temporada va a ${minutosLegibles(datos.media)} por semana.` : ""
            }`}
        {hayMedia && ` Media por semana de ${datos.baseMicros} micros ${datos.baseConTiempo ? "con tiempo apuntado" : "con tareas de entreno"}; sin el partido.`}
      </p>
      </details>
      </details>

      {/* Una frase y un botón (11/11/2026): antes eran el aviso, la explicación y un botón pequeño en ámbar. */}
      {/*
      | 16/11/2026 (jueces): el atajo, en el mismo aviso. «Rellenar con la
      | semana tipo» pone en cada día que quedaría en blanco la sesión tipo de
      | su MD (lo más repetido en la hoja) al crear el microciclo.
      */}
      {datos.faltan.length > 0 && (() => {
        const conTipo = datos.faltan.filter((md) => datos.tipos.has(md));
        const rellenos = tipoEnBlanco ? conTipo : [];
        const enBlanco = datos.faltan.filter((md) => !rellenos.includes(md));

        return (
          <div
            /* 16/11/2026 (jueces): en el móvil, el texto arriba y el botón debajo a todo el ancho (salía una palabra por línea). */
            /* 17/12/2026 (estilo visual común): el estado en una Pastilla y el texto en tinta (antes texto ámbar/verde sobre fondo claro). */
            className="mt-2.5 flex flex-col gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 [&>button]:w-full sm:[&>button]:w-auto"
          >
            <Pastilla color={enBlanco.length ? ESTADO.medio : ESTADO.bien}>{enBlanco.length ? `${plural(enBlanco.length, "día en blanco", "días en blanco")}` : "días completos"}</Pastilla>
            <p className="min-w-0 flex-1 text-[13px] text-white/80">
              {rellenos.length > 0
                ? `${listaMd(rellenos)} ${rellenos.length === 1 ? "entra" : "entran"} con su sesión tipo (lo más repetido en la hoja).${
                    enBlanco.length ? ` ${listaMd(enBlanco)} ${enBlanco.length === 1 ? "entra" : "entran"} en blanco.` : ""
                  }`
                : datos.propuesto
                  ? `El micro ${micro} no tiene ${listaMd(datos.faltan)}; el ${datos.propuesto.micro}${datos.propuesto.rival ? ` (${datos.propuesto.rival})` : ""} es la última semana de liga que sí los entrena.`
                  : `El micro ${micro} no tiene ${listaMd(datos.faltan)}: ${datos.faltan.length === 1 ? "ese día entra" : "esos días entran"} en blanco.`}
            </p>
            {/* 20/11/2026 (marketing): una sola acción principal en la pantalla («Crear el microciclo»); aquí, botones secundarios y el análisis del micro propuesto. */}
            {datos.propuesto && onElige && !tipoEnBlanco && (
              <Button icon={ClipboardCopy} onClick={() => onElige(datos.propuesto!.micro)}>
                Partir del micro {datos.propuesto.micro}
              </Button>
            )}
            {datos.propuesto && !tipoEnBlanco && (
              <Link href={`/microcycles?micro=${datos.propuesto.micro}`} className="text-[13px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
                Ver el micro {datos.propuesto.micro} →
              </Link>
            )}
            {conTipo.length > 0 && onTipoEnBlanco && (
              <Button tone="ghost" icon={tipoEnBlanco ? Undo2 : Sparkles} onClick={() => onTipoEnBlanco(!tipoEnBlanco)}>
                {tipoEnBlanco ? "Dejarlos en blanco" : "Rellenar con la semana tipo"}
              </Button>
            )}
          </div>
        );
      })()}

      {/*
      | Vista previa del paso 2 (16/11/2026, jueces): el paso 2 era un candado.
      | Ahora se ve, día a día, con qué tareas nacerá la semana.
      */}
      {diasSemana.length > 0 && (
        /* 11/12/2026 (marketing): plegado por defecto, para que el paso 1 no sea larguísimo. */
        <details className="mt-3">
          <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55 hover:text-white/80">
            Así empieza el paso 2
            {faltaDefensa.length ? (
              <span className="ml-1.5 align-middle normal-case tracking-normal">
                <Pastilla color={ESTADO.medio}>falta defensa o transición</Pastilla>
              </span>
            ) : null}
          </summary>
          <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {diasSemana.map((dia) => {
              const md = dia.md.trim().toUpperCase().replace(/\s+/g, "");
              const copia = datos.dias.find(([clave]) => clave === md)?.[1];
              const tipo = !copia && tipoEnBlanco ? datos.tipos.get(md) : undefined;
              const nombres = copia?.nombres ?? tipo?.tareas.map((t) => (t.tipoTarea || t.contenidoPrincipal).trim()).filter(Boolean) ?? [];
              const n = copia?.tareas ?? tipo?.tareas.length ?? 0;

              return (
                <li key={dia.fecha} className="min-w-0 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[13px] text-white/75">
                  <p className="flex min-w-0 items-baseline gap-1.5">
                    <span className="font-semibold text-[#C8A96B]">{dia.md}</span>
                    <span className="truncate capitalize text-white/55">{etiquetaDia(dia.fecha)}</span>
                    {n > 0 && (
                      <span className="ml-auto shrink-0 tabular-nums text-white/60">
                        {plural(n, "tarea", "tareas")}
                        {copia && copia.minutos > 0 ? ` · ${copia.minutos}'` : ""}
                      </span>
                    )}
                  </p>
                  <p className="break-words text-[12px] text-white/55">
                    {/* 16/11/2026 (jueces): hasta 4 enteras; si hay más, «+N», sin cortar la cuarta. */}
                    {n > 0
                      ? nombres.length
                        ? nombres.length <= 4
                          ? nombres.join(" · ")
                          : `${nombres.slice(0, 3).join(" · ")} · +${nombres.length - 3}`
                        : tipo
                          ? "Sesión tipo"
                          : ""
                      : "Se rellena en el paso 2"}
                  </p>
                  {copia && noHechasPorMd.get(md)?.length ? (
                    <p className="mt-0.5 break-words text-[11px] text-white/50" title="Estaba en el plan de esa semana y no se hizo (según los equipos de Jugadores sesión): revísala en el paso 2 antes de dejarla">
                      <span className="line-through decoration-white/40">{noHechasPorMd.get(md)!.join(", ")}</span> · no se hizo en el M{micro}
                    </p>
                  ) : null}
                  {faltaDefensa.length && (md === "MD-4" || md === "MD-3") ? (
                    <p className="mt-1" title={`El micro ${micro} no tiene ${nombreCarencia(faltaDefensa)}`}>
                      <Pastilla color={ESTADO.medio}>+ añadir una tarea de defensa o transición</Pastilla>
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LA PÁGINA                                                          */
/* ------------------------------------------------------------------ */

/** Sin fechas: sólo hace falta el almacén de equipos entero (qué tareas no se hicieron). */
const SIN_FECHAS_CARGA: string[] = [];

export default function EditorMicrocicloPage() {
  const [registro, setRegistro] = useState<RegistroDataset | null>(null);

  const [calendario, setCalendario] = useState<PartidoCastilla[]>([]);

  const [cargando, setCargando] = useState(true);

  /*
  | La carga con tiempo límite (30/10/2026). La hoja de tareas se lee directa
  | y, en frío, puede tardar: a los 15 s se avisa con «Reintentar» en vez de
  | dejar un «Leyendo…» suelto. Y si la hoja no contesta, NO se ofrece crear
  | nada: sin ella se proponía «Crear el microciclo 1» y se pisaba la cuenta.
  */
  const [intento, setIntento] = useState(0);
  const [tardando, setTardando] = useState(false);
  const [sinHoja, setSinHoja] = useState(false);

  const reintenta = () => {
    setCargando(true);
    setTardando(false);
    setSinHoja(false);
    setIntento((n) => n + 1);
  };

  /*
  | El microciclo en pantalla, CON deshacer (21/10/2026).
  |
  | `cambiaMicro` guarda la foto anterior —copiar otra semana encima, mover
  | una tarea al día equivocado o quitar la que no era ya tienen vuelta
  | atrás— y `reiniciaMicro` pone uno nuevo sin historia: al abrir otro de la
  | hoja, deshacer no puede devolver el anterior.
  */
  const historial = useHistorial<MicroNuevo | null>(null);
  const micro = historial.valor;
  const cambiaMicro = historial.cambia;
  const reiniciaMicro = historial.reinicia;
  const { deshaz, rehaz } = historial;

  /* Hoy, para saber qué días ya han pasado. Se fija al cargar: en el render no se puede mirar el reloj. */
  const [hoy, setHoy] = useState("");

  /* La tarea a la que se acaba de saltar desde el tablero, para resaltarla. */
  const [enfocada, setEnfocada] = useState<string | null>(null);

  /* Para rotular «En marcha…» los botones de la lámina mientras su descarga sigue en segundo plano. */
  useSyncExternalStore(descargas.suscribe, descargas.foto, descargas.foto);

  /* Editar o copiar otro se pliega: lo principal de la entrada es crear el siguiente. */
  const [verOtras, setVerOtras] = useState(false);


  /* Lo que dice el calendario: se resuelve al cargar, no en cada render. */
  const [partido, setPartido] = useState<{
    proximo: PartidoNuestro | null;
    anterior: PartidoNuestro | null;
  }>({ proximo: null, anterior: null });

  const [reemplazar, setReemplazar] = useState(false);

  const [guardando, setGuardando] = useState(false);

  const [escrito, setEscrito] = useState<{
    escritas: number;
    borradas: number;
    filas: number;
  } | null>(null);

  const [revisar, setRevisar] = useState(false);

  /* Los días libres que se marcan ANTES de crear el microciclo. `null` es
     «lo de siempre»: libre el día después del partido. */
  const [libresPlan, setLibresPlan] = useState<string[] | null>(null);

  /*
  | QUÉ SE ESTÁ HACIENDO: crear el siguiente o editar uno de la hoja.
  |
  | `editando` es el número del microciclo que se abrió de la hoja (o que se
  | acaba de escribir): con él, escribir SUSTITUYE sus filas en vez de
  | añadir otras.
  */
  const [editando, setEditando] = useState<number | null>(null);

  const [abriendo, setAbriendo] = useState(false);

  /* De qué microciclo se parte al crear: por defecto, el último con tareas. */
  const [partirDe, setPartirDe] = useState<string>("ultimo");
  /* La lista de «Partir de…», corta hasta pedir el resto (16/11/2026). */
  const [verTodosOrigen, setVerTodosOrigen] = useState(false);

  /*
  | Al copiar otra semana, ¿viajan también el tiempo y la intensidad?
  | (07/10/2026). Por defecto no —los rellena quien dirige la sesión—, pero
  | cuando se repite una semana tal cual, teclearlos otra vez es el trabajo
  | entero.
  */
  const [conTiempos, setConTiempos] = useState(false);
  /* Los días que el origen deja en blanco, con la sesión tipo de su MD (16/11/2026). */
  const [tipoEnBlanco, setTipoEnBlanco] = useState(false);

  /* «Copiar un microciclo en otro» desde la entrada: de cuál y a cuál. */
  const [copiaOrigen, setCopiaOrigen] = useState("");
  const [copiaDestino, setCopiaDestino] = useState("");

  /* El día que se quiere añadir a mano. */
  const [diaNuevo, setDiaNuevo] = useState("");

  /*
  | 26/12/2026 (el analista: «mucho más fácil de rellenar»): la semana se
  | escribe en una rejilla como la hoja semanal; el tablero de tarjetas sigue
  | a un toque para arrastrar.
  */
  const [vistaSemana, setVistaSemana] = useState<"rejilla" | "tablero">("rejilla");

  /* Lo que hay en la hoja de este micro (al abrirlo o al escribirlo), para decir si quedan cambios sin escribir. */
  const [firmaHoja, setFirmaHoja] = useState<{ micro: number; firma: string } | null>(null);

  /* Para no guardar el borrador antes de haberlo leído. */
  const leido = useRef(false);

  const sinCalendario = !cargando && calendario.length === 0;

  /* Las dos fuentes: la hoja (qué micros hay y qué se escribe en ella) y el
     calendario. Y el borrador de este navegador, si lo hubiera. */
  useEffect(() => {
    let cancelado = false;

    const reloj = setTimeout(() => {
      if (!cancelado) setTardando(true);
    }, 15_000);

    const cargar = async () => {
      const [datos, partidos] = await Promise.all([
        loadRegistro().catch(() => null),
        /* El calendario compartido: `[]` si no está o falla. */
        cargaCalendario(),
      ]);

      if (cancelado) return;

      const alrededor = alrededorDe(partidos, Date.now());


      /*
      | El primer partido que TODAVÍA no tiene microciclo.
      |
      | Casi siempre es el próximo, pero cuando la semana en curso ya está
      | escrita en la hoja —como el 20/09/2026, con el micro del Sant Andreu
      | hecho— lo que toca crear es el siguiente.
      */
      /*
      | Un partido «ya tiene microciclo» si la hoja tiene tareas entre el día
      | siguiente al partido anterior y el del partido. Por FECHAS, no por el
      | nombre del rival: la hoja escribe «ATL MADRID B» y el calendario
      | «Atlético Madrileño», y con el nombre se ofrecía crear otra vez la
      | semana del micro 15. Además, en la vuelta el rival se repite.
      */
      const fechasEscritas = [
        ...new Set(
          (datos?.tareas ?? []).map((una) => fechaIsoDeHoja(una.fecha)).filter(Boolean),
        ),
      ];

      const tieneMicro = (uno: (typeof alrededor.todos)[number]) => {
        const dia = soloDia(uno.cuando);

        const anterior = [...alrededor.todos].filter((otro) => otro.cuando < uno.cuando).slice(-1)[0];

        const desde = anterior ? soloDia(anterior.cuando) : "";

        return fechasEscritas.some((fecha) => fecha > desde && fecha <= dia);
      };

      const pendientes = alrededor.proximo
        ? alrededor.todos.filter((uno) => uno.cuando >= (alrededor.proximo?.cuando ?? ""))
        : [];

      const objetivo = pendientes.find((uno) => !tieneMicro(uno)) ?? alrededor.proximo;

      const previo = objetivo
        ? ([...alrededor.todos].filter((uno) => uno.cuando < objetivo.cuando).slice(-1)[0] ?? null)
        : null;

      /*
      | El borrador manda sobre la propuesta: es trabajo de alguien.
      |
      | Pero sólo si sigue teniendo sentido. Un borrador del micro 10 que se
      | quedó a medias, con el 10 ya escrito en la hoja desde entonces, llevaba
      | a marcar «rehacerlo» y **borrar las filas buenas** para escribir las del
      | borrador a medio rellenar. Y el partido que se pinta al lado sale
      | siempre del calendario, así que se veía el número de un microciclo con
      | las fechas de otro. Si el borrador ya está en la hoja, o es de hace más
      | de tres semanas, se tira.
      */
      let guardado: MicroNuevo | null = null;

      try {
        const crudo = window.localStorage.getItem(BORRADOR);

        if (crudo) {
          const posible = JSON.parse(crudo) as MicroNuevo & {
            guardadoEn?: string;
            editando?: number | null;
          };

          /* Una edición a medias sigue valiendo aunque el micro esté en la
             hoja: es justamente lo que se estaba cambiando. */
          const yaEscrito =
            !posible?.editando &&
            (datos?.micros ?? []).some(
              (uno) => uno.micro === posible?.micro && uno.tareas > 0,
            );

          const viejo =
            posible?.guardadoEn != null &&
            Date.now() - Date.parse(posible.guardadoEn) > 21 * 86_400_000;

          if (posible?.sesiones?.length && !yaEscrito && !viejo) guardado = posible;
          else if (posible?.sesiones?.length) window.localStorage.removeItem(BORRADOR);
        }
      } catch {
        /* Sin borrador se empieza con la propuesta, que es lo normal. */
      }

      setRegistro(datos);
      setCalendario(partidos);
      setPartido({ proximo: objetivo, anterior: previo });
      setHoy(new Date().toLocaleDateString("sv-SE"));

      /* Sin borrador, la semana NO se crea sola: primero se marcan los días
         libres (paso 1) y luego se crea con ellos. */
      if (guardado) {
        const { editando: deEdicion, ...soloMicro } = guardado as MicroNuevo & {
          editando?: number | null;
          guardadoEn?: string;
        };

        reiniciaMicro(soloMicro);

        if (deEdicion) {
          setEditando(deEdicion);
          setReemplazar(true);
        }
      }

      leido.current = true;

      clearTimeout(reloj);
      setSinHoja(datos === null);
      setTardando(false);
      setCargando(false);
    };

    void cargar();

    return () => {
      cancelado = true;
      clearTimeout(reloj);
    };
  }, [reiniciaMicro, intento]);

  /* El borrador, en este navegador. No es un guardado: es no perder el rato. */
  useEffect(() => {
    if (!leido.current || !micro) return;

    try {
      /* Con la fecha de guardado: un borrador de hace un mes no se restaura. */
      window.localStorage.setItem(
        BORRADOR,
        JSON.stringify({ ...micro, editando, guardadoEn: new Date().toISOString() }),
      );
    } catch {
      /* Sin sitio en el navegador se sigue igual, sólo que sin red. */
    }
  }, [micro, editando]);

  const { proximo, anterior } = partido;

  const ultimoMicro = useMemo(
    () => registro?.micros.reduce((mayor, uno) => Math.max(mayor, uno.micro), 0) ?? 0,
    [registro],
  );

  const sugerencias = useMemo(() => sugerenciasDelRegistro(registro?.tareas ?? []), [registro]);

  /*
  | LA CARENCIA DEL MICRO ANTERIOR (10/12/2026, jueces de fútbol). La propuesta
  | de la semana parte de lo que faltó en la anterior, con el mismo cálculo que
  | el bloque «Sin defensa ni transiciones» de /microcycles: tareas de entreno
  | (sin el partido) por fase, una tarea con dos fases cuenta media en cada una.
  | Sólo sale si al último micro le falta alguna de esas fases.
  */
  const carenciaAnterior = useMemo(() => {
    if (!registro || !ultimoMicro) return null;

    /* 14/12/2026 (jueces): las mismas filas que /microcycles (2B aparte, sin filas vacías). */
    const filas = filasDeCarencia(registro.tareas.map((t) => ({ ...t, tipo: t.tipoTarea })));
    const c = carenciaDelMicro(filas, ultimoMicro);
    const sinFase = (c?.faltan ?? []).filter((n) => n !== "organización ofensiva");
    /* 27/12/2026 (jueces de fútbol): la fase que el contenido principal sí nombra (TAD, «tras pérdida»…) no es carencia: el viernes del M27 llevaba «Ritmo de juego, finalización y TAD». */
    const enContenido = fasesEnContenido(filas, ultimoMicro, sinFase);
    const faltan = sinFase.filter((n) => !enContenido.some((e) => e.fase === n));

    if (!c || !faltan.length) return null;

    const conFases = faltan.length === c.faltan.length ? c : carenciaDelMicro(filas, ultimoMicro, faltan);
    const base = textoBaseCarencia(conFases);

    return { fases: faltan, texto: `M${ultimoMicro}: 0 de ${c.total} tareas en ${nombreCarencia(faltan)}${base ? ` · ${base} (Registro de tareas)` : ""}. Proponlas en el MD-4 o el MD-3.` };
  }, [registro, ultimoMicro]);

  /* Los ejercicios ya hechos, para rellenar una tarea entera con dos letras (02/11/2026). */
  const catalogo = useMemo(() => catalogoDeEjercicios(registro?.tareas ?? []), [registro]);

  /*
  | LO QUE MANDA EL CREADOR DE TAREAS (26/12/2026). «Añadir al microciclo de
  | hoy» en /laboratorio/tareas-ia deja la tarea en este aparato
  | (`lib/laboratorio/pendientes-micro.ts`); aquí entra en el día con esa
  | fecha del micro que hay en pantalla, detrás de las de entreno (como la
  | rejilla) y con deshacer. Sigue siendo borrador: a la hoja, con «Escribir
  | en la hoja». Se mira al tener la semana y al volver a la pestaña.
  */
  useEffect(() => {
    if (!micro) return;

    const recoge = () => {
      const pendientes = leePendientesMicro();
      const dias = new Set(micro.sesiones.filter((una) => !una.libre).map((una) => una.fecha));
      const entran = pendientes.filter((una) => dias.has(una.fecha));

      if (!entran.length) return;

      guardaPendientesMicro(pendientes.filter((una) => !dias.has(una.fecha)));

      let nuevo = micro;

      for (const una of entran) {
        const indice = nuevo.sesiones.findIndex((sesion) => sesion.fecha === una.fecha);

        if (indice < 0) continue;

        nuevo = ponEnCelda(
          nuevo,
          indice,
          tareasDeEntreno(nuevo.sesiones[indice]).length,
          { ...una.tarea, tipoTarea: tipoCanonico(una.tarea.tipoTarea, sugerencias.tipos) },
          { catalogo, tipos: sugerencias.tipos },
        );
      }

      cambiaMicro(nuevo);
      toast.success(entran.length === 1 ? `Añadida del Creador de tareas: ${entran[0].titulo}` : `${entran.length} tareas del Creador de tareas añadidas`, {
        description: "Están en el día de hoy como borrador; pasan a la hoja con «Escribir en la hoja».",
      });
    };

    /* En un `setTimeout`: cambiar el micro pone estado y el linter no lo quiere en el cuerpo del efecto. */
    const espera = setTimeout(recoge, 0);

    window.addEventListener("focus", recoge);

    return () => {
      clearTimeout(espera);
      window.removeEventListener("focus", recoge);
    };
  }, [micro, catalogo, sugerencias.tipos, cambiaMicro]);

  /*
  | Los días de la hoja por microciclo, para copiar UNO (02/11/2026). Sin el
  | que se está editando: lo de la pantalla manda sobre lo que dice la hoja, y
  | dentro de la semana ya se copia de un día a otro desde el tablero.
  */
  const microNumero = micro?.micro ?? 0;
  const microTemporada = (micro?.temporada ?? "").replace(/\s+/g, "");

  const microsParaCopiar = useMemo(
    () =>
      diasDeLaHoja(registro?.tareas ?? []).filter(
        (uno) => !(uno.micro === microNumero && uno.temporada.replace(/\s+/g, "") === microTemporada),
      ),
    [registro, microNumero, microTemporada],
  );

  /* El día en el que se abre «Copiar un día». */
  const [copiarEn, setCopiarEn] = useState<number | null>(null);

  /* La temporada como está escrita en la hoja: «2026-2027» y «2026 - 2027»
     no se agrupan juntas en las pantallas que la leen. */
  const temporadaHoja = useMemo(() => {
    const ultimo = [...(registro?.micros ?? [])].sort((a, b) => b.micro - a.micro)[0];

    return ultimo?.temporada?.trim() || TEMPORADA;
  }, [registro]);

  /** Los micros de la hoja, del más nuevo al más viejo. */
  const microsDeLaHoja = useMemo(
    () => [...(registro?.micros ?? [])].sort((a, b) => b.micro - a.micro),
    [registro],
  );

  /*
  | 28/11/2026 (jueces, estilo): el último micro de la hoja contra este mismo
  | rival (la ida), para abrir su análisis desde el paso 1.
  */
  const microContraRival = useMemo(() => {
    const rival = proximo?.rival?.trim();

    if (!rival) return null;

    return (
      microsDeLaHoja.find(
        (uno) =>
          uno.tareas > 0 &&
          uno.rival &&
          (!uno.temporada?.trim() || uno.temporada.trim() === temporadaHoja) &&
          mismoEquipo(rivalLargo(uno.rival), rival),
      ) ?? null
    );
  }, [microsDeLaHoja, proximo, temporadaHoja]);

  /*
  | El último CERRADO con tareas: del que se parte por defecto al crear
  | (17/11/2026, r20, jueces). El micro en curso tiene la valoración a medias
  | (4 de 15) y tareas que aún no se han hecho; se queda como opción.
  */
  const ultimoCerrado = useMemo(() => {
    const conTareas = microsDeLaHoja.filter((uno) => uno.tareas > 0);
    const ultimaFecha = (micro: number) =>
      (registro?.tareas ?? [])
        .filter((t) => t.micro === micro)
        .map((t) => fechaIsoDeHoja(t.fecha))
        .filter(Boolean)
        .sort()
        .pop() ?? "";
    const cerrado = hoy ? conTareas.find((uno) => {
      const f = ultimaFecha(uno.micro);

      /* 19/11/2026 (fútbol): hasta hoy incluido. En MD-1 el micro de la semana ya
         tiene sus días (MD-4…MD-1) y es el que hay que proponer, no el anterior. */
      return f && f <= hoy;
    }) : undefined;

    return (cerrado ?? conTareas[0])?.micro ?? null;
  }, [microsDeLaHoja, registro, hoy]);


  /** Vuelve a montar los días con el calendario, respetando los libres. */
  const arma = useCallback(async () => {
    if (!proximo) return;

    if (
      micro?.sesiones.some((sesion) => sesion.tareas.some((tarea) => !tareaEnBlanco(tarea) && !/-COMP$/i.test(tarea.tarea))) &&
      !(await confirmar({ titulo: "¿Rehacer los días?", texto: "Se vacían las tareas que ya has rellenado. Se puede deshacer.", aceptar: "Rehacer" }))
    ) {
      return;
    }

    cambiaMicro((actual) =>
      conPartido(
        {
          temporada: actual?.temporada || TEMPORADA,
          micro: actual?.micro || ultimoMicro + 1,
          rival: actual?.rival || proximo.rival.toUpperCase(),
          sesiones: armaSesiones(
            proximo,
            anterior,
            actual?.sesiones.filter((sesion) => sesion.libre).map((sesion) => sesion.fecha),
          ),
        },
        textoDelPartido(proximo.rival, proximo.lado),
      ),
    );

    setEscrito(null);

    toast.success("Días rehechos con el calendario");
  }, [micro, proximo, anterior, ultimoMicro, cambiaMicro]);

  /* ------------------- PASO 1: LA SEMANA ------------------- */

  const diasPlan = useMemo(() => (proximo ? diasDeVentana(proximo, anterior) : []), [proximo, anterior]);

  /*
  | LOS MD QUE SE ENTRENAN (16/11/2026, jueces): proponía «7 días de entreno,
  | 1 libre» con una temporada que va a 3,5 días por micro. Ahora se cuenta,
  | con la misma regla que /microcycles (lib/microciclo/cuenta.ts), en cuántas
  | semanas de liga se entrena cada MD; la propuesta entrena los que salen en
  | la mitad o más, y lo dice con su base.
  */
  const usoMd = useMemo<UsoDeMd | null>(() => {
    const todas = registro?.tareas ?? [];

    if (!todas.length) return null;

    const deLiga = new Set(
      cuentaMicros(filasDeCuenta(todas))
        .filter((c) => c.partidos > 0 && c.tareasEntreno > 0 && c.rival && rivalDelMicro(c.rival) !== "Sin partido" && !/introduct|pretemporada|amistos/i.test(c.rival))
        .map((c) => c.micro),
    );
    const porMicro = new Map<number, Set<string>>();

    for (const t of todas) {
      if (!deLiga.has(t.micro) || !t.md.trim() || !t.tarea.trim()) continue;
      if (esFilaDePartido({ md: t.md, fase: t.fase, tipo: t.tipoTarea, contenidoPrincipal: t.contenidoPrincipal })) continue;

      const set = porMicro.get(t.micro) ?? new Set<string>();

      set.add(normalizaMd(t.md));
      porMicro.set(t.micro, set);
    }

    /*
    | 17/11/2026 (jueces): una semana de 9 días no se propone con la cuenta de
    | las de 7. La duración de cada micro de liga es lo que hay entre su
    | partido y el anterior (las filas de partido de la hoja); si hay 3 o más
    | semanas de la misma duración que la que se prepara, se cuenta sólo con
    | ellas. Si no, con todas, y la frase lo dice.
    */
    const partidoDe = new Map<number, string>();

    for (const t of todas) {
      if (!deLiga.has(t.micro) || !esFilaDePartido({ md: t.md, fase: t.fase, tipo: t.tipoTarea, contenidoPrincipal: t.contenidoPrincipal })) continue;

      const iso = fechaIsoDeHoja(t.fecha);

      if (iso && !partidoDe.has(t.micro)) partidoDe.set(t.micro, iso);
    }

    const fechasPartido = [...partidoDe.entries()].sort((a, b) => a[1].localeCompare(b[1]));
    const duracion = new Map<number, number>();

    fechasPartido.forEach(([m, f], i) => {
      if (i === 0) return;

      duracion.set(m, Math.round((Date.parse(`${f}T12:00:00Z`) - Date.parse(`${fechasPartido[i - 1][1]}T12:00:00Z`)) / 86_400_000));
    });

    const dias = diasPlan.length;
    const iguales = [...porMicro.keys()].filter((m) => duracion.get(m) === dias);
    const usadas = dias > 0 && iguales.length >= 3 ? iguales : [...porMicro.keys()];
    const veces = new Map<string, number>();

    for (const m of usadas) for (const md of porMicro.get(m) ?? []) veces.set(md, (veces.get(md) ?? 0) + 1);

    return { base: usadas.length, veces, dias: usadas === iguales && dias > 0 ? dias : undefined, diasSemana: dias };
  }, [registro, diasPlan]);

  const libresMarcados = useMemo(
    () => new Set(libresPlan ?? libresPorDefecto(diasPlan, usoMd)),
    [libresPlan, diasPlan, usoMd],
  );

  /* Un día a entreno o a libre: desde la tarjeta o pulsando su barra (28/11/2026). */
  const cambiaLibrePlan = (fecha: string, libre: boolean) => {
    const siguiente = new Set(libresMarcados);

    if (libre) siguiente.add(fecha);
    else siguiente.delete(fecha);

    setLibresPlan([...siguiente]);
  };

  /*
  | LA CARGA DE CADA MD EN LA TEMPORADA (17/11/2026, jueces): para ver el
  | efecto de la propuesta antes de crear. UA de un día = suma de la «Carga
  | Ponderada» de sus tareas de entreno (minutos × intensidad); por MD, la
  | media de los días con carga apuntada. Sin 3 días con carga, ese MD no
  | lleva cifra.
  */
  /*
  | 27/12/2026 (jueces de fútbol): aquí MD-1 daba ≈ 171 UA y en /micro_calendar
  | ≈ 162. Ahora las dos pantallas arman los días con lib/microciclo/carga-md.ts
  | (`diasDeCarga`): el MD del calendario (el día después del partido es MD+1),
  | sólo las tareas hechas (fuera las que «no se hicieron» según los equipos de
  | Jugadores sesión) y sólo los días ya pasados.
  */
  const fechasPartidoCal = useMemo(() => fechasDePartido(calendario.map((p) => String(p?.cuando ?? ""))), [calendario]);
  const { almacen: almacenParaCarga } = useDiasConectados(SIN_FECHAS_CARGA, { entreno: false });
  /* 27/12/2026: los dos accesos del rival que salen fuera del «Ir a» (sus goles y su ABP). */
  const jornadasRivales = useJornadasRivales();
  const cargaMd = useMemo(() => {
    const todas = registro?.tareas ?? [];
    const porFecha = new Map<string, typeof todas>();

    for (const t of todas) {
      if (!(t.carga > 0)) continue;
      if (esFilaDePartido({ md: t.md, fase: t.fase, tipo: t.tipoTarea, contenidoPrincipal: t.contenidoPrincipal })) continue;
      const fecha = fechaIsoDeHoja(t.fecha);
      if (!fecha) continue;
      porFecha.set(fecha, [...(porFecha.get(fecha) ?? []), t]);
    }

    const lista: TareaDeCarga[] = [];

    porFecha.forEach((ts, fecha) => {
      const no = hoy ? estadoDelDia(fecha, hoy, todas, almacenParaCarga).noHechas : new Set<string>();
      for (const t of ts) if (!no.has(String(t.tarea ?? "").trim())) lista.push({ fecha, md: t.md, ua: t.carga });
    });

    return mediasDeCargaPorMd(diasDeCarga(lista, fechasPartidoCal), hoy || undefined);
  }, [registro, hoy, fechasPartidoCal, almacenParaCarga]);

  /* La carga de la semana con los días marcados de entreno, a la media de su MD. */
  const cargaSemana = useMemo(() => {
    const entreno = diasPlan.filter((d) => !d.esPartido && !libresMarcados.has(d.fecha));
    /* 05/12/2026: el MD+1 con la media de los MD+1, como en su tarjeta. */
    const mdDe = (d: (typeof diasPlan)[number]) => normalizaMd(d.postPartido ? "MD+1" : d.md);
    const conCifra = entreno.filter((d) => cargaMd.has(mdDe(d)));

    return conCifra.length ? { ua: conCifra.reduce((s, d) => s + (cargaMd.get(mdDe(d))?.ua ?? 0), 0), dias: conCifra.length, de: entreno.length } : null;
  }, [diasPlan, libresMarcados, cargaMd]);

  /* 14/12/2026 (2.ª vuelta, marketing): la base de esas medias, dicha (los días ya entrenados con carga apuntada; la misma que la del gráfico). */
  const diasBaseCarga = useMemo(() => [...cargaMd.values()].filter((c) => c.ua > 0 && c.n > 0).reduce((s, c) => s + c.n, 0), [cargaMd]);

  /* La frase de la propuesta, con su base: «entrenar MD-4, MD-3, MD-2 y MD-1, como en la mayoría de 21 semanas de liga». */
  const propuestaDias = useMemo(() => {
    if (!usoMd || usoMd.base < BASE_USO_MD) return null;

    const libresProp = new Set(libresPorDefecto(diasPlan, usoMd));
    const entrena = diasPlan.filter((d) => !d.esPartido && !libresProp.has(d.fecha)).map((d) => d.md);

    if (!entrena.length) return null;

    /* 27/12/2026 (marketing): «de MD-4 a MD-1» si son seguidos; si no, la lista. */
    const nums = entrena.map((md) => /^MD-(\d+)$/i.exec(md.trim())?.[1]).map((n) => (n ? Number(n) : NaN));
    const seguidos = entrena.length >= 3 && nums.every((n) => Number.isFinite(n)) && nums.every((n, i) => i === 0 || nums[i - 1] - n === 1);
    const lista = seguidos
      ? `de ${entrena[0]} a ${entrena[entrena.length - 1]}`
      : entrena.length === 1
        ? entrena[0]
        : `${entrena.slice(0, -1).join(", ")} y ${entrena[entrena.length - 1]}`;

    const semanas = usoMd.dias ? `semanas de liga de ${usoMd.dias} días` : "semanas de liga";
    /* La cifra real: en cuántas de esas semanas se entrenaron todos los días propuestos (el que menos). */
    const minimo = Math.min(...entrena.map((md) => usoMd.veces.get(normalizaMd(md)) ?? 0));

    /* 20/11/2026 (fútbol, ronda 5): sin jerga de analista; el porqué de los días libres va a la ayuda. */
    return minimo >= usoMd.base
      ? `Entrena ${lista}: así fue en las ${usoMd.base} ${semanas}.`
      : `Entrena ${lista}: así fue en al menos ${minimo} de las ${usoMd.base} ${semanas}.`;
  }, [usoMd, diasPlan]);

  /* El día siguiente al partido anterior: en pantalla se lee MD+1, como en la portada. */
  const fechaPost = useMemo(() => diasPlan.find((d) => d.postPartido && !d.esPartido)?.fecha ?? null, [diasPlan]);

  /* Los MD de entreno de la semana nueva (sin el partido ni los libres): para avisar de los que el origen no tiene. */
  const mdSemana = useMemo(
    () => diasPlan.filter((d) => !d.esPartido && !libresMarcados.has(d.fecha) && d.md).map((d) => d.md),
    [diasPlan, libresMarcados],
  );

  /*
  | 20/11/2026 (jueces): por defecto, el último micro cerrado que entrena los
  | MISMOS MD que la semana nueva. Elegía el 21 y en el mismo bloque avisaba de
  | que no tenía MD-4 y proponía el 22; ahora sale el 22 y el aviso sólo queda
  | si no hay ninguno que los tenga todos.
  */
  const ultimoConTareas = useMemo(() => {
    if (ultimoCerrado === null) return null;

    const norma = (md: string) => md.trim().toUpperCase().replace(/s+/g, "");
    const pide = [...new Set(mdSemana.map(norma))].filter(Boolean);

    if (!pide.length) return ultimoCerrado;

    const mdsDe = new Map<number, Set<string>>();

    for (const t of registro?.tareas ?? []) {
      if (!t.md.trim() || !t.tarea.trim() || esFilaDePartido({ md: t.md, fase: t.fase, tipo: t.tipoTarea, contenidoPrincipal: t.contenidoPrincipal })) continue;
      const set = mdsDe.get(t.micro) ?? new Set<string>();

      set.add(norma(t.md));
      mdsDe.set(t.micro, set);
    }

    const igual = microsDeLaHoja.find((uno) => uno.tareas > 0 && uno.micro <= ultimoCerrado && pide.every((md) => mdsDe.get(uno.micro)?.has(md)));

    return igual?.micro ?? ultimoCerrado;
  }, [ultimoCerrado, mdSemana, registro, microsDeLaHoja]);

  /* El micro del que se parte al crear, y si tiene minutos que copiar (11/11/2026). */
  const microOrigen = partirDe === "ultimo" ? ultimoConTareas : partirDe ? Number(partirDe) : null;
  const origenConMinutos = (registro?.tareas ?? []).some(
    (t) =>
      t.micro === microOrigen &&
      (t.tiempo || 0) > 0 &&
      !esFilaDePartido({ md: t.md, fase: t.fase, tipo: t.tipoTarea, contenidoPrincipal: t.contenidoPrincipal }),
  );

  /** La semana del próximo partido, sin tareas: los días del calendario, los libres marcados y la fila del partido con su rival. */
  const semanaNueva = (partidoNuevo: PartidoNuestro): MicroNuevo =>
    conPartido(
      {
        temporada: temporadaHoja,
        micro: ultimoMicro + 1,
        rival: partidoNuevo.rival.toUpperCase(),
        sesiones: armaSesiones(partidoNuevo, anterior, [...libresMarcados]),
      },
      textoDelPartido(partidoNuevo.rival, partidoNuevo.lado),
    );

  const creaMicro = () => {
    if (!proximo) return;

    const vacio = semanaNueva(proximo);

    /* Lo ya relleno en la hoja es la base: el último micro, o el elegido. */
    const origen =
      partirDe === "ultimo" ? ultimoConTareas : partirDe ? Number(partirDe) : null;

    const hecho = origen ? copiaSobre(vacio, origen) : null;

    /*
    | «Rellenar con la semana tipo» (16/11/2026): los días de entreno que el
    | origen deja en blanco entran con la sesión tipo de su MD.
    */
    let base = hecho?.micro ?? vacio;
    let conTipo = 0;

    if (tipoEnBlanco && origen) {
      base.sesiones.forEach((sesion, indice) => {
        if (sesion.libre || !sesion.md.trim() || sesion.md.trim().toUpperCase() === "MD") return;
        if (!sesion.tareas.every((tarea) => tareaEnBlanco(tarea) || /-COMP$/i.test(tarea.tarea))) return;

        const tipo = sesionTipo(microsParaCopiar, sesion.md);

        if (!tipo) return;

        base = pegaEnDia(base, indice, tipo.tareas.map((tarea, i) => tareaDeLaHoja(tarea, sesion.dia, i + 1, false)), "anadir");
        conTipo += 1;
      });
    }

    reiniciaMicro(base);
    setEditando(null);
    setReemplazar(false);
    setEscrito(null);

    const libres = libresMarcados.size;

    toast.success(`Microciclo ${ultimoMicro + 1} creado`, {
      description:
        `${plural(diasPlan.length - libres - 1, "día de entreno", "días de entreno")}, ${plural(libres, "libre", "libres")} y el partido.` +
        (hecho
          ? ` Relleno con ${plural(hecho.puestas, "tarea", "tareas")} del micro ${origen}${hecho.rival ? ` (${hecho.rival})` : ""}, atadas por MD: cambia lo que toque.`
          : "") +
        (conTipo ? ` ${plural(conTipo, "día", "días")} con su sesión tipo.` : ""),
    });
  };

  /*
  | EDITAR UNO QUE YA ESTÁ
  |
  | Se lee de la hoja con todas sus columnas (el CSV no trae la demanda
  | cognitiva y va minutos por detrás). Si la hoja no contesta, no se abre:
  | editar con datos incompletos y reescribir borraría lo que falta.
  */
  const abreParaEditar = async (numero: number): Promise<MicroNuevo | null> => {
    if (
      micro &&
      micro.sesiones.some((sesion) => sesion.tareas.some((tarea) => !tareaEnBlanco(tarea) && !/-COMP$/i.test(tarea.tarea))) &&
      !(await confirmar({ titulo: "¿Abrir el otro microciclo?", texto: "Tienes un microciclo a medias en pantalla.", aceptar: "Dejarlo y abrir el otro" }))
    ) {
      return null;
    }

    const suyo = registro?.micros.find((uno) => uno.micro === numero);

    setAbriendo(true);

    const aviso = toast.loading(`Leyendo el microciclo ${numero} de la hoja…`);

    try {
      const respuesta = await fetch("/api/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "filas", micro: numero, temporada: suyo?.temporada ?? "" }),
      });

      const datos = (await respuesta.json()) as { ok?: boolean; error?: string; filas?: Record<string, unknown>[] };

      if (!respuesta.ok || !datos.ok || !Array.isArray(datos.filas)) {
        throw new Error(datos.error ?? `HTTP ${respuesta.status}`);
      }

      if (datos.filas.length === 0) throw new Error("La hoja no tiene filas de ese microciclo.");

      const abierto = microDeFilas(datos.filas, {
        temporada: suyo?.temporada ?? temporadaHoja,
        micro: numero,
        rival: suyo?.rival ?? "",
      });

      reiniciaMicro(abierto);
      setFirmaHoja({ micro: numero, firma: JSON.stringify(filasDelMicro(abierto)) });

      setEditando(numero);
      setReemplazar(true);
      setEscrito(null);

      toast.success(`Microciclo ${numero} abierto`, {
        id: aviso,
        description: `${plural(datos.filas.length, "fila", "filas")}. Al escribir se sustituyen en el mismo sitio de la hoja.`,
      });

      return abierto;
    } catch (error) {
      const dice = error instanceof Error ? error.message : "Inténtalo otra vez";

      toast.error("No se ha podido abrir", {
        id: aviso,
        description: /acci[oó]n|action|desconocid|reconocid/i.test(dice)
          ? "La hoja todavía no conoce la lectura del registro: falta pegar scripts/abp-hoja.gs en el Apps Script del libro de ABP y publicar versión nueva."
          : dice,
      });
    } finally {
      setAbriendo(false);
    }

    return null;
  };

  /** Añade un día a mano, en su sitio del calendario. */
  const anadeDia = () => {
    if (!micro || !/^\d{4}-\d{2}-\d{2}$/.test(diaNuevo)) return;

    if (micro.sesiones.some((sesion) => sesion.fecha === diaNuevo)) {
      toast.error("Ese día ya está en el microciclo");

      return;
    }

    const dia = diaKeyDe(diaNuevo);

    cambiaMicro({
      ...micro,
      sesiones: [
        ...micro.sesiones,
        {
          fecha: diaNuevo,
          dia,
          md: "",
          tareas: Array.from({ length: TAREAS_POR_SESION }, (_, i) => tareaVacia(dia, i + 1)),
        },
      ].sort((a, b) => a.fecha.localeCompare(b.fecha)),
    });

    setDiaNuevo("");

    toast.success(`${etiquetaDia(diaNuevo)} añadido`, { description: "Ponle su MD (MD-3, MD+1…)." });
  };

  /** Mueve una tarea dentro de su sesión. */
  const mueveTarea = (indice: number, desde: number, hasta: number) => {
    if (!micro) return;

    const tareas = [...micro.sesiones[indice].tareas];

    if (hasta < 0 || hasta >= tareas.length) return;

    const [una] = tareas.splice(desde, 1);

    tareas.splice(hasta, 0, una);

    cambiaSesion(indice, { tareas });
  };

  /** Cambiar un día a libre o a entreno con el microciclo ya creado. */
  const cambiaLibre = (fecha: string, libre: boolean) => {
    if (!micro) return;

    const indice = micro.sesiones.findIndex((sesion) => sesion.fecha === fecha);
    const sesion = micro.sesiones[indice];

    if (!sesion || Boolean(sesion.libre) === libre) return;

    if (libre) {
      const rellenas = sesion.tareas.filter((tarea) => !tareaEnBlanco(tarea)).length;

      cambiaSesion(indice, { libre: true, tareas: [] });

      /* Sin pregunta: con deshacer, el aviso con su botón protege igual y no corta el trabajo. */
      if (rellenas > 0) {
        toast(`${mayuscula(etiquetaDia(fecha))} pasa a libre`, {
          description: `Se han quitado sus ${plural(rellenas, "tarea", "tareas")}.`,
          action: { label: "Deshacer", onClick: deshaz },
        });
      }
    } else {
      cambiaSesion(indice, {
        libre: false,
        tareas: Array.from({ length: TAREAS_POR_SESION }, (_, i) => tareaVacia(sesion.dia, i + 1)),
      });
    }
  };

  const yaEnLaHoja = useMemo(
    () =>
      (micro !== null && editando === micro.micro) ||
      (registro?.micros.some((uno) => uno.micro === micro?.micro) ?? false),
    [registro, micro, editando],
  );

  /* El partido de ese microciclo, para pintarlo al lado: al crear, el del
     calendario; al editar, el del rival más cercano a sus fechas. */
  const partidoDelMicro = useMemo(() => {
    if (!micro) return null;

    if (editando === null) return proximo;

    const fin = micro.sesiones[micro.sesiones.length - 1]?.fecha ?? "";

    /* Por fecha: el nombre de la hoja («ATL MADRID B») no tiene por qué
       coincidir con el del calendario («Atlético Madrileño»). */
    return (
      alrededorDe(calendario, 0)
        .todos.filter((uno) => uno?.rival)
        .sort(
          (a, b) =>
            Math.abs(Date.parse(soloDia(a.cuando)) - Date.parse(fin)) -
            Math.abs(Date.parse(soloDia(b.cuando)) - Date.parse(fin)),
        )[0] ?? null
    );
  }, [calendario, editando, micro, proximo]);

  const filas = useMemo(() => (micro ? filasDelMicro(micro) : []), [micro]);

  /* Para decir si lo de la pantalla ya está en la hoja (26/12/2026). */
  const firmaActual = useMemo(() => JSON.stringify(filas), [filas]);

  const problemas = useMemo(
    () => {
      if (!micro) return [];

      /*
      | Una semana de nueve días tiene dos sábados y dos domingos: sus tareas
      | se llaman igual («S-T1») y la hoja las distingue por la fecha. Las
      | repetidas sólo se permiten en ese caso —o al editar uno que ya las
      | traía—; en una semana normal siguen siendo un error.
      */
      const letras = micro.sesiones.filter((sesion) => sesion.tareas.length > 0).map((sesion) => sesion.dia);

      const letrasRepetidas = new Set(letras).size < letras.length;

      return revisaMicro(micro, { permitirRepetidas: editando !== null || letrasRepetidas });
    },
    [micro, editando],
  );

  const cuentas = useMemo(
    () => (micro ? minutosDe(micro.sesiones) : { porFecha: {}, total: 0, tareas: 0 }),
    [micro],
  );

  /* Las que se quedan fuera por no tener nada: se dice, para que no sorprenda. */
  const enBlanco = useMemo(
    () =>
      micro
        ? micro.sesiones.reduce(
            (suma, sesion) => suma + (sesion.libre ? 0 : sesion.tareas.filter(tareaEnBlanco).length),
            0,
          )
        : 0,
    [micro],
  );

  const deAbp = useMemo(() => (micro ? minutosAbp(micro.sesiones) : 0), [micro]);

  /* Las cuentas de la semana, las mismas en la cabecera, el tablero, la barra y la lámina. */
  const semana = useMemo(
    () => (micro ? cuentasDeLaSemana(micro) : { tareas: 0, porDefinir: 0, entreno: 0, sinMinutos: 0, partido: 0, filas: 0, sesiones: 0, libres: 0 }),
    [micro],
  );

  /* «Microciclo 19 · FC Cartagena · 5 días de entreno, 0 libres». */
  const titularSemana = useMemo(() => {
    if (!micro) return "";

    const rival = (partidoDelMicro?.rival || micro.rival || "").trim();

    return [
      `Microciclo ${micro.micro}`,
      rival,
      `${plural(semana.sesiones, "día de entreno", "días de entreno")}, ${plural(semana.libres, "libre", "libres")}`,
    ]
      .filter(Boolean)
      .join(" · ");
  }, [micro, partidoDelMicro, semana.sesiones, semana.libres]);

  /* Cómo suele ser cada MD esta temporada, sin contar el microciclo que se edita. */
  const referencia = useMemo(
    () => referenciaPorMd(registro?.tareas ?? [], { sinMicro: micro?.micro, temporada: micro?.temporada }),
    [registro, micro?.micro, micro?.temporada],
  );

  /* Lo que conviene mirar antes de mandarla: no impide escribir. */
  const avisos = useMemo(
    () => (micro ? avisosDeLaSemana(micro, (fecha) => mayuscula(etiquetaDia(fecha)), referencia) : []),
    [micro, referencia],
  );

  /*
  | LO QUE PASÓ EN LA SESIÓN (24/10/2026). Los equipos de Jugadores sesión y
  | el análisis de entrenamiento de cada día, sólo leídos; lo que se cambió en
  | la sesión llega como propuesta y se acepta con un clic: entra en el micro
  | como cualquier otro cambio (con deshacer) y se escribe en la hoja con
  | «Escribir en la hoja». Ver lib/sesion-dia/conexion.ts.
  */
  const fechasMicro = useMemo(() => (micro?.sesiones ?? []).map((s) => s.fecha), [micro]);

  const { almacen: almacenEquipos, entrenos } = useDiasConectados(fechasMicro);

  const aceptaPropuesta = (indice: number, p: Propuesta | "todas") => {
    if (!micro) return;

    const sesion = micro.sesiones[indice];
    const equipos = sesionDeFecha(almacenEquipos?.sesiones, sesion.fecha);

    if (!equipos) return;

    const tareas = p === "todas" ? aplicaTodasLasPropuestas(sesion, micro, equipos) : aplicaPropuesta(sesion.tareas, planDeSesionNueva(sesion, micro), p, sesion.dia);

    cambiaSesion(indice, { tareas });
    toast.success(p === "todas" ? "Lo de la sesión, en el plan" : "Cambio de la sesión en el plan", {
      description: "Se escribe en la hoja con «Escribir en la hoja».",
      action: { label: "Deshacer", onClick: deshaz },
    });
  };

  /* ------------------------ EL TABLERO ------------------------ */

  const alMover =(desde: { sesion: number; tarea: number }, hasta: { sesion: number; indice: number }) => {
    if (!micro) return;

    const nuevo = mueveTareaEnSemana(micro, desde, hasta);

    if (nuevo === micro) return;

    cambiaMicro(nuevo);
  };

  const alCopiarDia = (desde: number, hasta: number) => {
    if (!micro) return;

    const { micro: nuevo, copiadas } = copiaDia(micro, desde, hasta);

    if (copiadas === 0) return;

    cambiaMicro(nuevo);

    toast.success(`${plural(copiadas, "tarea copiada", "tareas copiadas")} al ${etiquetaDia(micro.sesiones[hasta].fecha)}`, {
      description: "Sin tiempo ni intensidad, que son de la sesión que se haga.",
      action: { label: "Deshacer", onClick: deshaz },
    });
  };

  /*
  | COPIAR UN DÍA O UNA TAREA DE OTRO MICROCICLO (02/11/2026)
  |
  | Lo elegido entra en el día como cualquier otro cambio: con deshacer, y sin
  | escribir nada en la hoja hasta «Escribir en la hoja».
  */
  const pegaTareasDeLaHoja = (indice: number, copia: CopiaElegida) => {
    if (!micro) return;

    const sesion = micro.sesiones[indice];

    if (!sesion || copia.tareas.length === 0) return;

    const nuevas = copia.tareas.map((tarea, i) => tareaDeLaHoja(tarea, sesion.dia, i + 1, copia.conTiempos));

    cambiaMicro(pegaEnDia(micro, indice, nuevas, copia.modo));
    setCopiarEn(null);

    toast.success(
      copia.tareas.length === 1
        ? `Tarea copiada al ${etiquetaDia(sesion.fecha)}`
        : `${plural(copia.tareas.length, "tarea copiada", "tareas copiadas")} al ${etiquetaDia(sesion.fecha)}`,
      {
        description: `De ${copia.origen}${copia.modo === "reemplazar" ? ", en lugar de lo que había" : ", detrás de lo que ya tenía"}.${copia.conTiempos ? "" : " Sin tiempo ni intensidad."}`,
        action: { label: "Deshacer", onClick: deshaz },
      },
    );
  };

  /** Los atajos de un día vacío: la sesión tipo de su MD o el último día con ese MD. */
  const rellenaDia = (indice: number, como: "tipo" | "ultimo") => {
    if (!micro) return;

    const sesion = micro.sesiones[indice];

    if (!sesion) return;

    if (como === "tipo") {
      const tipo = sesionTipo(microsParaCopiar, sesion.md);

      if (tipo) pegaTareasDeLaHoja(indice, { tareas: tipo.tareas, modo: "anadir", conTiempos: false, origen: `la sesión tipo del ${tipo.md}` });

      return;
    }

    const ultimo = ultimosDelMd(microsParaCopiar, sesion.md, 1)[0];

    if (ultimo) {
      pegaTareasDeLaHoja(indice, {
        tareas: ultimo.dia.tareas,
        modo: "anadir",
        conTiempos: false,
        origen: `el ${etiquetaDia(ultimo.dia.fecha)} (${ultimo.dia.md}) del micro ${ultimo.micro.micro}${ultimo.micro.rival ? ` · ${ultimo.micro.rival}` : ""}`,
      });
    }
  };

  /*
  | TODA LA SEMANA DE UNA VEZ (26/12/2026). Los días de entreno vacíos se
  | rellenan con la sesión tipo de su MD o con el último día con ese MD, en un
  | solo cambio (un solo Ctrl+Z). Un bucle de `rellenaDia` no vale: cada
  | llamada parte del micro de antes y se quedaría sólo con el último día.
  */
  const diasVacios = (micro?.sesiones ?? [])
    .map((sesion, indice) => ({ sesion, indice }))
    .filter(
      ({ sesion }) =>
        !sesion.libre &&
        Boolean(sesion.md.trim()) &&
        !/^MD$/i.test(sesion.md.trim()) &&
        !sesion.tareas.some(esCompeticion) &&
        sesion.tareas.every(tareaEnBlanco),
    );

  const origenDelVacio = (sesion: SesionNueva, como: "tipo" | "ultimo") =>
    como === "tipo" ? sesionTipo(microsParaCopiar, sesion.md)?.tareas : ultimosDelMd(microsParaCopiar, sesion.md, 1)[0]?.dia.tareas;

  const vaciosConTipo = diasVacios.filter(({ sesion }) => origenDelVacio(sesion, "tipo")?.length).length;
  const vaciosConUltimo = diasVacios.filter(({ sesion }) => origenDelVacio(sesion, "ultimo")?.length).length;

  const rellenaVacios = (como: "tipo" | "ultimo") => {
    if (!micro) return;

    let nuevo = micro;
    let dias = 0;
    let puestas = 0;

    for (const { sesion, indice } of diasVacios) {
      const origen = origenDelVacio(sesion, como);

      if (!origen?.length) continue;

      nuevo = pegaEnDia(nuevo, indice, origen.map((tarea, i) => tareaDeLaHoja(tarea, sesion.dia, i + 1, false)), "anadir");
      dias += 1;
      puestas += origen.length;
    }

    if (!dias) return;

    cambiaMicro(nuevo);

    toast.success(`${plural(dias, "día rellenado", "días rellenados")} · ${plural(puestas, "tarea", "tareas")}`, {
      description: `${como === "tipo" ? "Con la sesión tipo de su MD" : "Como el último día con su MD"}, sin tiempo ni intensidad. Cambia lo que toque en la rejilla.`,
      action: { label: "Deshacer", onClick: deshaz },
    });
  };

  /* La semana anterior en la hoja (el micro con tareas justo antes de éste), para copiarla de un toque. */
  const microAnterior = micro
    ? [...(registro?.micros ?? [])].filter((uno) => uno.tareas > 0 && uno.micro < micro.micro).sort((a, b) => b.micro - a.micro)[0] ?? null
    : null;

  const copiaSemanaAnterior = async () => {
    if (!micro || !microAnterior) return;

    const conAlgo = micro.sesiones.some((sesion) => sesion.tareas.some((tarea) => !tareaEnBlanco(tarea) && !esCompeticion(tarea)));

    if (
      conAlgo &&
      !(await confirmar({
        titulo: `¿Copiar la semana del micro ${microAnterior.micro}?`,
        texto: "Sustituye las tareas de los días que encuentran su MD; los demás se quedan como están. Se deshace con Ctrl+Z.",
        aceptar: "Copiar",
      }))
    ) {
      return;
    }

    copiaDe(microAnterior.micro);
  };

  /** Pone los minutos habituales en las tareas del día que no los tienen. */
  const ponMinutosHabituales = (indice: number) => {
    if (!micro) return;

    const { tareas, puestas } = conMinutosHabituales(micro.sesiones[indice], catalogo);

    if (puestas === 0) return;

    cambiaSesion(indice, { tareas });

    toast.success(`Minutos habituales en ${plural(puestas, "tarea", "tareas")}`, {
      description: "Los de la última vez que se hizo cada ejercicio (o los de su tipo). Cámbialos si no van.",
      action: { label: "Deshacer", onClick: deshaz },
    });
  };

  /* Del tablero a la ficha de la tarea: se baja hasta ella y se pone el foco en su primer campo. */
  const alAbrir = (sesion: number, tarea: number) => {
    const id = `tarea-${sesion}-${tarea}`;

    setEnfocada(id);

    /* Un respiro: si la tarea se acaba de añadir, todavía no está pintada. */
    window.setTimeout(() => {
      const nodo = document.getElementById(id);

      if (!nodo) return;

      nodo.scrollIntoView({ behavior: "smooth", block: "center" });
      nodo.querySelector<HTMLElement>("input,select,textarea")?.focus({ preventScroll: true });
    }, 60);
  };

  /* Ctrl+Z deshace y Ctrl+Y (o Ctrl+Mayús+Z) rehace, también con el foco en un campo: el deshacer del navegador no sabe de este estado. */
  const hayMicro = Boolean(micro);

  useEffect(() => {
    if (!hayMicro) return;

    const alTeclear = (evento: KeyboardEvent) => {
      if (!(evento.ctrlKey || evento.metaKey) || evento.altKey) return;

      /* Escribiendo en el buscador de la cabecera o en otra ventana, Ctrl+Z es suyo, no del microciclo. */
      const donde = evento.target instanceof Element ? evento.target : null;

      if (donde && donde.closest("input,textarea,select,[contenteditable]") && !donde.closest("#editor-microciclo")) return;

      if (donde?.closest("[role=dialog]")) return;

      const tecla = evento.key.toLowerCase();

      if (tecla === "z" && !evento.shiftKey) {
        evento.preventDefault();
        deshaz();
      } else if (tecla === "y" || (tecla === "z" && evento.shiftKey)) {
        evento.preventDefault();
        rehaz();
      }
    };

    window.addEventListener("keydown", alTeclear);

    return () => window.removeEventListener("keydown", alTeclear);
  }, [hayMicro, deshaz, rehaz]);

  /*
  | ATAJOS DEL DÍA (02/11/2026), con el foco en cualquier sitio de un día:
  |   Alt+N  tarea nueva al final del día (y el foco en ella)
  |   Alt+C  copiar un día (o una tarea) de otro microciclo
  | Por `code` y no por `key`: en el Mac, Alt+letra escribe otro carácter.
  */
  useEffect(() => {
    if (!hayMicro) return;

    const alTeclear = (evento: KeyboardEvent) => {
      if (!evento.altKey || evento.ctrlKey || evento.metaKey || evento.shiftKey) return;

      if (evento.code !== "KeyN" && evento.code !== "KeyC") return;

      const donde = evento.target instanceof Element ? evento.target.closest<HTMLElement>("[data-sesion]") : null;

      if (!donde || donde.closest("[role=dialog]")) return;

      const indice = Number(donde.dataset.sesion);

      if (!Number.isInteger(indice)) return;

      evento.preventDefault();

      if (evento.code === "KeyC") {
        setCopiarEn(indice);

        return;
      }

      let nueva = -1;

      cambiaMicro((actual) => {
        const sesion = actual?.sesiones[indice];

        if (!actual || !sesion || sesion.libre) return actual;

        nueva = sesion.tareas.filter((tarea) => !/-COMP$/i.test(tarea.tarea)).length;

        const comp = sesion.tareas.filter((tarea) => /-COMP$/i.test(tarea.tarea));
        const resto = sesion.tareas.filter((tarea) => !/-COMP$/i.test(tarea.tarea));

        return {
          ...actual,
          sesiones: actual.sesiones.map((una, i) =>
            i === indice ? renumera({ ...una, tareas: [...resto, tareaVacia(una.dia, resto.length + 1), ...comp] }) : una,
          ),
        };
      });

      window.setTimeout(() => {
        if (nueva < 0) return;

        const id = `tarea-${indice}-${nueva}`;

        setEnfocada(id);
        document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });
        document.getElementById(id)?.querySelector<HTMLElement>("input")?.focus({ preventScroll: true });
      }, 80);
    };

    window.addEventListener("keydown", alTeclear);

    return () => window.removeEventListener("keydown", alTeclear);
  }, [hayMicro, cambiaMicro]);

  /* --------------------- LA LÁMINA Y EL TEXTO --------------------- */

  /*
  | En segundo plano (08/11/2026, como en ABP): el clic deja el encargo con la
  | semana de ese momento y la lámina se pinta en la «mesa» del gestor de
  | descargas; la píldora enseña el progreso y avisa al terminar, aunque se
  | cambie de pantalla.
  */
  const tituloLamina = (formato: "png" | "pdf") => `${formato === "png" ? "Lámina PNG" : "PDF"} de la semana · Microciclo ${micro?.micro ?? ""}`;

  const exporta = (formato: "png" | "pdf") => {
    if (!micro) return;

    const titulo = tituloLamina(formato);

    if (descargaEnMarcha(titulo)) return;

    const nombre = `RMCF Castilla - Microciclo ${micro.micro} - ${apodo(partidoDelMicro?.rival || micro.rival, "semana")}`;

    encargaDescarga({
      titulo,
      vuelta: "/laboratorio/microciclo",
      mesa: (
        <div data-lamina-semana>
          <LaminaSemana micro={micro} partido={partidoDelMicro} referencia={referencia} />
        </div>
      ),
      ancho: LAMINA.ancho,
      tarea: async ({ raiz, avanza }) => {
        const nodo = raiz?.querySelector<HTMLElement>("[data-lamina-semana]")?.firstElementChild as HTMLElement | null | undefined;

        if (!nodo) throw new Error("No se ha podido montar la lámina.");

        avanza("Dibujando la lámina…", 0.2);

        /* El alto sale del contenido: una semana corta no deja media hoja vacía. */
        const alto = Math.max(LAMINA.altoMinimo, Math.ceil(nodo.offsetHeight));

        const { dataUrl } = await capturaNodo(nodo, {
          formato: formato === "pdf" ? "jpeg" : "png",
          pixelRatio: 1.5,
          backgroundColor: "#FFFFFF",
          width: LAMINA.ancho,
          height: alto,
        });

        if (formato === "png") return { blob: await (await fetch(dataUrl)).blob(), nombre: `${nombre}.png` };

        avanza("Montando el PDF…", 0.8);

        const doc = await pdfDeHojas([
          { imagen: dataUrl, ancho: LAMINA.ancho, alto, orientacion: "landscape", margen: 18 },
        ]);

        return { blob: doc.output("blob"), nombre: `${nombre}.pdf` };
      },
    });
  };

  const copiaTexto = async () => {
    if (!micro) return;

    const texto = resumenDeLaSemana(micro, partidoDelMicro, etiquetaDia);

    try {
      await navigator.clipboard.writeText(texto);

      toast.success("Semana copiada", { description: "Lista para pegar en el grupo del cuerpo técnico." });
    } catch {
      toast.error("El navegador no deja copiar", { description: "Prueba con la lámina en PNG." });
    }
  };

  /*
  | Mandar al cuerpo técnico (21/10/2026): abre WhatsApp o el correo con la
  | semana ya escrita, y quien lo usa elige a quién y pulsa enviar. No se
  | manda nada solo. La lámina se adjunta a mano: se descarga a la vez.
  */
  const manda = (por: "whatsapp" | "correo") => {
    if (!micro) return;

    const texto = resumenDeLaSemana(micro, partidoDelMicro, etiquetaDia);

    if (por === "whatsapp") {
      window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
    } else {
      const asunto = `Microciclo ${micro.micro} · ${partidoDelMicro?.rival || micro.rival}`;

      window.location.href = `mailto:?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(texto.split("*").join(""))}`;
    }

    void exporta("png");
  };

  /* --------------------------- EDICIÓN --------------------------- */

  /* `agrupa`: lo tecleado en un mismo campo se deshace de una vez, no letra a letra. */
  const cambiaSesion = (indice: number, cambio: Partial<SesionNueva>, agrupa?: string) =>
    cambiaMicro(
      (actual) =>
        actual
          ? {
              ...actual,
              sesiones: actual.sesiones.map((sesion, i) =>
                i === indice ? renumera({ ...sesion, ...cambio }) : sesion,
              ),
            }
          : actual,
      { agrupa },
    );

  const cambiaTarea = (sesion: number, tarea: number, cambio: Partial<TareaNueva>) =>
    cambiaMicro((actual) =>
      actual
        ? {
            ...actual,
            sesiones: actual.sesiones.map((una, i) =>
              i === sesion
                ? {
                    ...una,
                    tareas: una.tareas.map((suya, j) =>
                      j === tarea ? { ...suya, ...cambio } : suya,
                    ),
                  }
                : una,
            ),
          }
        : actual,
      { agrupa: `t-${sesion}-${tarea}-${Object.keys(cambio).sort().join(",")}` },
    );

  /**
   * La semana de otro microciclo puesta sobre `base`, atando por MD. Pura:
   * la usan el botón de copiar y la creación del siguiente.
   */
  const copiaSobre = (base: MicroNuevo, numero: number, tiempos = conTiempos) => {
    if (!registro) return null;

    const suyas = registro.tareas.filter((tarea) => tarea.micro === numero);

    if (suyas.length === 0) return null;

    /* Los días libres se quedan libres: sólo se copia en los de entreno y el partido. */
    const activas = base.sesiones.filter((sesion) => !sesion.libre);

    const copiado = copiaEstructura(
      activas,
      suyas.map((tarea) => ({
        dia: tarea.dia || "",
        md: tarea.md,
        tarea: tarea.tarea,
        tipoTarea: tarea.tipoTarea,
        fase: tarea.fase,
        formato: tarea.formato,
        grupo: tarea.grupo,
        contenidoPrincipal: tarea.contenidoPrincipal,
        contenidoSecundario: tarea.contenidoSecundario,
        /* Tiempo e intensidad sólo si se pide: normalmente los rellena otra persona. */
        tiempo: tiempos ? tarea.tiempo : 0,
        intensidad: tiempos ? tarea.intensidad : 0,
        exigCog: Math.round(tarea.exigCog),
        jugadores: tarea.jugadores,
        densidad: tarea.densidad,
        nJug: tarea.nJug,
        nComodines: tarea.nComodines,
        normativa: tarea.normativa,
        incertidumbre: tarea.incertidumbre,
        familiaridad: tarea.familiaridad,
        motivacion: tarea.motivacion,
      })),
    );

    const porFecha = new Map(copiado.sesiones.map((sesion) => [sesion.fecha, sesion]));

    /*
    | La fila del partido es de ESTA semana (21/10/2026): copiar la del micro
    | 18 traía «ALGECIRAS CF - RMCF» al partido del Cartagena. Se queda el
    | rival que ya tenía la semana de destino.
    */
    const partidoDe = (sesion: SesionNueva) => sesion.tareas.find(esCompeticion)?.contenidoSecundario ?? "";

    return {
      micro: {
        ...base,
        sesiones: base.sesiones.map((sesion) => {
          if (sesion.libre) return sesion;

          const copiada = porFecha.get(sesion.fecha);

          if (!copiada) return sesion;

          const suyo = partidoDe(sesion);

          return suyo
            ? {
                ...copiada,
                tareas: copiada.tareas.map((tarea) =>
                  esCompeticion(tarea) ? { ...tarea, contenidoSecundario: suyo } : tarea,
                ),
              }
            : copiada;
        }),
      },
      puestas: copiado.puestas,
      sinPareja: copiado.sinPareja,
      rival: registro.micros.find((uno) => uno.micro === numero)?.rival ?? "",
    };
  };

  /** Copia la semana de otro microciclo sobre ésta, atando por MD. */
  const copiaDe = (numero: number) => {
    if (!micro) return;

    const hecho = copiaSobre(micro, numero);

    if (!hecho) {
      toast.error("Ese microciclo no tiene tareas en la hoja");

      return;
    }

    cambiaMicro(hecho.micro);

    const { puestas, sinPareja, rival } = hecho;

    /*
    | Se cuenta lo que de verdad ha entrado, no lo que traía el otro micro.
    |
    | Si aquella semana tenía cinco días y ésta tiene cuatro, hay tareas que no
    | encuentran su MD y se quedan fuera. Decir «15 tareas copiadas» cuando en
    | la pantalla hay diez es exactamente el tipo de mentira que hace que nadie
    | se fíe de un aviso. El recuento lo lleva `copiaEstructura`, que es quien
    | sabe qué ha colocado: contar las tareas de la pantalla incluía también
    | las vacías que ya estaban.
    */
    toast.success(`Copiado del microciclo ${numero}`, {
      description:
        `${plural(puestas, "tarea", "tareas")}${rival ? ` de la semana del ${rival}` : ""}, atadas por MD.` +
        (sinPareja > 0
          ? ` ${sinPareja} no tenían MD equivalente en esta semana y se han quedado fuera.`
          : "") +
        " Repasa tiempos y contenidos.",
      action: { label: "Deshacer", onClick: deshaz },
    });
  };

  /*
  | COPIAR UN MICROCICLO EN OTRO (07/10/2026)
  |
  | Desde la entrada, sin tener que abrir primero el destino y buscar luego el
  | desplegable de copiar. Si el destino ya está en la hoja se abre (con todas
  | sus columnas) y se le pone encima la semana del otro; si es el siguiente,
  | se crea partiendo del otro. Nada se escribe hasta «Escribir en la hoja».
  */
  const copiaMicroEnOtro = async () => {
    const origen = Number(copiaOrigen);

    if (!origen) return;

    if (copiaDestino === "nuevo") {
      setPartirDe(String(origen));

      if (!proximo) {
        toast.error("No sé cuándo es el próximo partido", {
          description: "Sin calendario no se puede crear la semana nueva.",
        });

        return;
      }

      const vacio = semanaNueva(proximo);

      const hecho = copiaSobre(vacio, origen);

      if (!hecho) {
        toast.error("Ese microciclo no tiene tareas en la hoja");

        return;
      }

      reiniciaMicro(hecho.micro);
      setEditando(null);
      setReemplazar(false);
      setEscrito(null);

      toast.success(`Microciclo ${ultimoMicro + 1} creado desde el ${origen}`, {
        description:
          `${plural(hecho.puestas, "tarea atada", "tareas atadas")} por MD.` +
          (hecho.sinPareja > 0 ? ` ${hecho.sinPareja} sin MD equivalente se han quedado fuera.` : "") +
          " Revisa y pulsa «Escribir en la hoja».",
      });

      return;
    }

    const destino = Number(copiaDestino);

    if (!destino || destino === origen) return;

    const abierto = await abreParaEditar(destino);

    if (!abierto) return;

    const hecho = copiaSobre(abierto, origen);

    if (!hecho) {
      toast.error("Ese microciclo no tiene tareas en la hoja");

      return;
    }

    cambiaMicro(hecho.micro);

    toast.success(`Semana del ${origen} copiada sobre el ${destino}`, {
      description:
        `${plural(hecho.puestas, "tarea atada", "tareas atadas")} por MD.` +
        (hecho.sinPareja > 0 ? ` ${hecho.sinPareja} sin MD equivalente se han quedado fuera.` : "") +
        " Al escribir se sustituyen las filas del " + destino + " en su sitio.",
    });
  };

  /* Vuelve al paso 1, con los libres que tenía, para montar la semana otra vez. */
  const empiezaDeCero = async () => {
    /* Sin `if (!proximo) return`: editando uno de la hoja sin calendario, «Cerrar» no hacía nada. */
    if (
      micro?.sesiones.some((sesion) => sesion.tareas.some((tarea) => !tareaEnBlanco(tarea) && !/-COMP$/i.test(tarea.tarea))) &&
      !(await confirmar({ titulo: "¿Empezar de cero?", texto: "Se tira el borrador con sus tareas.", aceptar: "Empezar de cero", peligro: true }))
    ) {
      return;
    }

    try {
      window.localStorage.removeItem(BORRADOR);
    } catch {
      /* da igual: lo que manda es el estado */
    }

    setLibresPlan(
      micro && editando === null
        ? micro.sesiones.filter((sesion) => sesion.libre).map((sesion) => sesion.fecha)
        : null,
    );
    reiniciaMicro(null);
    setEditando(null);
    setReemplazar(false);
    setEscrito(null);
  };

  /*
  | `?micro=N` abre ese microciclo para editarlo (13/10/2026): es a donde
  | lleva «Editar la sesión completa» del pop-up del día de la portada.
  */
  const microDeLaUrl = useRef(false);

  useEffect(() => {
    if (!registro || microDeLaUrl.current) return;

    /* En un `setTimeout`, como el reloj de la portada: abrir pone estado y el linter no lo quiere en el cuerpo del efecto. */
    const espera = setTimeout(() => {
      microDeLaUrl.current = true;

      const numero = Number(new URLSearchParams(window.location.search).get("micro"));

      if (numero > 0) void abreParaEditar(numero);
    }, 0);

    return () => clearTimeout(espera);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo una vez, cuando ya está el registro
  }, [registro]);

  /* --------------------------- ESCRIBIR --------------------------- */

  const guarda = async () => {
    if (!micro) return;

    setGuardando(true);

    const aviso = toast.loading("Escribiendo en la hoja…");

    try {
      const respuesta = await fetch("/api/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          temporada: micro.temporada,
          micro: micro.micro,
          rival: micro.rival,
          reemplazar,
          filas,
        }),
      });

      /*
      | Sin respuesta legible NO es «no se ha escrito» (19/10/2026).
      |
      | El Apps Script tarda de 30 a 70 s en frío y, si Vercel corta antes,
      | llega una página de error en vez de JSON: el aviso decía «Unexpected
      | token…» y lo natural era volver a pulsar, que con un micro nuevo
      | escribía sus filas otra vez, duplicadas. Se dice lo que de verdad se
      | sabe: que hay que mirar la hoja antes de repetir.
      */
      const datos = (await respuesta.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        escritas?: number;
        borradas?: number;
        filas?: unknown[];
      } | null;

      if (!datos) {
        throw new Error(
          `La hoja no ha contestado a tiempo (HTTP ${respuesta.status}) y puede que sí haya escrito. Antes de volver a pulsar, mira en la hoja si ya están las filas del microciclo ${micro.micro}: repetir las duplicaría.`,
        );
      }

      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${respuesta.status}`);

      setEscrito({
        escritas: datos.escritas ?? filas.length,
        borradas: datos.borradas ?? 0,
        /* Lo releído por la propia hoja: es la comprobación que vale. */
        filas: Array.isArray(datos.filas) ? datos.filas.length : 0,
      });

      try {
        window.localStorage.removeItem(BORRADOR);
      } catch {
        /* nada */
      }

      /* Ya está en la hoja: lo siguiente que se escriba lo sustituye, no lo
         duplica. El CSV tarda minutos en enterarse, así que no se espera. */
      setEditando(micro.micro);
      setReemplazar(true);
      setFirmaHoja({ micro: micro.micro, firma: JSON.stringify(filas) });

      toast.success(`${plural(datos.escritas ?? filas.length, "fila escrita", "filas escritas")}`, {
        id: aviso,
        description: "La hoja tarda unos minutos en refrescar el CSV que leen las pantallas.",
      });
    } catch (error) {
      const dice = error instanceof Error ? error.message : "Inténtalo otra vez";

      toast.error("No se ha podido escribir", {
        id: aviso,
        /* El fallo más probable es que el .gs no esté pegado todavía. */
        description: /acci[oó]n|action|no s[eé] qu[eé]|desconocid|reconocid/i.test(dice)
          ? "La hoja no conoce la acción: falta pegar scripts/abp-hoja.gs en el Apps Script del libro de ABP y publicar versión nueva."
          : dice,
      });
    } finally {
      setGuardando(false);
    }
  };

  const listo = Boolean(micro) && problemas.length === 0 && (!yaEnLaHoja || reemplazar);

  /*
  | 17/12/2026 (estilo visual común, marketing): el titular con el dato, no
  | «Editar microciclo»: «Micro 27 · CE Europa · 4 días de entreno · ≈ 943 UA».
  | Sólo presentación: las mismas cifras del paso 1 y del resumen de la semana.
  */
  const enPaso1 = !micro && Boolean(proximo) && !cargando && !sinHoja;
  const tituloPagina = micro
    ? titularSemana || "Editar microciclo"
    : enPaso1 && proximo
      ? [
          `Micro ${ultimoMicro + 1}`,
          proximo.rival,
          plural(diasPlan.length - libresMarcados.size - 1, "día de entreno", "días de entreno"),
          cargaSemana ? `≈ ${cargaSemana.ua.toLocaleString("es-ES")} UA` : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : "Editar microciclo";

  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />

      <main className="min-w-0 flex-1">
        <Topbar />

        <div id="editor-microciclo" className="mx-auto min-w-0 max-w-[1500px] px-4 py-6 md:px-8 md:py-8">
          <AbpHeader
            area="RMCF Castilla · Metodología"
            title={tituloPagina}
            lead={
              <span className="inline-flex items-center gap-1">
                Editar microciclo
                <InfoTip etiqueta="Qué es esta pantalla">Prepara la semana que viene o retoca una que ya está en la hoja. Tres pasos: la semana (días libres y de qué micro parte), el contenido de cada día y revisar y escribir en la hoja.</InfoTip>
              </span>
            }
            aside={
              micro ? (
                <div className="text-right text-[11px] leading-relaxed text-white/45">
                  {/* El resumen fijo de la semana: se rehace solo al marcar un día como libre. 17/12/2026: el titular de la semana ya es el de la página. */}
                  <p className="text-white/75">{textoDeCuentas(semana)}</p>

                  {semana.sinMinutos > 0 && (
                    <p className="text-[#C8A96B]">{plural(semana.sinMinutos, "tarea sin minutos", "tareas sin minutos")}: {semana.sinMinutos === 1 ? "no suma" : "no suman"} a la carga</p>
                  )}

                  {deAbp > 0 && <p className="text-[#C8A96B]">{deAbp}′ de balón parado</p>}
                </div>
              ) : undefined
            }
          />

          <div className="mt-6 space-y-5">
            {/* El esqueleto con la forma del paso 1: la cabecera y la tira de días (30/10/2026). */}
            {cargando && !micro && !tardando && (
              <div aria-busy="true" aria-label="Leyendo la hoja y el calendario" className="animate-pulse rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <div className="h-4 w-64 max-w-full rounded bg-white/10" />
                <div className="mt-2 h-3 w-80 max-w-full rounded bg-white/[0.06]" />
                <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                  {Array.from({ length: 7 }, (_, i) => (
                    <div key={i} className="h-[74px] rounded-xl bg-white/[0.05]" />
                  ))}
                </div>
                <div className="mt-5 h-9 w-56 rounded-xl bg-white/[0.07]" />
              </div>
            )}

            {cargando && tardando && (
              <Notice tone="warn" title="La hoja de tareas está tardando más de lo normal">
                <p>Sigue intentándolo por detrás; si no llega, vuelve a pedirla.</p>
                <div className="mt-2">
                  <Button icon={RefreshCw} onClick={reintenta}>
                    Reintentar
                  </Button>
                </div>
              </Notice>
            )}

            {!cargando && sinHoja && !micro && (
              <Notice tone="warn" title="No se ha podido leer la hoja de tareas">
                <p>Sin ella no se sabe qué microciclo toca, así que no se propone ninguno para no pisar la numeración.</p>
                <div className="mt-2">
                  <Button icon={RefreshCw} onClick={reintenta}>
                    Reintentar
                  </Button>
                </div>
              </Notice>
            )}

            {sinCalendario && !proximo && (
              <Notice tone="warn" title="No sé cuándo es el próximo partido">
                El calendario del Castilla lo baja de BeSoccer el ordenador del club. Sin él no se
                puede armar la semana; se puede crear a mano en la hoja como siempre.
              </Notice>
            )}

            {/* Calendario sin partidos por jugar y hoja vacía: una sola frase con lo siguiente que hacer, nunca la pantalla en blanco. */}
            {!micro && !cargando && !sinHoja && !proximo && !sinCalendario && microsDeLaHoja.length === 0 && (
              <Notice title="No queda ningún partido por preparar en el calendario">
                Cuando el ordenador del club baje la próxima jornada de BeSoccer, aquí saldrá la semana para crear su microciclo.
              </Notice>
            )}

            {/* Los tres pasos como avance (11/11/2026): antes parecían tres pestañas iguales. */}
            {!micro && proximo && !cargando && !sinHoja && <Pasos actual={1} />}
            {micro && editando === null && <Pasos actual={2} />}

            {!micro && proximo && !cargando && !sinHoja && (
              <Panel
                className="!overflow-visible"
                title="1 · La semana: marca los días libres"
                subtitle={`Microciclo ${ultimoMicro + 1} · contra ${proximo.rival} · J${proximo.jornada}, ${diaLargoDelCalendario(proximo.cuando)}`}
                icon={CalendarClock}
              >
                {/* El resumen de la semana arriba, junto al rival y la fecha (30/10/2026). 17/12/2026 (estilo visual común): en Pastilla. */}
                <p className="mb-3 flex flex-wrap gap-1.5">
                  <Pastilla color={ORO_CP} fuerte>{plural(diasPlan.length - libresMarcados.size - 1, "día de entreno", "días de entreno")}</Pastilla>
                  {libresMarcados.size > 0 && (
                    /* 16/11/2026 (jueces): «MD+1» ya lo dicen la casilla del día y la propuesta; aquí sólo la cuenta. */
                    <Pastilla color={ESTADO.neutro}>{plural(libresMarcados.size, "libre", "libres")}</Pastilla>
                  )}
                  <Pastilla color={ORO_CP}>Partido</Pastilla>
                </p>
                {/*
                | 14/12/2026 (jueces de marketing): el paso 1 mezclaba enlaces,
                | aviso, gráfico, días y copia sin jerarquía. Ahora va en tres
                | bloques con su rótulo: el rival, los días y de qué semana parte;
                | el único botón principal sigue al pie («Crear el microciclo»).
                */}
                {/*
                | 14/12/2026 (2.ª vuelta, marketing): los tres bloques, cada uno en su
                | caja numerada (A · el rival, B · los días, C · de qué semana parte),
                | para que el paso 1 tenga jerarquía; el único botón principal sigue
                | al pie y los atajos pasan a enlaces de texto.
                */}
                {/*
                | 17/12/2026 (estilo visual común, fútbol y marketing): el bloque A
                | en una línea: lo que corrige la semana (Pastilla + una línea en
                | tinta) y los 5 accesos del rival + 4 enlaces en un «Ir a ▾» con
                | el rival ya elegido. No se pierde ningún enlace.
                */}
                <Bloque
                  id="paso1-rival"
                  /* 27/12/2026 (marketing): el título dice lo que el bloque enseña: qué corregir; sin carencia, el rival con sus goles y su ABP a la vista. */
                  titulo={carenciaAnterior ? `A · Qué corregir: ${nombreCarencia(carenciaAnterior.fases)}` : `A · El rival: ${proximo.rival}`}
                  info="Lo que corrige la semana sale del Registro de tareas: las fases que le faltaron al último micro, con la media de los micros anteriores (la misma cuenta que /microcycles). En «Ir a» están su plan de partido, su balón parado, sus goles, su ficha, el informe del micro anterior, Duelos y el calendario, con el rival ya elegido."
                  accion={
                    <Desplegable
                      etiqueta={`Ir a: ${proximo.rival} en el resto de la plataforma`}
                      boton={
                        <>
                          Ir a <ChevronDown size={14} aria-hidden />
                        </>
                      }
                      ancho={300}
                    >
                      {(cierra) => (
                        <div className="grid gap-1.5 p-1" onClickCapture={(e) => (e.target as HTMLElement).closest("a") && cierra()}>
                          <span className="px-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">{proximo.rival}</span>
                          {/* 16/11/2026 (jueces, segunda vuelta): el rival del micro, con su plan, su ABP, sus goles y su plantilla. */}
                          <EnlacesDelRival rival={proximo.rival} fecha={proximo.cuando.slice(0, 10)} className="flex-col [&>*]:w-full" conNombre golesComoChip />
                          <span className="mt-1 px-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">La semana</span>
                          {/* 17/11/2026 (jueces): lo que corrige la semana —el post del micro anterior— y el calendario, ya elegidos. */}
                          <nav aria-label="Antes de crear" className="grid gap-0.5 text-[13px]">
                            {ultimoMicro > 0 ? (
                              <Link href={`/microcycles?micro=${ultimoMicro}`} className="rounded-lg px-2 py-1.5 font-semibold text-white/85 hover:bg-white/[0.06]">
                                Informe del micro {ultimoMicro}
                                {anterior?.rival ? ` · ${rivalLegible(anterior.rival)}` : ""} →
                              </Link>
                            ) : null}
                            {/* 28/11/2026 (jueces, estilo): nuestro último partido contra él (su análisis) y Duelos, con el rival ya elegido. */}
                            {microContraRival && microContraRival.micro !== ultimoMicro ? (
                              <Link href={`/microcycles?micro=${microContraRival.micro}`} className="rounded-lg px-2 py-1.5 font-semibold text-white/85 hover:bg-white/[0.06]">
                                Su análisis · micro {microContraRival.micro} →
                              </Link>
                            ) : null}
                            <Link href={`/duelos?equipo=${encodeURIComponent(proximo.rival)}`} className="rounded-lg px-2 py-1.5 font-semibold text-white/85 hover:bg-white/[0.06]">
                              Duelos · {proximo.rival} →
                            </Link>
                            <Link href="/calendar_general" className="rounded-lg px-2 py-1.5 font-semibold text-white/85 hover:bg-white/[0.06]">
                              Calendario operativo →
                            </Link>
                          </nav>
                        </div>
                      )}
                    </Desplegable>
                  }
                >
                  {/* 27/12/2026 (fútbol): en el móvil, el texto debajo de la pastilla (antes, una columna estrecha de seis líneas). */}
                  {carenciaAnterior ? (
                    <div className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
                      <Pastilla color={ESTADO.medio}>Corrige la semana</Pastilla>
                      <p className="min-w-0 flex-1 text-[13px] text-white/80">{carenciaAnterior.texto}</p>
                    </div>
                  ) : null}
                  {/* 27/12/2026 (marketing): sus goles y su balón parado, fuera del «Ir a», con el rival ya elegido. */}
                  <div className={`flex min-w-0 flex-wrap items-center gap-2 ${carenciaAnterior ? "mt-3" : ""}`}>
                    <span className="text-[12px] text-white/55">{proximo.rival}:</span>
                    {enlacesDelRival(jornadasRivales, proximo.rival, proximo.cuando.slice(0, 10))
                      .filter((e) => e.texto === "Sus goles en vídeo" || e.texto === "Su balón parado")
                      .map((e) => (
                        <Link key={e.texto} href={e.href} title={e.title} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[12px] font-semibold text-white/85 hover:border-[#C8A96B]/60">
                          <e.Icono size={14} aria-hidden />
                          {e.texto === "Sus goles en vídeo" ? "Sus goles" : "Su ABP"}
                        </Link>
                      ))}
                  </div>
                </Bloque>
                {/*
                | 17/12/2026 (estilo visual común): el bloque B con el kit. La frase
                | es la propuesta de días; la carga de la semana, en Heroe; la base
                | de las medias y la nota de las tarjetas, al ⓘ.
                */}
                <Bloque
                  id="paso1-dias"
                  className="mt-4"
                  titulo="B · Qué días se entrena y cuánta carga"
                  frase={propuestaDias ?? "Libre el MD+1 (el día después del partido); el resto, entreno."}
                  info={
                    <>
                      La propuesta de días sale de las semanas de liga de la temporada: se entrena un MD si se entrena en la mitad o más de ellas (cada tarjeta lo dice al pasar el ratón). La barra de cada día es la carga media de su MD (UA = minutos × intensidad), con los días ya entrenados de toda la temporada que tienen carga apuntada (también fuera de liga); la misma cuenta que el calendario de contenidos.
                      {cargaSemana && cargaSemana.dias < cargaSemana.de ? ` ${cargaSemana.de - cargaSemana.dias} de los días de entreno no tienen base y no suman.` : ""}
                    </>
                  }
                >
                <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
                  <div className="min-w-0">
                    <BarrasSemana dias={diasPlan} cargaMd={cargaMd} libres={libresMarcados} fechaPost={fechaPost} onCambia={cambiaLibrePlan} />
                  </div>
                  {cargaSemana ? (
                    <div className="mb-3 min-w-0">
                      <Heroe
                        etiqueta="Carga física de la semana"
                        valor={`≈ ${cargaSemana.ua.toLocaleString("es-ES")}`}
                        unidad="UA"
                        pie={`${plural(cargaSemana.de, "día de entreno", "días de entreno")}${diasBaseCarga ? ` · base ${diasBaseCarga} días` : ""}`}
                        info={`Suma de la carga media de la temporada de cada MD que se entrena${diasBaseCarga ? `, sobre ${diasBaseCarga} días entrenados con carga apuntada` : ""}${cargaSemana.dias < cargaSemana.de ? `; ${cargaSemana.de - cargaSemana.dias} sin base` : ""}.`}
                      />
                    </div>
                  ) : null}
                </div>

                <TiraDias
                  dias={diasPlan}
                  cargaMd={cargaMd}
                  uso={usoMd && usoMd.base >= BASE_USO_MD ? usoMd : null}
                  fechaPost={fechaPost}
                  libres={libresMarcados}
                  onCambia={cambiaLibrePlan}
                  plegableEnMovil={Boolean(cargaMd && cargaMd.size > 0)}
                />
                </Bloque>

                {/* 17/12/2026 (estilo visual común): el bloque C con el kit; cómo entran las tareas, al ⓘ. */}
                <Bloque
                  id="paso1-origen"
                  className="mt-4"
                  titulo="C · De qué semana parte (copiar un micro)"
                  info="Sus tareas entran atadas por MD —el MD-2 de aquella semana al MD-2 de ésta— y luego se cambia lo que toque. La barra de fases cuenta una tarea con dos fases como media en cada una (la misma regla que /microcycles)."
                >
                <div className="max-w-3xl">
                  <Select
                    label="Partir de lo que ya está en la hoja"
                    value={partirDe}
                    options={[
                      {
                        value: "ultimo",
                        label: ultimoConTareas
                          ? `${etiquetaMicroHoja(microsDeLaHoja.find((uno) => uno.micro === ultimoConTareas) ?? { micro: ultimoConTareas, rival: "", tareas: 1 }, registro?.tareas ?? [], true)} ${ultimoConTareas === ultimoCerrado ? "(el último)" : "(el último con estos días)"}`
                          : "El último (no hay ninguno con tareas)",
                      },
                      { value: "", label: "Semana en blanco" },
                      /* 16/11/2026 (jueces): los 5 últimos; «Ver todos» despliega el resto (y el elegido se queda siempre). */
                      ...microsDeLaHoja
                        .filter((uno) => uno.tareas > 0 && uno.micro !== ultimoConTareas)
                        .filter((uno, i) => verTodosOrigen || i < 4 || String(uno.micro) === partirDe)
                        .map((uno) => ({
                          value: String(uno.micro),
                          label: etiquetaMicroHoja(uno, registro?.tareas ?? [], true),
                        })),
                      ...(!verTodosOrigen && microsDeLaHoja.filter((uno) => uno.tareas > 0 && uno.micro !== ultimoConTareas).length > 4
                        ? [{ value: "__todos", label: "Ver todos los microciclos…" }]
                        : []),
                    ]}
                    onChange={(valor) => (valor === "__todos" ? setVerTodosOrigen(true) : setPartirDe(valor))}
                  />
                  {/* 01/12/2026 (S23): el desplegable corta la etiqueta larga; en el móvil, entera debajo. */}
                  {partirDe ? (
                    <p className="mt-1 text-[12px] leading-snug text-white/70 sm:hidden">
                      {partirDe === "ultimo"
                        ? ultimoConTareas
                          ? etiquetaMicroHoja(microsDeLaHoja.find((uno) => uno.micro === ultimoConTareas) ?? { micro: ultimoConTareas, rival: "", tareas: 1 }, registro?.tareas ?? [])
                          : ""
                        : etiquetaMicroHoja(microsDeLaHoja.find((uno) => String(uno.micro) === partirDe) ?? { micro: Number(partirDe), rival: "", tareas: 1 }, registro?.tareas ?? [])}
                    </p>
                  ) : null}

                  <ResumenOrigen
                    micro={microOrigen}
                    todas={registro?.tareas ?? []}
                    mdSemana={mdSemana}
                    onElige={(m) => setPartirDe(m === ultimoConTareas ? "ultimo" : String(m))}
                    microsHoja={microsParaCopiar}
                    tipoEnBlanco={tipoEnBlanco}
                    onTipoEnBlanco={setTipoEnBlanco}
                    diasSemana={diasPlan.filter((d) => !d.esPartido && !libresMarcados.has(d.fecha) && d.md)}
                  />

                  {/* 11/11/2026: si el micro de origen no tiene minutos, no hay tiempo que copiar: la casilla no sale. */}
                  {(microOrigen === null || origenConMinutos) && (
                  <label className="mt-3 flex items-start gap-2 text-[13px] text-white/80">
                    <input
                      type="checkbox"
                      checked={conTiempos}
                      onChange={(event) => setConTiempos(event.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#C8A96B]"
                    />
                    <span className="inline-flex min-w-0 items-center gap-1">
                    Copiar también el tiempo y la intensidad de cada tarea
                    {/* 14/12/2026 (2.ª vuelta, marketing): qué hace y con qué se compara. 17/12/2026 (estilo visual común): al ⓘ. */}
                    <InfoTip etiqueta="Qué copia esta casilla" lado="arriba">
                      {conTiempos
                        ? `Marcada: cada tarea trae sus minutos e intensidad${microOrigen ? ` del micro ${microOrigen}` : " de la semana de origen"}, y con ellos la carga de la semana (UA = minutos × intensidad) sale ya hecha.`
                        : `Sin marcar: cada tarea entra con su tipo y contenidos, sin minutos ni intensidad; la carga se pone en el paso 2. Mientras, la carga de arriba es la media de cada MD en la temporada${diasBaseCarga ? ` (${diasBaseCarga} días entrenados con carga apuntada)` : ""}.`}
                    </InfoTip>
                  </span>
                  </label>
                  )}
                </div>
                </Bloque>

                {/*
                | Un solo botón principal (30/10/2026): «Semana tipo» y «Todos los
                | días de entreno» sólo cambian los libres de la tira, así que van
                | como atajos, en texto, y no compiten con «Crear».
                */}
                {/* 28/11/2026 (jueces, estilo): fijo al pie mientras se baja por el paso 1, en el móvil y en el ordenador. */}
                {/* 01/12/2026 (S23): en el móvil, dos renglones (el botón a todo el ancho y los dos atajos lado a lado) y una sombra que hace de velo sobre lo que pasa por debajo. */}
                {/*
                | 11/12/2026 (marketing): en el ordenador flotaba encima del gráfico y
                | de las tarjetas de días. Ahora va al pie del editor, opaca y con su
                | margen; fija al bajar sólo en el móvil, donde el paso 1 es largo.
                */}
                {/* 17/12/2026 (estilo visual común, fútbol): en el móvil la barra fija tapaba el bloque A; ahora va al final del paso también en el móvil, como en el ordenador. */}
                <div className="-mx-4 -mb-4 mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-b-2xl border-t border-white/10 bg-[#11161C] px-4 py-2.5 sm:-mx-5 sm:-mb-5 sm:px-5 sm:py-4">
                  <div className="w-full sm:w-auto max-sm:[&>button]:w-full max-sm:[&>button]:justify-center">
                    <Button tone="primary" icon={Sparkles} onClick={creaMicro}>
                      Crear el microciclo {ultimoMicro + 1}
                    </Button>
                  </div>

                  {/*
                  | 16/11/2026 (jueces, segunda vuelta): un solo botón principal;
                  | los atajos, como enlaces de texto subrayados.
                  */}
                  {/* 14/12/2026 (2.ª vuelta, marketing): los atajos, como enlaces de texto; el único botón es «Crear el microciclo». */}
                  <div className="grid w-full grid-cols-2 gap-2 text-[13px] sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1">
                    <button
                      type="button"
                      onClick={() => setLibresPlan(null)}
                      title="Vuelve a la propuesta de días"
                      className="inline-flex min-h-9 items-center justify-center px-1 py-1 text-center font-semibold leading-tight text-white/70 underline decoration-white/30 underline-offset-4 transition hover:text-white hover:decoration-[#C8A96B]"
                    >
                      Volver a la propuesta
                    </button>
                    <button
                      type="button"
                      onClick={() => setLibresPlan([])}
                      title="Todos los días con sesión"
                      className="inline-flex min-h-9 items-center justify-center px-1 py-1 text-center font-semibold leading-tight text-white/70 underline decoration-white/30 underline-offset-4 transition hover:text-white hover:decoration-[#C8A96B]"
                    >
                      Todos los días de entreno
                    </button>
                  </div>
                </div>
              </Panel>
            )}

            {!micro && !cargando && proximo && microsDeLaHoja.length > 0 && !verOtras && (
              /* Acción secundaria a la vista (11/11/2026): era una línea gris que parecía desactivada. */
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.03] px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-white/85">¿Una semana que ya está en la hoja?</p>
                  <p className="text-[12px] text-white/55">Ábrela para retocarla o cópiala sobre otra.</p>
                </div>
                <Button icon={Pencil} onClick={() => setVerOtras(true)}>
                  Editar o copiar un microciclo
                </Button>
              </div>
            )}

            {!micro && !cargando && (verOtras || !proximo) && microsDeLaHoja.length > 0 && (
              <Panel
                title="O edita uno que ya está en la hoja"
                subtitle="Se carga con todas sus columnas y, al escribir, se sustituye en el mismo sitio. La evaluación y el análisis post no se tocan."
                icon={Pencil}
              >
                <EligeMicro
                  micros={microsDeLaHoja}
                  todas={registro?.tareas ?? []}
                  abriendo={abriendo}
                  onAbrir={(numero) => void abreParaEditar(numero)}
                />
              </Panel>
            )}

            {!micro && !cargando && (verOtras || !proximo) && microsDeLaHoja.some((uno) => uno.tareas > 0) && (
              <Panel
                title="O copia un microciclo en otro"
                subtitle="La semana de uno, atada por MD, sobre otro que ya está en la hoja o sobre el siguiente. Se revisa en pantalla y no se escribe nada hasta «Escribir en la hoja»."
                icon={ClipboardCopy}
              >
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[220px] flex-1">
                    <Select
                      label="Copiar de"
                      value={copiaOrigen}
                      options={[
                        { value: "", label: "Elige uno…" },
                        ...microsDeLaHoja
                          .filter((uno) => uno.tareas > 0)
                          .map((uno) => ({
                            value: String(uno.micro),
                            label: etiquetaMicroHoja(uno, registro?.tareas ?? []),
                          })),
                      ]}
                      onChange={setCopiaOrigen}
                    />
                  </div>

                  <div className="min-w-[220px] flex-1">
                    <Select
                      label="Sobre"
                      value={copiaDestino}
                      options={[
                        { value: "", label: "Elige uno…" },
                        ...(proximo
                          ? [{ value: "nuevo", label: `El siguiente: micro ${ultimoMicro + 1} · ${proximo.rival} (nuevo)` }]
                          : []),
                        ...microsDeLaHoja
                          .filter((uno) => String(uno.micro) !== copiaOrigen)
                          .map((uno) => ({
                            value: String(uno.micro),
                            label: `Micro ${uno.micro} · ${uno.rival || "sin rival"}`,
                          })),
                      ]}
                      onChange={setCopiaDestino}
                    />
                  </div>

                  <Button
                    tone="primary"
                    icon={ClipboardCopy}
                    disabled={!copiaOrigen || !copiaDestino || copiaOrigen === copiaDestino || abriendo}
                    onClick={() => void copiaMicroEnOtro()}
                  >
                    {abriendo ? "Leyendo la hoja…" : "Copiar"}
                  </Button>
                </div>

                <label className="mt-2 flex items-start gap-2 text-[12px] text-white/65">
                  <input
                    type="checkbox"
                    checked={conTiempos}
                    onChange={(event) => setConTiempos(event.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#C8A96B]"
                  />
                  <span className="min-w-0">
                    Copiar también el tiempo y la intensidad de cada tarea
                    <span className="block text-[11px] leading-snug text-white/45">Sin marcar, cada tarea entra con su tipo y contenidos, sin minutos ni intensidad (la carga se pone después); marcada, trae también los de la semana de origen y con ellos su carga.</span>
                  </span>
                </label>

                <p className="mt-2 text-[11px] leading-relaxed text-white/35">
                  Copiar sobre uno que ya está sustituye las tareas de los días que encuentran pareja; lo que no la
                  encuentra se queda como estaba, y la evaluación y el análisis post de sus filas no se tocan.
                </p>
              </Panel>
            )}

            {micro && (
              <>
                {/* ------------------ QUÉ MICROCICLO ------------------ */}

                <Panel
                  title={
                    editando !== null
                      ? `Editando el microciclo ${micro.micro}`
                      : `Creando el microciclo ${micro.micro}`
                  }
                  subtitle={
                    editando !== null
                      ? "Ya está en la hoja: al escribir se sustituyen sus filas en el mismo sitio"
                      : "Nuevo: sale del calendario y de lo ya escrito; se puede cambiar"
                  }
                  icon={editando !== null ? Pencil : CalendarClock}
                  action={
                    <div className="flex flex-wrap gap-2">
                      <Button
                        icon={Undo2}
                        onClick={deshaz}
                        disabled={!historial.puedeDeshacer}
                        title="Deshacer el último cambio (Ctrl+Z)"
                      >
                        Deshacer
                      </Button>

                      <Button
                        icon={Redo2}
                        onClick={rehaz}
                        disabled={!historial.puedeRehacer}
                        title="Rehacer (Ctrl+Y)"
                      >
                        Rehacer
                      </Button>

                      {editando === null && proximo && (
                        <Button
                          icon={RefreshCw}
                          onClick={arma}
                          title="Volver a montar los días con el calendario"
                        >
                          Rehacer los días
                        </Button>
                      )}

                      <Button
                        icon={Eraser}
                        onClick={empiezaDeCero}
                        title="Dejar este microciclo y volver a elegir qué hacer"
                      >
                        {editando !== null ? "Cerrar" : "Empezar de cero"}
                      </Button>
                    </div>
                  }
                >
                  <div className="grid gap-3 md:grid-cols-4">
                    <Field
                      label="Temporada"
                      value={micro.temporada}
                      onChange={(v) => cambiaMicro({ ...micro, temporada: v }, { agrupa: "temporada" })}
                    />

                    <Field
                      label="Microciclo"
                      type="number"
                      value={String(micro.micro)}
                      onChange={(v) => cambiaMicro({ ...micro, micro: Number(v) || 0 }, { agrupa: "micro" })}
                      hint={`El último en la hoja es el ${ultimoMicro}`}
                    />

                    <Field
                      label="Rival"
                      value={micro.rival}
                      onChange={(v) => cambiaMicro({ ...micro, rival: v }, { agrupa: "rival" })}
                      hint="Como se escribe en la hoja, en mayúsculas"
                      suggestions={[
                        ...(registro?.micros ?? []).map((uno) => uno.rival).filter(Boolean),
                        "NO COMPETICIÓN",
                      ]}
                    />

                    <div className="text-[11px] leading-relaxed text-white/45">
                      <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">
                        Partido
                      </span>

                      {partidoDelMicro ? (
                        <>
                          J{partidoDelMicro.jornada} · {partidoDelMicro.rival} ·{" "}
                          {partidoDelMicro.lado === "casa" ? "en casa" : "fuera"}
                          <br />
                          {diaLargoDelCalendario(partidoDelMicro.cuando)}
                          {horaDelCalendarioLocal(partidoDelMicro.cuando) ? ` a las ${horaDelCalendarioLocal(partidoDelMicro.cuando)}` : ""}
                        </>
                      ) : (
                        "No lo encuentro en el calendario"
                      )}
                    </div>
                  </div>

                  {/* --- Los días: entreno o libre, también después de crearlo --- */}

                  <div className="mt-4">
                    <p className="mb-2 text-[10px] uppercase tracking-[0.16em] text-white/40">Días de la semana</p>

                    <TiraDias
                      dias={micro.sesiones.map((sesion) => ({
                        fecha: sesion.fecha,
                        md: sesion.md,
                        esPartido: /^MD$/i.test(sesion.md.trim()),
                      }))}
                      fechaPost={fechaPost}
                      libres={new Set(micro.sesiones.filter((sesion) => sesion.libre).map((sesion) => sesion.fecha))}
                      onCambia={cambiaLibre}
                    />

                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <div className="w-44">
                        <Field label="Añadir un día" type="date" value={diaNuevo} onChange={setDiaNuevo} />
                      </div>

                      <Button icon={CalendarPlus} onClick={anadeDia} disabled={!diaNuevo}>
                        Añadir
                      </Button>

                      <span className="mb-2 text-[11px] text-white/35">
                        Una doble sesión, un amistoso o un día que el calendario no trae.
                      </span>
                    </div>
                  </div>

                  {/* --- Copiar otra semana: la mitad del trabajo --- */}

                  <div className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl border border-white/[0.07] px-3 py-3">
                    <ClipboardCopy size={15} className="mb-2.5 shrink-0 text-white/35" aria-hidden />

                    <div className="min-w-[240px] flex-1">
                      <Select
                        label="Copiar la estructura de otro microciclo"
                        value=""
                        options={[
                          { value: "", label: "Elige uno…" },
                          ...[...(registro?.micros ?? [])]
                            .filter((uno) => uno.tareas > 0 && uno.micro !== micro.micro)
                            .sort((a, b) => b.micro - a.micro)
                            .map((uno) => ({
                              value: String(uno.micro),
                              label: etiquetaMicroHoja(uno, registro?.tareas ?? []),
                            })),
                        ]}
                        onChange={(valor) => {
                          if (valor) copiaDe(Number(valor));
                        }}
                      />
                    </div>

                    <div className="mb-1 min-w-[240px] flex-[2]">
                      <p className="text-[11px] leading-relaxed text-white/35">
                        Trae sus tareas atadas por MD —el MD-2 de aquella semana al MD-2 de ésta— con
                        su tipo y sus contenidos. Lo que no encuentre pareja se queda como está, y los
                        días libres siguen libres.
                      </p>

                      <label className="mt-2 flex items-start gap-2 text-[12px] text-white/65">
                        <input
                          type="checkbox"
                          checked={conTiempos}
                          onChange={(event) => setConTiempos(event.target.checked)}
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#C8A96B]"
                        />
                        <span className="min-w-0">
                    Copiar también el tiempo y la intensidad de cada tarea
                    <span className="block text-[11px] leading-snug text-white/45">Sin marcar, cada tarea entra con su tipo y contenidos, sin minutos ni intensidad (la carga se pone después); marcada, trae también los de la semana de origen y con ellos su carga.</span>
                  </span>
                      </label>
                    </div>
                  </div>

                  {yaEnLaHoja && editando === null && (
                    <div className="mt-3">
                      <Notice
                        tone="warn"
                        title={`El microciclo ${micro.micro} ya existe en la hoja`}
                      >
                        <label className="flex items-center gap-2 text-[12px] text-white/60">
                          <input
                            type="checkbox"
                            checked={reemplazar}
                            onChange={(event) => setReemplazar(event.target.checked)}
                            className="h-3.5 w-3.5 accent-[#C8A96B]"
                          />
                          Borrar sus filas y escribirlas otra vez
                        </label>

                        <button
                          type="button"
                          onClick={() => void abreParaEditar(micro.micro)}
                          className="mt-2 text-[12px] text-[#C8A96B] hover:underline"
                        >
                          O ábrelo de la hoja para editarlo
                        </button>
                      </Notice>
                    </div>
                  )}
                </Panel>

                {/* ------------------ EL TABLERO DE LA SEMANA ------------------ */}

                <Panel
                  title="La semana"
                  subtitle={[
                    textoDeCuentas(semana),
                    semana.sinMinutos ? plural(semana.sinMinutos, "tarea sin minutos", "tareas sin minutos") : "",
                    deAbp ? `${deAbp}′ de balón parado` : "",
                    Object.keys(referencia).length ? "la marca sobre cada barra es la media de su MD esta temporada" : "",
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Arrastra, copia y ordena; los detalles se rellenan abajo"}
                  icon={Kanban}
                  action={
                    <div className="flex flex-wrap gap-2">
                      <Button icon={MessageSquareText} onClick={() => void copiaTexto()} title="La semana en texto, para el grupo del cuerpo técnico">
                        Copiar texto
                      </Button>

                      <Button icon={Send} onClick={() => manda("whatsapp")} title="Abre WhatsApp con la semana escrita y descarga la lámina para adjuntarla">
                        WhatsApp
                      </Button>

                      <Button icon={Mail} onClick={() => manda("correo")} title="Abre el correo con la semana escrita y descarga la lámina para adjuntarla">
                        Correo
                      </Button>

                      <Button icon={ImageDown} disabled={descargaEnMarcha(tituloLamina("png"))} onClick={() => exporta("png")} title="La semana en una lámina">
                        {descargaEnMarcha(tituloLamina("png")) ? "En marcha…" : "Lámina PNG"}
                      </Button>

                      <Button icon={FileDown} disabled={descargaEnMarcha(tituloLamina("pdf"))} onClick={() => exporta("pdf")} title="La lámina en un A4 apaisado">
                        {descargaEnMarcha(tituloLamina("pdf")) ? "En marcha…" : "PDF"}
                      </Button>
                    </div>
                  }
                >
                  <div className="mb-3 max-w-2xl">
                    <Field
                      label="Objetivo de la semana"
                      value={micro.objetivo ?? ""}
                      onChange={(valor) => cambiaMicro((actual) => (actual ? { ...actual, objetivo: valor } : actual), { agrupa: "objetivo" })}
                      placeholder={`Qué buscamos contra ${partidoDelMicro?.rival || micro.rival || "el rival"}, en una línea`}
                      hint="Sale bajo el rival en la lámina y abre el texto del grupo. No se escribe en la hoja."
                    />
                  </div>

                  {/*
                  | 26/12/2026 (el analista: «mucho más fácil de rellenar»). Arriba,
                  | lo que llena la semana de un toque (semana anterior, sesión tipo de
                  | cada día vacío, pegar la hoja) y si queda algo por escribir en la
                  | hoja; debajo, la rejilla de la hoja semanal o el tablero.
                  */}
                  {(() => {
                    const igualQueLaHoja = firmaHoja?.micro === micro.micro && firmaHoja.firma === firmaActual;

                    return (
                      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2">
                        <Segmentos
                          etiqueta="Cómo ver la semana"
                          valor={vistaSemana}
                          onCambia={setVistaSemana}
                          opciones={[
                            { k: "rejilla", t: "Rejilla" },
                            { k: "tablero", t: "Tablero" },
                          ]}
                        />

                        {microAnterior ? (
                          <Button icon={Copy} onClick={() => void copiaSemanaAnterior()} title={`Trae las tareas del micro ${microAnterior.micro}${microAnterior.rival ? ` (${microAnterior.rival})` : ""} atadas por MD${conTiempos ? ", con tiempo e intensidad" : ", sin tiempo ni intensidad"}`}>
                            {`Semana anterior · M${microAnterior.micro}`}
                          </Button>
                        ) : null}

                        {vaciosConTipo > 0 ? (
                          <Button icon={Sparkles} onClick={() => rellenaVacios("tipo")} title="Cada día de entreno vacío, con lo más repetido en su MD esta temporada">
                            {`Sesión tipo en ${plural(vaciosConTipo, "día vacío", "días vacíos")}`}
                          </Button>
                        ) : null}

                        {vaciosConUltimo > 0 ? (
                          <Button icon={ClipboardCopy} onClick={() => rellenaVacios("ultimo")} title="Cada día de entreno vacío, como el último día con su MD">
                            {`Como el último de su MD (${vaciosConUltimo})`}
                          </Button>
                        ) : null}

                        {/* 29/11/2026 (el analista): pegar la hoja semanal del cuerpo técnico y que se rellenen fase y contenidos. */}
                        <PegarSemana
                          micro={micro}
                          onAplica={(nuevo, cuantos) => {
                            cambiaMicro(nuevo);
                            toast.success(`Hoja de la semana aplicada a ${cuantos} ${cuantos === 1 ? "tarea" : "tareas"}`, { description: "Revisa y pulsa «Escribir» para llevarlo a la hoja. Ctrl+Z lo deshace." });
                          }}
                        />

                        <span className="ml-auto flex min-w-0 flex-wrap items-center gap-2">
                          {igualQueLaHoja ? (
                            <Pastilla color={ESTADO.bien} titulo="Lo de la pantalla es lo que hay escrito en la hoja">
                              Igual que en la hoja
                            </Pastilla>
                          ) : (
                            <>
                              <Pastilla color={ESTADO.medio} titulo="Guardado como borrador en este aparato: no se pierde al cerrar. Pasa a la hoja con «Escribir en la hoja».">
                                Borrador · sin escribir en la hoja
                              </Pastilla>
                              <a href="#escribir-en-la-hoja" className="text-[12px] font-semibold text-[var(--rmcf-gold-ink)] underline-offset-2 hover:underline">
                                Escribir ↓
                              </a>
                            </>
                          )}
                        </span>
                      </div>
                    );
                  })()}

                  {vistaSemana === "rejilla" ? (
                    <RejillaSemana
                      micro={micro}
                      sugerencias={sugerencias}
                      catalogo={catalogo}
                      historico={registro?.tareas ?? []}
                      onCambia={(actualiza, agrupa) => cambiaMicro((actual) => (actual ? actualiza(actual) : actual), { agrupa })}
                      onLibre={cambiaLibre}
                      onCopiaDia={alCopiarDia}
                      tipoDelDia={(indice) => {
                        const sesion = micro.sesiones[indice];
                        const tipo = sesion && !/^MD$/i.test(sesion.md.trim()) ? sesionTipo(microsParaCopiar, sesion.md) : null;

                        return tipo ? `Sesión tipo del ${tipo.md}: ${plural(tipo.tareas.length, "tarea", "tareas")} (lo más repetido en ${plural(tipo.sesiones, "sesión", "sesiones")})` : null;
                      }}
                      onRellenaDia={(indice) => rellenaDia(indice, "tipo")}
                    />
                  ) : (
                    <TableroSemana
                      micro={micro}
                      referencia={referencia}
                      onMueve={alMover}
                      onCopiaDia={alCopiarDia}
                      onLibre={cambiaLibre}
                      onAnade={(indice) => {
                        const sesion = micro.sesiones[indice];

                        cambiaSesion(indice, { tareas: [...sesion.tareas, tareaVacia(sesion.dia, sesion.tareas.length + 1)] });
                        alAbrir(indice, sesion.tareas.length);
                      }}
                      onAbre={alAbrir}
                    />
                  )}

                  <p className="mt-3 hidden text-[11px] leading-relaxed text-white/40 md:block">
                    <span className="font-semibold uppercase tracking-[0.16em] text-white/45">Atajos</span> · Ctrl+Z deshacer · Ctrl+Y rehacer ·
                    en la rejilla: Tab al día siguiente, Intro a la fila de abajo (Mayús+Intro, arriba) ·
                    con el foco en un día: Alt+N tarea nueva, Alt+C copiar un día de otro microciclo · en el buscador de
                    ejercicios: flechas e Intro
                  </p>
                </Panel>

                {/* --------------------- LAS SESIONES --------------------- */}

                {micro.sesiones.map((sesion, indice) => {
                  const suyos = cuentas.porFecha[sesion.fecha] ?? 0;

                  const corta =
                    sesion.tareas.length > 0 && suyos > 0 && suyos < MINUTOS_HABITUALES.minimo;

                  const larga = suyos > MINUTOS_HABITUALES.maximo && !/^MD$/i.test(sesion.md.trim()); /* El partido son 90′: no es una sesión «larga». */

                  /* Las que se escriben: los cuatro huecos vacíos de cada día no son tareas. */
                  const escritas = tareasQueSeEscriben(sesion).filter((tarea) => !esCompeticion(tarea)).length;

                  /* El día del partido no es una sesión: «MD · Partido · 90′». */
                  const esPartidoDelDia = escritas === 0 && sesion.tareas.some(esCompeticion);

                  /* La valoración es de después de la sesión: sólo en los días que ya han llegado. */
                  const yaPaso = Boolean(hoy) && sesion.fecha <= hoy;

                  /* Rellenar rápido (02/11/2026): avisos suaves, sesión tipo y último día con el mismo MD. */
                  const delDia = avisosDelDia(sesion, referencia[sesion.md.trim().toUpperCase()], yaPaso);
                  const sinMinutosConHabitual = sesion.libre
                    ? 0
                    : sesion.tareas.filter((tarea) => !esCompeticion(tarea) && !tareaEnBlanco(tarea) && !(tarea.tiempo > 0) && minutosHabituales(tarea, catalogo)).length;
                  const vacio = !sesion.libre && !esPartidoDelDia && escritas === 0;
                  const tipoDelMd = vacio ? sesionTipo(microsParaCopiar, sesion.md) : null;
                  const ultimoDelMd = vacio ? ultimosDelMd(microsParaCopiar, sesion.md, 1)[0] : undefined;

                  return (
                    <div key={`${sesion.fecha}-${indice}`} data-sesion={indice}>
                    <Panel
                      title={mayuscula(etiquetaDia(sesion.fecha))}
                      subtitle={
                        sesion.libre
                          ? `${mdVisto(sesion.fecha, sesion.md, fechaPost)} · día libre`
                          : sesion.tareas.length === 0
                          ? `${mdVisto(sesion.fecha, sesion.md, fechaPost)} · sin sesión`
                          : esPartidoDelDia
                          ? `${sesion.md} · Partido${suyos ? ` · ${suyos}′` : ""}`
                          : [
                              mdVisto(sesion.fecha, sesion.md, fechaPost),
                              escritas ? plural(escritas, "tarea", "tareas") : "sin tareas rellenas",
                              suyos ? `${suyos}′${corta ? " (corta para lo habitual)" : larga ? " (larga)" : ""}` : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")
                      }
                      action={
                        <div className="flex flex-wrap justify-end gap-2">
                          {!esPartidoDelDia && microsParaCopiar.length > 0 && (
                            <Button
                              icon={ClipboardCopy}
                              onClick={() => setCopiarEn(indice)}
                              title="Copiar un día o una tarea de cualquier microciclo (Alt+C)"
                            >
                              Copiar día
                            </Button>
                          )}

                          <Button
                            icon={Plus}
                            onClick={() =>
                              cambiaSesion(indice, {
                                tareas: [
                                  ...sesion.tareas,
                                  tareaVacia(sesion.dia, sesion.tareas.length + 1),
                                ],
                              })
                            }
                          >
                            Tarea
                          </Button>

                          {!sesion.libre && !/^MD$/i.test(sesion.md.trim()) && (
                            <Button
                              icon={Moon}
                              onClick={() => cambiaLibre(sesion.fecha, true)}
                              title="Día libre: no se escribe ninguna fila"
                            >
                              Libre
                            </Button>
                          )}
                        </div>
                      }
                    >
                      {/* Un día libre no necesita sus casillas: sólo se dice que es libre. */}
                      {!sesion.libre && (
                      <div className="mb-3 grid gap-2 md:grid-cols-4">
                        {sesion.rival !== undefined && (
                          <Field
                            label="Rival de este día"
                            value={sesion.rival}
                            onChange={(v) => cambiaSesion(indice, { rival: v }, `rival-${indice}`)}
                            hint="Este microciclo abarca otro partido"
                          />
                        )}

                        <Field
                          label="MD"
                          value={sesion.md}
                          onChange={(v) => cambiaSesion(indice, { md: v.toUpperCase() }, `md-${indice}`)}
                        />

                        <Field
                          label="Día"
                          value={sesion.dia}
                          onChange={(v) =>
                            cambiaSesion(indice, { dia: v.toUpperCase().slice(0, 1) })
                          }
                          hint="L, M, X, J, V, S o D"
                        />

                        <Field
                          label="Fecha"
                          type="date"
                          value={sesion.fecha}
                          onChange={(v) => cambiaSesion(indice, { fecha: v, dia: /^\d{4}-\d{2}-\d{2}$/.test(v) ? diaKeyDe(v) : sesion.dia }, `fecha-${indice}`)}
                        />
                      </div>
                      )}

                      {/* Un día por rellenar: los atajos, a un clic (02/11/2026). */}
                      {vacio && (tipoDelMd || ultimoDelMd || microsParaCopiar.length > 0) ? (
                        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#C8A96B]/25 bg-[#C8A96B]/[0.05] px-3 py-2.5">
                          <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Rellenar rápido</span>

                          {tipoDelMd && (
                            <Button icon={Sparkles} onClick={() => rellenaDia(indice, "tipo")} title={`Lo más repetido en ${plural(tipoDelMd.sesiones, "sesión", "sesiones")} del ${tipoDelMd.md}`}>
                              Sesión tipo del {tipoDelMd.md} ({plural(tipoDelMd.tareas.length, "tarea", "tareas")})
                            </Button>
                          )}

                          {ultimoDelMd && (
                            <Button icon={Copy} onClick={() => rellenaDia(indice, "ultimo")} title={ultimoDelMd.dia.resumen}>
                              Como el último {ultimoDelMd.dia.md}: micro {ultimoDelMd.micro.micro}, {etiquetaDia(ultimoDelMd.dia.fecha)}
                            </Button>
                          )}

                          <Button icon={ClipboardCopy} onClick={() => setCopiarEn(indice)}>
                            Elegir otro día…
                          </Button>
                        </div>
                      ) : null}

                      {/* Lo que conviene mirar en el día, sin bloquear nada. */}
                      {delDia.length > 0 || sinMinutosConHabitual > 0 ? (
                        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                          {delDia.map((aviso) => (
                            <span
                              key={aviso.texto}
                              className={`rounded-lg border px-2 py-0.5 ${
                                aviso.tono === "ojo" ? "border-[#C8A96B]/40 bg-[#C8A96B]/10 text-[#E9D5A8]" : "border-white/10 bg-white/[0.04] text-white/60"
                              }`}
                            >
                              {aviso.texto}
                            </span>
                          ))}

                          {sinMinutosConHabitual > 0 && (
                            <button
                              type="button"
                              onClick={() => ponMinutosHabituales(indice)}
                              className="rounded-lg border border-white/15 bg-white/[0.04] px-2 py-0.5 font-semibold text-white/85 transition hover:bg-white/[0.08]"
                              title="Rellena los minutos vacíos con lo que suele durar cada ejercicio"
                            >
                              Poner los minutos habituales ({sinMinutosConHabitual})
                            </button>
                          )}
                        </div>
                      ) : null}

                      {/* Lo que pasó en la sesión de ese día: equipos, análisis y lo cambiado, para aceptarlo (24/10/2026). */}
                      {!sesion.libre && !esPartidoDelDia && sesion.tareas.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(sesion.fecha) ? (
                        <div className="mb-3">
                          <DiaConectado
                            fecha={sesion.fecha}
                            plan={planDeSesionNueva(sesion, micro)}
                            sesion={sesionDeFecha(almacenEquipos?.sesiones, sesion.fecha)}
                            entreno={entrenos[sesion.fecha]}
                            micro={editando ?? micro.micro}
                            propuestas={propuestasDeLaSesion(sesionDeFecha(almacenEquipos?.sesiones, sesion.fecha), planDeSesionNueva(sesion, micro))}
                            onAcepta={(p) => aceptaPropuesta(indice, p)}
                            onAceptaTodas={() => aceptaPropuesta(indice, "todas")}
                          />
                        </div>
                      ) : null}

                      {sesion.libre ? (
                        <p className="flex flex-wrap items-center gap-2 text-[12px] text-white/45">
                          <Moon size={13} aria-hidden /> Día libre: no se escribe ninguna fila.
                          <button
                            type="button"
                            onClick={() => cambiaLibre(sesion.fecha, false)}
                            className="rounded-md px-1.5 py-0.5 text-[#C8A96B] hover:bg-[#C8A96B]/10"
                          >
                            Entrenar este día
                          </button>
                        </p>
                      ) : sesion.tareas.length === 0 ? (
                        <p className="text-[12px] text-white/35">
                          Día sin sesión: no se escribe ninguna fila. Con «Tarea» se añade una.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {sesion.tareas.map((tarea, j) => (
                            <div
                              key={`${sesion.fecha}-${j}`}
                              id={`tarea-${indice}-${j}`}
                              className={`scroll-mt-24 rounded-xl transition ${enfocada === `tarea-${indice}-${j}` ? "ring-2 ring-[#C8A96B]/50" : ""}`}
                            >
                            <FilaTarea
                              tarea={tarea}
                              conValoracion={yaPaso}
                              sugerencias={sugerencias}
                              catalogo={catalogo}
                              md={sesion.md}
                              historico={registro?.tareas ?? []}
                              onCambia={(cambio) => cambiaTarea(indice, j, cambio)}
                              onDuplicar={() =>
                                cambiaSesion(indice, {
                                  tareas: [
                                    ...sesion.tareas.slice(0, j + 1),
                                    copiaDeTarea(tarea),
                                    ...sesion.tareas.slice(j + 1),
                                  ],
                                })
                              }
                              onQuitar={() => {
                                cambiaSesion(indice, {
                                  tareas: sesion.tareas.filter((_, k) => k !== j),
                                });

                                if (!tareaEnBlanco(tarea)) {
                                  toast(`${tarea.tarea} quitada`, { action: { label: "Deshacer", onClick: deshaz } });
                                }
                              }}
                              onSubir={j > 0 ? () => mueveTarea(indice, j, j - 1) : undefined}
                              onBajar={
                                j < sesion.tareas.length - 1
                                  ? () => mueveTarea(indice, j, j + 1)
                                  : undefined
                              }
                            />
                            </div>
                          ))}
                        </div>
                      )}
                    </Panel>
                    </div>
                  );
                })}

                {/* Copiar un día o una tarea de cualquier microciclo (02/11/2026). */}
                {copiarEn !== null && micro.sesiones[copiarEn] && (
                  <CopiarDia
                    micros={microsParaCopiar}
                    md={micro.sesiones[copiarEn].md}
                    titulo={`${mayuscula(etiquetaDia(micro.sesiones[copiarEn].fecha))}${micro.sesiones[copiarEn].md ? ` · ${micro.sesiones[copiarEn].md}` : ""}`}
                    tipo={sesionTipo(microsParaCopiar, micro.sesiones[copiarEn].md)}
                    escritas={tareasQueSePierden(micro.sesiones[copiarEn])}
                    onCopia={(copia) => pegaTareasDeLaHoja(copiarEn, copia)}
                    onClose={() => setCopiarEn(null)}
                  />
                )}

                {/* --------------------- ESCRIBIR --------------------- */}

                {/* 17/11/2026 (r20, jueces): en el paso 3, también lo de los jugadores, con el primer día de entreno ya elegido. */}
                {(() => {
                  const primero = micro.sesiones.find((s) => s.fecha && !s.tareas.some((t) => /-COMP$/i.test(t.tarea)) && (!hoy || s.fecha >= hoy))
                    ?? micro.sesiones.find((s) => s.fecha);
                  const BOTON = "inline-flex min-h-9 items-center rounded-lg border border-white/20 px-3 py-1 text-[13px] font-semibold text-white/80 transition hover:border-[#C8A96B]/60 hover:text-white";

                  return (
                    <nav aria-label="Los jugadores de esta semana" className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-white/55">Jugadores</span>
                      {primero?.fecha ? (
                        <Link href={`/jugadores-sesion?fecha=${primero.fecha}`} className={BOTON}>
                          Jugadores sesión · {etiquetaDia(primero.fecha)} →
                        </Link>
                      ) : null}
                      <Link href="/individual_proc" className={BOTON}>
                        Seguimiento →
                      </Link>
                    </nav>
                  );
                })()}

                <div id="escribir-en-la-hoja" className="scroll-mt-24" />

                <Panel
                  title="Escribir en la hoja"
                  subtitle={`${plural(filas.length, "fila", "filas")} para la hoja · microciclo ${micro.micro} · ${micro.rival}`}
                  icon={Upload}
                  action={
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => setRevisar((abierto) => !abierto)}>
                        {revisar ? "Ocultar" : "Revisar"}
                      </Button>

                      <Button
                        tone="primary"
                        icon={Upload}
                        disabled={guardando || !listo}
                        onClick={() => void guarda()}
                        title={
                          listo
                            ? editando !== null || (yaEnLaHoja && reemplazar)
                              ? `Sustituye las filas del microciclo ${micro.micro} en su sitio`
                              : "Añade las filas al final de la pestaña"
                            : (problemas[0] ??
                              "Marca «rehacerlo» para sustituir lo que ya hay")
                        }
                      >
                        {guardando ? "Escribiendo…" : "Escribir en la hoja"}
                      </Button>
                    </div>
                  }
                >
                  {avisos.length > 0 && (
                    <div className="mb-3">
                      <Notice tone="info" title={`Antes de mandar la semana · ${plural(avisos.length, "cosa", "cosas")} que mirar`}>
                        <ul className="space-y-1">
                          {avisos.map((aviso) => (
                            <li key={`${aviso.tipo}-${aviso.sesion}`}>{aviso.texto}</li>
                          ))}
                        </ul>
                      </Notice>
                    </div>
                  )}

                  {problemas.length > 0 ? (
                    <Notice tone="warn" title="Antes de escribir">
                      <ul className="space-y-1">
                        {problemas.map((problema) => (
                          <li key={problema}>{problema}</li>
                        ))}
                      </ul>
                    </Notice>
                  ) : (
                    <p className="text-[12px] leading-relaxed text-white/45">
                      {/* Con «rehacerlo» marcado también se reescribe en su
                          sitio (`registroGuardar` del .gs, con `reemplazar`),
                          como ya dice el `title` del botón: este párrafo
                          decía «al final de la pestaña» (19/10/2026). */}
                      {editando !== null || (yaEnLaHoja && reemplazar)
                        ? `Se sustituyen las filas del microciclo ${micro.micro} por estas ${filas.length}, en el mismo sitio de la pestaña, heredando las fórmulas de carga y las listas desplegables.`
                        : `Se añaden ${filas.length} filas al final de la pestaña, clonando la última para heredar las fórmulas de carga y las listas desplegables.`}
                      {enBlanco > 0
                        ? ` ${plural(enBlanco, "tarea en blanco", "tareas en blanco")} —sin tipo, contenido ni tiempo— no se escriben.`
                        : ""}
                    </p>
                  )}

                  {escrito && (
                    <div className="mt-3 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                      <CheckCircle2
                        size={14}
                        style={{ color: ESTADO.bien }}
                        className="mt-0.5 shrink-0"
                        aria-hidden
                      />

                      <p className="text-[12px] leading-relaxed text-white/70">
                        Escritas <strong className="text-white/90">{escrito.escritas}</strong>{" "}
                        {escrito.escritas === 1 ? "fila" : "filas"}
                        {escrito.borradas ? `, borradas ${escrito.borradas}` : ""}. La hoja dice que
                        el microciclo {micro.micro} tiene ahora{" "}
                        <strong className="text-white/90">{escrito.filas}</strong> {escrito.filas === 1 ? "fila" : "filas"}.
                      </p>
                    </div>
                  )}

                  {revisar && (
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full min-w-[720px] text-left text-[11px]">
                        <thead>
                          <tr className="text-[10px] uppercase tracking-wide text-white/35">
                            <th className="py-1.5 pr-3">Fecha</th>
                            <th className="py-1.5 pr-3">MD</th>
                            <th className="py-1.5 pr-3">Tarea</th>
                            <th className="py-1.5 pr-3">Tipo</th>
                            <th className="py-1.5 pr-3">Fase</th>
                            <th className="py-1.5 pr-3">Contenido</th>
                            <th className="py-1.5 pr-3 text-right">Tiempo</th>
                            <th className="py-1.5 pr-3 text-right">Int.</th>
                            <th className="py-1.5 text-right">Cog.</th>
                          </tr>
                        </thead>

                        <tbody className="text-white/60">
                          {filas.map((fila, indice) => (
                            <tr
                              key={`${String(fila.Tarea)}-${indice}`}
                              className="border-t border-white/[0.06]"
                            >
                              <td className="whitespace-nowrap py-1.5 pr-3">
                                {String(fila.Fecha ?? "")}
                              </td>
                              <td className="py-1.5 pr-3">{String(fila.MD ?? "")}</td>
                              <td className="py-1.5 pr-3 text-white/80">
                                {String(fila.Tarea ?? "")}
                              </td>
                              <td className="py-1.5 pr-3">{String(fila["Tipo Tarea"] ?? "")}</td>
                              <td className="py-1.5 pr-3">{String(fila.Fase ?? "")}</td>
                              <td className="py-1.5 pr-3">
                                {String(fila["Contenido Principal"] ?? "")}
                              </td>
                              <td className="py-1.5 pr-3 text-right tabular-nums">
                                {String(fila.Tiempo ?? "")}
                              </td>
                              <td className="py-1.5 pr-3 text-right tabular-nums">
                                {String(fila["Intensidad (1-5)"] ?? "")}
                              </td>
                              <td className="py-1.5 text-right tabular-nums">
                                {String(fila["Exig.Cog.(1-5)"] ?? "")}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Un solo bloque de texto: con `flex`, el `<code>` de en medio partía el párrafo en tres columnas (21/10/2026). Lo del Apps Script ya lo dice el aviso de error cuando pasa. */}
                  <p className="mt-3 text-[11px] leading-relaxed text-white/35">
                    <ExternalLink size={12} className="mr-1.5 inline-block align-[-2px]" aria-hidden />
                    «Carga Ponderada», «Carga cognitiva» y «Demanda Cognitiva» no se mandan: las calcula la hoja con
                    sus fórmulas.
                  </p>
                </Panel>

                {/* La barra de abajo: deshacer y el estado de la semana siempre a mano, sin subir ni bajar. */}
                <div className="sticky bottom-3 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#0B0F14]/95 px-3 py-2 shadow-lg backdrop-blur">
                  <Button icon={Undo2} onClick={deshaz} disabled={!historial.puedeDeshacer} aria-label="Deshacer (Ctrl+Z)" title="Deshacer (Ctrl+Z)" />
                  <Button icon={Redo2} onClick={rehaz} disabled={!historial.puedeRehacer} aria-label="Rehacer (Ctrl+Y)" title="Rehacer (Ctrl+Y)" />

                  <p className="min-w-0 flex-1 truncate text-[11px] text-white/50">
                    <span className="font-semibold text-white/80">Micro {micro.micro}</span>
                    {` · ${textoDeCuentas(semana)}`}
                    {filas.length ? ` · ${plural(filas.length, "fila", "filas")} para la hoja` : ""}
                    <span className="hidden sm:inline"> · borrador guardado en este aparato</span>
                  </p>

                  <Button
                    tone={problemas.length > 0 ? "ghost" : "primary"}
                    icon={ListChecks}
                    onClick={() =>
                      document.getElementById("escribir-en-la-hoja")?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                  >
                    {problemas.length > 0
                      ? plural(problemas.length, "cosa que revisar", "cosas que revisar")
                      : escrito
                        ? "Escrito en la hoja"
                        : "Revisar y escribir"}
                  </Button>
                </div>

                {/* La lámina ya no se monta aquí: la pinta la «mesa» del gestor de descargas al pedirla (08/11/2026). */}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

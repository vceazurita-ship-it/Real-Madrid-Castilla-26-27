"use client";

/**
 * Desplazamiento de partido: el dossier del viaje y el horario del día.
 *
 * Sustituye a los dos documentos que se montaban a mano cada jornada y que
 * quedan en `public/` como referencia: `AWAY_TERUEL.pptx` —el campo y el
 * hotel, con sus planos y sus distancias— y `HORARIO_CD_TERUEL.pdf` —el día
 * entero en una columna de medias horas—. Son dos ficheros distintos que
 * cuentan el mismo viaje, así que aquí se rellenan **de una sola vez** y salen
 * los dos.
 *
 * Lo que hace que rellenarlo no dé pereza, que es de lo que iba el encargo:
 *
 * 1. **El partido se elige, no se escribe.** Rival, jornada, fecha, condición
 *    y dimensiones del campo salen del calendario y de la hoja RIVALES —la
 *    misma que leen el plan de partido y el informe del rival—, así que lo
 *    único que hay que teclear de verdad es la hora.
 * 2. **El horario se calcula desde esa hora.** Las plantillas montan el viaje
 *    entero —uno, dos o tres días— por desfases respecto al saque inicial; ver
 *    `EditorHorario`. Los días se añaden, se replican, se arrastran y se
 *    borran, y cada uno sale como una hoja A4 del horario.
 * 3. **Los planos se pegan.** Las capturas de Google Maps viven en el
 *    portapapeles, no en un fichero: `CampoImagen` acepta Ctrl+V.
 * 4. **Se ve mientras se escribe.** La vista previa es el documento de verdad,
 *    a escala, y es literalmente lo que sale al exportar: se captura ese mismo
 *    dibujo.
 * 5. **Se trae del anterior** lo que se repite: de dónde sale el autobús, los
 *    avisos y el reparto del día, reanclado a la nueva hora.
 *
 * El modelo vive en `lib/viaje/modelo.ts` y el dibujo en `components/viaje/`.
 */

import { useEsJugador } from "@/hooks/useRolPlataforma";
import { useAdmin } from "@/hooks/useAdmin";
import { useSemanaDeHoy } from "@/hooks/useSemanaDeHoy";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { EnlaceComoSonSusGoles, ModalGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { Desplegable, InfoTip, Pastilla, Segmentos, ESTADO, ORO_CP } from "@/components/ui/kit";
import {
  Binoculars,
  Clapperboard,
  Bus,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardList,
  CalendarRange,
  Clock,
  Copy,
  Download,
  Eye,
  Goal,
  Hotel,
  Landmark,
  Maximize2,
  Navigation,
  RotateCcw,
  Shield,
  ShieldHalf,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import {
  AbpHeader,
  Button,
  Dialog,
  Field,
  Notice,
  Panel,
  SaveState,
  TextArea,
} from "@/components/abp/ui";
import { CampoImagen } from "@/components/viaje/CampoImagen";
import { DossierViaje, titulosDossier } from "@/components/viaje/DossierViaje";
import { EditorHorario, type DiaCopiado } from "@/components/viaje/EditorHorario";
import { EntradaHora } from "@/components/viaje/EntradaHora";
import { ExportaViaje } from "@/components/viaje/ExportaViaje";
import { HojasHorario } from "@/components/viaje/HojaHorario";
import { NotasVestuario } from "@/components/viaje/NotasVestuario";
import { EscudoEquipo } from "@/components/rivals/EscudoEquipo";
import { useEscudos } from "@/hooks/useEscudos";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import {
  compareMatches,
  fetchMatches,
  formatMatchDate,
  formatMatchDateShort,
  matchLabel,
} from "@/lib/ratings/matches";
import type { MatchMeta } from "@/lib/ratings/types";
import { alrededorDe } from "@/lib/castilla/calendario";
import {
  buscaJornada,
  cargaJornadas,
  enlaceAnalisisRival,
  enlacePlanDePartido,
  mezclaCalendario,
  type JornadaRival,
} from "@/lib/abp/jornada";
import {
  comoIso,
  DOSSIER_H,
  DOSSIER_W,
  EMPTY_VIAJE_STORE,
  HOJA_H,
  HOJA_W,
  COPIA_POR_DEFECTO,
  aHora,
  aMinutos,
  citasDelViaje,
  tieneHora,
  ordenaCitas,
  anclaDelHorario,
  comoDesfase,
  copiaViaje,
  diaCorto,
  diaLargo,
  diaSiguienteCorto,
  esDiaSiguiente,
  diasEntre,
  mueveDiaPartido,
  mueveFechas,
  normalizaViaje,
  viajeVacio,
  diasPorDistancia,
  trayectoUsable,
  comoDuracion,
  leeDuracion,
  esSalida,
  type TrayectoEstadio,
  clavePlan,
  planPara,
  resumenValoracion,
  type CitaHorario,
  type Desplazamiento,
  type ImagenViaje,
  type QueCopiar,
  type ViajeStore,
} from "@/lib/viaje/modelo";
import { arreglosSeguros, avisosHorario, comoCompeticion, type AvisoHorario, type LineaAviso } from "@/lib/viaje/revision";
import { LUGARES_FIJOS, comoMedidas, leeMedidas } from "@/lib/viaje/rutas";
import { CITA_AL_ESTADIO, parAlEstadio, pideMedidasCampo, pideTrayecto } from "@/lib/viaje/trayectos-cliente";
import { ValoracionViajePanel } from "@/components/viaje/ValoracionViaje";
import { useAhora } from "@/hooks/useQuinielaDoc";
import { mismoEquipo } from "@/lib/data-analisis/nombres";
import { conSemilla, tieneSemilla } from "@/lib/viaje/semilla";
import { CALENDARIO_CASTILLA_KEY, enlaceRuta, horaDelCalendario, type PartidoBesoccer } from "@/lib/viaje/calendario";
import { barlowCondensed } from "@/lib/rivals/portada-font";
import { equipoDelInforme, type EquipoPortada } from "@/lib/portada/proximo-partido";

/** El nombre corto del rival para el móvil: «Gimnàstic de Tarragona» → «Tarragona»; los cortos, enteros. */
function rivalCorto(nombre: string) {
  const limpio = nombre.trim();

  if (limpio.length <= 14) return limpio;

  return limpio.split(/\s+/).pop() ?? limpio;
}

/**
 * "J07 · 18 oct 2026 · @ Teruel", como se llama a la semana en la caseta.
 * `corta` (12/11/2026, móvil a 390 px): «J12 · 13 nov · @ Tarragona», sin año
 * y con el rival corto; el selector nativo cortaba «Gimnàstic de Tarragor».
 */
function etiquetaPartido(partido: MatchMeta, fechaReal?: string, corta = false) {
  const numero = partido.competition.match(/^Jornada\s+(\d+)/i);

  const jornada = numero ? `J${numero[1].padStart(2, "0")} · ` : "";

  /* Manda la fecha del calendario de BeSoccer: la hoja RIVALES a veces va un día corrida. */
  const conFecha = fechaReal ? { ...partido, date: fechaReal } : partido;

  if (corta) return `${jornada}${formatMatchDateShort(conFecha)} · ${partido.isHome ? "vs" : "@"} ${rivalCorto(partido.opponent)}`;

  return `${jornada}${formatMatchDate(conFecha)} · ${matchLabel(partido)}`;
}

/* El móvil, para el texto corto del selector de partido (las <option> no se pueden estilar por ancho). */
const CONSULTA_ESTRECHO = "(max-width: 639px)";

function suscribeEstrecho(aviso: () => void) {
  const consulta = window.matchMedia(CONSULTA_ESTRECHO);

  consulta.addEventListener("change", aviso);

  return () => consulta.removeEventListener("change", aviso);
}

function useEstrecho() {
  return useSyncExternalStore(suscribeEstrecho, () => window.matchMedia(CONSULTA_ESTRECHO).matches, () => false);
}

/** Lo que se busca en OpenStreetMap para dar con el campo: la dirección o el nombre y la ciudad. */
function consultaDeEstadio(estadio: Desplazamiento["estadio"]) {
  if (estadio.direccion.trim()) return estadio.direccion.trim();

  return estadio.nombre.trim() ? [estadio.nombre, estadio.ciudad].filter((x) => x.trim()).join(", ") : "";
}

/* ------------------------------------------------------------------ */
/*  VISTA PREVIA                                                       */
/* ------------------------------------------------------------------ */

/**
 * Encoge un lienzo de medida fija para que quepa en la columna.
 *
 * El documento se dibuja **siempre** a tamaño real —1920 px la diapositiva,
 * 1240 la hoja— y aquí sólo se escala. Así lo que se ve en pantalla y lo que
 * sale al exportar no pueden separarse: es el mismo dibujo.
 */
function Escalado({
  ancho,
  alto,
  children,
}: {
  ancho: number;
  alto: number;
  children: React.ReactNode;
}) {
  const marcoRef = useRef<HTMLDivElement>(null);

  const [escala, setEscala] = useState(0.4);

  useEffect(() => {
    const marco = marcoRef.current;

    if (!marco) return;

    const mide = () => setEscala(marco.clientWidth / ancho);

    mide();

    const observador = new ResizeObserver(mide);

    observador.observe(marco);

    return () => observador.disconnect();
  }, [ancho]);

  return (
    /* 11/11/2026: el alto se redondea hacia arriba; con el escalado fraccionario el borde de la última hoja se cortaba en el móvil. */
    <div ref={marcoRef} className="w-full" style={{ height: Math.ceil(alto * escala) + 2 }}>
      <div
        style={{
          width: ancho,
          transform: `scale(${escala})`,
          transformOrigin: "top left",
        }}
      >
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LO QUE FALTA                                                       */
/* ------------------------------------------------------------------ */

/**
 * Un dato que el documento necesita. `nombre`: cómo se dice fuera de su
 * bloque («foto del hotel»); `etiqueta`: el rótulo del campo en el
 * formulario, para que «Poner» lleve a ESE campo y no a la sección
 * (12/11/2026, quinta vuelta de los expertos).
 */
type Pendiente = { clave: string; rotulo: string; hecho: boolean; seccion: string; nombre: string; etiqueta?: string };

/**
 * Lo que necesita el viaje para salir completo, en el orden del formulario
 * (19/10/2026): el formulario es largo y no se veía de un golpe qué quedaba.
 * Cada chapa lleva a su sección.
 */
function pendientesDe(viaje: Desplazamiento, avisos: AvisoHorario[] = avisosHorario(viaje)): Pendiente[] {
  const horarioHecho = viaje.dias.some((dia) => dia.citas.length > 0);

  /*
  | En casa no hay viaje (30/10/2026): ni ruta, ni hotel, ni plano. Lo que
  | hace falta es el horario del día de partido y los recordatorios.
  */
  if (viaje.condicion === "local") {
    return [
      { clave: "hora", rotulo: "Hora del partido", nombre: "hora del partido", etiqueta: "Hora del partido", hecho: Boolean(viaje.hora), seccion: "viaje-partido" },
      { clave: "horario", rotulo: "Horario del día", nombre: "horario del día", hecho: horarioHecho, seccion: "viaje-horario" },
      { clave: "avisos", rotulo: "No olvidar", nombre: "lista «No olvidar»", hecho: viaje.avisos.some((a) => a.trim()), seccion: "viaje-avisos" },
    ];
  }

  const lista: Pendiente[] = [
    { clave: "hora", rotulo: "Hora del partido", nombre: "hora del partido", etiqueta: "Hora del partido", hecho: Boolean(viaje.hora), seccion: "viaje-partido" },
    { clave: "estadio", rotulo: "Nombre", nombre: "nombre del estadio", etiqueta: "Nombre", hecho: Boolean(viaje.estadio.nombre.trim()), seccion: "viaje-estadio" },
    { clave: "direccion", rotulo: "Dirección", nombre: "dirección del estadio", etiqueta: "Dirección", hecho: Boolean(viaje.estadio.direccion.trim()), seccion: "viaje-estadio" },
    /* 12/11/2026 (expertos): todo lo que el dossier no llevará, no sólo la ruta: así lo pendiente se ve entero sin abrir la sección. */
    { clave: "distancia", rotulo: "Distancia", nombre: "distancia al estadio", etiqueta: "Distancia", hecho: Boolean(viaje.estadio.distancia.trim()), seccion: "viaje-estadio" },
    { clave: "tiempo", rotulo: "Tiempo de viaje", nombre: "tiempo de viaje al estadio", etiqueta: "Tiempo de viaje", hecho: Boolean(viaje.estadio.tiempo.trim()), seccion: "viaje-estadio" },
    { clave: "foto-estadio", rotulo: "Foto del estadio", nombre: "foto del estadio", etiqueta: "Foto del estadio", hecho: Boolean(viaje.estadio.foto?.url), seccion: "viaje-estadio" },
    { clave: "plano", rotulo: "Plano", nombre: "plano del estadio", etiqueta: "Plano del estadio", hecho: Boolean(viaje.estadio.plano?.url), seccion: "viaje-estadio" },
    { clave: "ruta", rotulo: "Ruta del autobús", nombre: "captura de la ruta del autobús", etiqueta: "Ruta del autobús", hecho: Boolean(viaje.estadio.ruta?.url), seccion: "viaje-estadio" },
  ];

  if (viaje.conHotel) {
    lista.push(
      { clave: "hotel", rotulo: "Nombre", nombre: "nombre del hotel", etiqueta: "Nombre", hecho: Boolean(viaje.hotel.nombre.trim()), seccion: "viaje-hotel" },
      { clave: "telefono", rotulo: "Teléfono de recepción", nombre: "teléfono del hotel", etiqueta: "Teléfono", hecho: Boolean(viaje.hotel.telefono.trim()), seccion: "viaje-hotel" },
      { clave: "entrada", rotulo: "Entrada", nombre: "hora de entrada al hotel", etiqueta: "Entrada", hecho: Boolean(viaje.hotel.entrada.trim()), seccion: "viaje-hotel" },
      { clave: "foto", rotulo: "Foto", nombre: "foto del hotel", etiqueta: "Foto del hotel", hecho: Boolean(viaje.hotel.foto?.url), seccion: "viaje-hotel" },
      { clave: "ruta-hotel", rotulo: "Ruta hotel · estadio", nombre: "captura de la ruta hotel · estadio", etiqueta: "Ruta hotel · estadio", hecho: Boolean(viaje.hotel.ruta?.url), seccion: "viaje-hotel" },
    );
  }

  lista.push(
    { clave: "horario", rotulo: "Horario", nombre: "horario", hecho: horarioHecho && !avisos.some((a) => a.clave !== "erratas"), seccion: "viaje-horario" },
    { clave: "avisos", rotulo: "No olvidar", nombre: "lista «No olvidar»", hecho: viaje.avisos.some((a) => a.trim()), seccion: "viaje-avisos" },
  );

  return lista;
}

const llano = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * La salida del viaje: la primera cita de salida del primer día con citas
 * (16/11/2026: si no hay ninguna salida, no se nombra) y, si su texto no
 * nombra el sitio de «Sale de», el texto corregido que se propone.
 */
function salidaDelViaje(viaje: Desplazamiento) {
  const dias = [...viaje.dias].filter((d) => d.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const dia = dias.find((d) => d.citas.length > 0);
  const orden = dia ? ordenaCitas(dia.citas) : [];
  const origen = (viaje.origen ?? "").split(",")[0].trim();
  /*
  | 27/11/2026 (fútbol, ronda 9): en un partido sin noche fuera la única salida
  | del día era la vuelta («Salida bus a Valdebebas», 17:45) y la tarjeta la
  | daba como SALIDA. La que va al sitio de «Sale de» (o dice vuelta o
  | regreso) no es la salida del viaje; si no hay otra, no se nombra.
  */
  const destinoOrigen = origen ? [" a ", " hacia ", " hasta "].map((p) => `${p}${llano(origen)}`) : [];
  const esVuelta = (c: { texto: string }) => {
    const t = ` ${llano(c.texto)}`;
    return t.includes(" vuelta") || t.includes(" regreso") || destinoOrigen.some((d) => t.includes(d));
  };
  const cita = orden.find((c) => esSalida(c) && !esVuelta(c)) ?? orden.find((c) => c.tipo === "viaje" && !/^llegada\b/i.test(c.texto.trim()) && !esVuelta(c));

  if (!dia || !cita) return null;

  const nombra = !origen || llano(cita.texto).includes(llano(origen));
  const texto = cita.texto.trim();

  return {
    dia,
    cita,
    origen,
    corregido: nombra ? null : /^salida\b/i.test(texto) ? `${texto} desde ${origen}` : `${texto} · ${origen}`,
  };
}

const irA = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

const SECCIONES_VIAJE = ["viaje-partido", "viaje-estadio", "viaje-hotel", "viaje-horario", "viaje-avisos"] as const;

const NOMBRE_SECCION: Record<(typeof SECCIONES_VIAJE)[number], string> = {
  "viaje-partido": "Partido",
  "viaje-estadio": "Estadio",
  "viaje-hotel": "Hotel",
  "viaje-horario": "Horario",
  /* 12/11/2026 (expertos): el mismo nombre en escritorio y móvil, «No olvidar». */
  "viaje-avisos": "No olvidar",
};

/** Lo que hacen los botones de los avisos del horario: los pulsa el analista, nada se cambia solo. */
type AccionesAviso = {
  onVer: (diaId: string, citaId: string) => void;
  onArregla: (aviso: AvisoHorario, cual?: "arreglo" | "otroArreglo") => void;
  onCorrige: (linea: LineaAviso) => void;
};

/**
 * El día del partido en una línea horizontal (17/11/2026, r20, jueces): cada
 * cita con hora, de la primera a la última, en su sitio del reloj. En el móvil
 * se desliza de lado; el partido, en oro.
 */
/*
| PROPUESTA Y SALIDA QUE FALTA (10/12/2026, jueces de fútbol). Mientras el
| horario sea el tipo (sin guardar), cada cita se ve como propuesta: punto
| discontinuo y cursiva, no igual que una cita cerrada. Y si el viaje es fuera
| y no tiene salida de ida (falta el tiempo de viaje), sale en su sitio una
| marca discontinua «Salida desde Valdebebas · falta el tiempo de viaje»: sólo
| aquí, nunca en el dossier ni en el PDF.
*/
/* 14/12/2026 (jueces de marketing): la marca «falta el tiempo de viaje» lleva a su campo (`onFalta`). */
/*
| 17/12/2026 (estilo visual común, jueces de fútbol y marketing): el nodo «¿?» ya
| no ocupa el centro del eje. El eje sólo lleva horas con dato; lo que falta va
| en una `Pastilla` ámbar «falta el tiempo de viaje» encima (con «ponerlo»), y
| mientras falte, la línea se pinta en gris: no se lee como horario cerrado. La
| nota de la propuesta (cursiva y punto discontinuo) pasa al ⓘ. Horas en Geist
| Mono tabular. Sólo cambia la vista: la propuesta, el dossier y el PDF, igual.
*/
function LineaDelDia({ viaje, propuesta = false, faltaSalida = "", sinTrayecto = false, onFalta }: { viaje: Desplazamiento; propuesta?: boolean; faltaSalida?: string; sinTrayecto?: boolean; onFalta?: () => void }) {
  const dia = viaje.dias.find((d) => d.fecha === viaje.fecha);
  const citas: CitaHorario[] = (dia?.citas ?? []).filter(tieneHora).sort((a, b) => a.minuto - b.minuto);

  if (citas.length < 2) return null;

  const desde = citas[0].minuto;
  const hasta = citas[citas.length - 1].minuto;
  const tramo = Math.max(hasta - desde, 1);
  /* Sin el tiempo de viaje, el horario no está cerrado: la línea y los puntos, en gris. */
  const gris = sinTrayecto;

  return (
    /* 20/11/2026 (jueces): a 390 px sólo se veían las dos primeras citas (había que deslizar); en estrecho, rejilla de dos columnas. */
    <div className="mt-4 min-w-0 pb-1" aria-label="El día del partido, cita a cita">
      {(propuesta || faltaSalida || sinTrayecto) && (
        <div className="mb-2 flex min-w-0 flex-wrap items-center gap-1.5">
          {sinTrayecto ? (
            onFalta && faltaSalida ? (
              <button type="button" onClick={onFalta} className="max-w-full rounded-full" title={`${faltaSalida}: con él, la salida es la llegada menos el trayecto`}>
                <Pastilla color={ESTADO.medio}>
                  falta el tiempo de viaje · <span className="underline underline-offset-2">ponerlo</span>
                </Pastilla>
              </button>
            ) : (
              <Pastilla color={ESTADO.medio} titulo="Sin el tiempo de viaje al estadio no se sabe a qué hora sale el autobús">
                falta el tiempo de viaje
              </Pastilla>
            )
          ) : null}
          {propuesta ? <Pastilla color={ESTADO.neutro}>propuesta</Pastilla> : null}
          <InfoTip etiqueta="Cómo se lee la línea del día">
            Cada cita con hora, de la primera a la última, en su sitio del reloj; el partido, en oro.
            {propuesta ? " Con el punto discontinuo: propuesta por la hora del partido, sin confirmar por el cuerpo técnico. Se guarda en cuanto se cambie una cita." : ""}
            {sinTrayecto ? " Puntos en gris mientras falte el tiempo de viaje al estadio: sin él no se sabe la hora de salida y el horario no está cerrado." : ""}
          </InfoTip>
        </div>
      )}
      {/* 01/12/2026 (S23): en el móvil, lista vertical (la rejilla 2+2+1 dejaba una cita huérfana). */}
      {/* 27/12/2026 (jueces de fútbol): las horas, siempre en tinta (antes, gris muy claro y cursiva); lo provisional lo dicen la pastilla y los puntos. */}
      <ol className="relative flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-2 sm:pt-5">
        <span aria-hidden className="absolute bottom-2 left-[5px] top-2 w-0.5 rounded-full bg-white/15 sm:hidden" />
        <span aria-hidden className="absolute left-2 right-2 top-[26px] hidden h-0.5 rounded-full bg-white/15 sm:block" />
        {citas.map((c) => {
          const partido = c.tipo === "partido";

          return (
            <li key={c.id} className="relative flex min-w-0 flex-1 items-baseline gap-2.5 text-left sm:flex-col sm:items-center sm:gap-0 sm:text-center" title={`${aHora(c.minuto)} · ${c.texto} (${Math.round((100 * (c.minuto - desde)) / tramo)} % del día)${propuesta ? " · propuesta" : ""}`}>
              <span className={`relative z-10 h-3 w-3 shrink-0 self-center rounded-full border-2 sm:self-auto ${propuesta && !partido ? "border-dashed" : ""} ${partido && !gris ? "border-[#C8A96B] bg-[#C8A96B]" : partido ? "border-white/50 bg-white/40" : "border-white/50 bg-[#0B0F14]"}`} />
              <span className="w-11 shrink-0 font-mono text-[14px] font-semibold tabular-nums text-white sm:mt-1.5 sm:w-auto sm:text-[13px]">{aHora(c.minuto)}</span>
              <span className={`min-w-0 text-[14px] leading-snug sm:mt-0.5 sm:text-[12px] sm:leading-tight ${partido ? "font-semibold text-white" : "text-white/85"}`}>{c.texto}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Una tarea de «Cómo va el viaje» que no es un campo vacío, con su botón (12/11/2026). */
type TareaExtra = {
  clave: string;
  texto: string;
  detalle?: string;
  boton: string;
  seccion: string;
  /** Cómo se nombra en el recuento plegado: «medidas». */
  corto?: string;
  /** Lo que hace el botón si no es ir a su sección (16/11/2026: «Corregir»). */
  accion?: () => void;
};

/**
 * Un dato de la tarjeta del viaje: «Salida · jueves 08:40 · desde Valdebebas».
 * `motivo` (12/11/2026, quinta vuelta): por qué hay que revisarlo, en una
 * línea; sin motivo no hay chapa «revisar».
 */
type DatoViaje = { que: string; valor: string; motivo?: string };

const BOTON_FILA = "shrink-0 rounded-full border border-[#C8A96B]/45 px-2.5 py-0.5 text-[12px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/10";
/* 17/12/2026 (estilo visual común): las filas del menú «Ir a ▾», como en el Condicional. */
const ITEM_MENU = "flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-white/85 hover:bg-white/[0.06] hover:text-white";
const ICONO_MENU = "shrink-0 text-[#C8A96B]";
const BOTON_FILA_PRIMARIO ="shrink-0 rounded-full bg-[#C8A96B] px-2.5 py-0.5 text-[12px] font-semibold text-[#0B0F14] transition hover:brightness-110";

/**
 * Una fila de la lista única de «Cómo va el viaje» (12/11/2026, expertos):
 * rojo, ámbar y tareas en la misma lista, ordenada por gravedad, con UN solo
 * botón por fila (Quitar / Corregir / Ver / Rellenar). Las citas que nombra
 * un aviso se abren pinchando su texto, sin un «Ver» en cada una.
 *
 * 12/11/2026 (quinta vuelta): los avisos se habían hecho largos. Ahora cada
 * uno es un titular con verbo y su botón; la regla, de dónde sale cada dato
 * y la cuenta con sus cifras van plegadas en «¿por qué?». A la vista sólo
 * quedan las líneas que llevan su propio arreglo («Corregir»).
 */
function FilaAviso({ aviso, acciones }: { aviso: AvisoHorario; acciones?: AccionesAviso }) {
  const grave = aviso.grave;
  const punto = grave ? "bg-red-400" : "bg-amber-400";
  const lineas = aviso.lineas ?? [];
  const conArreglo = lineas.filter((l) => l.corregido);
  const sinArreglo = lineas.filter((l) => !l.corregido);
  const primera = sinArreglo[0];
  const unaCita = aviso.diaId && aviso.citaId
    ? { diaId: aviso.diaId, citaId: aviso.citaId }
    : primera && !aviso.arreglo && conArreglo.length === 0
      ? { diaId: primera.diaId, citaId: primera.citaId }
      : null;
  const porque = [
    aviso.fuente ? { que: "De dónde sale", valor: aviso.fuente } : null,
    aviso.calculo ? { que: "La cuenta", valor: aviso.calculo } : null,
    aviso.regla ? { que: "La regla", valor: aviso.regla } : null,
  ].filter((x): x is { que: string; valor: string } => x !== null);

  const verLinea = (linea: LineaAviso) =>
    acciones ? (
      <button
        type="button"
        title="Ver la cita en el horario"
        onClick={() => acciones.onVer(linea.diaId, linea.citaId)}
        className="min-w-0 text-left underline decoration-white/25 decoration-dotted underline-offset-2 transition hover:text-white hover:decoration-[#C8A96B]"
      >
        {linea.texto}
      </button>
    ) : (
      <span className="min-w-0">{linea.texto}</span>
    );

  return (
    <li className="flex min-w-0 items-start gap-2.5 py-1.5">
      <span className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${punto}`} aria-hidden />

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className={`min-w-0 text-[14px] ${grave ? "font-semibold text-red-300" : "text-white/85"}`}>{aviso.texto}</span>

          {acciones && aviso.arreglo ? (
            <button type="button" onClick={() => acciones.onArregla(aviso)} className={BOTON_FILA_PRIMARIO}>
              {aviso.arreglo.rotulo}
            </button>
          ) : acciones && unaCita ? (
            <button type="button" onClick={() => acciones.onVer(unaCita.diaId, unaCita.citaId)} className={BOTON_FILA}>
              Ver
            </button>
          ) : null}

          {acciones && aviso.otroArreglo && (
            <span className="text-[12px] text-white/50">
              o{" "}
              <button type="button" onClick={() => acciones.onArregla(aviso, "otroArreglo")} className="font-semibold text-[#C8A96B] hover:underline">
                {aviso.otroArreglo.rotulo}
              </button>
            </span>
          )}
        </div>

        {/* Lo que tiene su propio arreglo, a la vista: «Corregir» cada errata. */}
        {conArreglo.length > 0 && (
          <ul className="mt-1 space-y-1 border-l border-white/10 pl-3">
            {conArreglo.map((linea) => (
              <li key={`${linea.diaId}-${linea.citaId}`} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[14px] text-white/70">
                {verLinea(linea)}
                {acciones && (
                  <button type="button" className={BOTON_FILA} onClick={() => acciones.onCorrige(linea)}>
                    Corregir
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {(porque.length > 0 || sinArreglo.length > 0) && (
          <details className="group/porque mt-0.5 min-w-0">
            <summary className="inline-flex cursor-pointer select-none list-none items-center gap-1 text-[12px] text-white/45 hover:text-white/75 [&::-webkit-details-marker]:hidden">
              <ChevronRight size={12} className="shrink-0 transition group-open/porque:rotate-90" aria-hidden />
              ¿por qué?
            </summary>
            <div className="mt-1 space-y-1 border-l border-white/10 pl-3 text-[12px] leading-snug text-white/60">
              {porque.map((p) => (
                <p key={p.que} className="min-w-0">
                  <span className="font-semibold text-white/75">{p.que}:</span> {p.valor}
                </p>
              ))}
              {sinArreglo.length > 0 && (
                <ul className="space-y-1 pt-0.5">
                  {sinArreglo.map((linea) => (
                    <li key={`${linea.diaId}-${linea.citaId}`} className="min-w-0 text-[13px] text-white/70">
                      {verLinea(linea)}
                      {linea.calculo && <span className="block text-[12px] text-white/50">{linea.calculo}</span>}
                      {linea.regla && <span className="block text-[12px] text-white/45">{linea.regla}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </details>
        )}
      </div>
    </li>
  );
}

/**
 * Lo que falta, campo a campo (12/11/2026, quinta vuelta): «4 por completar ·
 * estadio, hotel» decía el bloque con el estadio y el hotel ya rellenos (lo
 * que faltaba era la foto o el teléfono). Ahora cada dato que falta es su
 * propia tarea con su botón. El horario ya montado no es tarea: lo que tenga
 * mal lo dicen sus avisos.
 */
function tareasDe(viaje: Desplazamiento, lista: Pendiente[]) {
  const conCitas = viaje.dias.some((dia) => dia.citas.length > 0);

  return lista.filter((p) => !p.hecho && !(p.seccion === "viaje-horario" && conCitas));
}

/** Cuántos avisos se ven en el semáforo; el resto, plegado (12/11/2026, expertos). */
const AVISOS_A_LA_VISTA = 4;

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * El estado del viaje en una chapa, junto al titular (12/11/2026, expertos):
 * el h1 dice el viaje y la chapa, cómo va. Es el ÚNICO sitio que dice el
 * estado con palabras (quinta vuelta); «Cómo va el viaje» sólo cuenta.
 */
function ChapaEstado({ errores, avisos, porCompletar, onPulsa }: { errores: number; avisos: number; porCompletar: number; onPulsa: () => void }) {
  /*
  | 16/11/2026 (jueces): «10 por completar» salía tres veces (aquí, en la barra
  | de «Cómo va el viaje» y en su lista). Lo por completar lo dice sólo esa
  | barra, con lo que falta nombrado; la chapa, sólo errores, avisos o «listo».
  */
  if (!errores && !avisos && porCompletar) return null;

  const tono = errores
    ? "border-red-400/50 bg-red-400/10 text-red-300"
    : avisos
      ? "border-amber-400/50 bg-amber-400/10 text-amber-300"
      : porCompletar
        ? "border-[#C8A96B]/45 bg-[#C8A96B]/10 text-[#C8A96B]"
        : "border-emerald-400/50 bg-emerald-400/10 text-emerald-300";
  const texto = errores
    ? ["El horario no cuadra", plural(errores, "error", "errores"), avisos ? plural(avisos, "aviso", "avisos") : ""]
    : avisos
      ? ["Algo que revisar", plural(avisos, "aviso", "avisos")]
      : porCompletar
        ? [`${porCompletar} por completar`]
        : ["Listo para sacar los documentos"];

  return (
    <button
      type="button"
      onClick={onPulsa}
      title="Abrir «Cómo va el viaje»"
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-semibold tabular-nums transition hover:brightness-125 ${tono}`}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${errores ? "bg-red-400" : avisos ? "bg-amber-400" : porCompletar ? "bg-[#C8A96B]" : "bg-emerald-400"}`} aria-hidden />
      <span className="min-w-0">{texto.filter(Boolean).join(" · ")}</span>
    </button>
  );
}

function ListaPendiente({
  viaje,
  avisos,
  onIr = irA,
  onCampo,
  acciones,
  extras = [],
  seguros,
  onSeguros,
  abierta,
  onAbierta,
}: {
  viaje: Desplazamiento;
  avisos: AvisoHorario[];
  onIr?: (id: string) => void;
  /** Lleva a un campo concreto: abre su sección y lo enfoca. */
  onCampo?: (p: Pendiente) => void;
  acciones?: AccionesAviso;
  /** Tareas que no son un campo vacío (12/11/2026): «Elegir las medidas del campo». */
  extras?: TareaExtra[];
  /** Los arreglos de un clic, juntos (`arreglosSeguros`). */
  seguros?: { n: number; que: string[] };
  onSeguros?: () => void;
  /** Plegado bajo un solo titular con el contador (quinta vuelta). */
  abierta: boolean;
  onAbierta: (abierta: boolean) => void;
}) {
  const lista = pendientesDe(viaje, avisos);
  const hechos = lista.filter((p) => p.hecho).length;

  const tareas = tareasDe(viaje, lista);
  const listaDe = (rotulos: string[]) =>
    rotulos.length <= 1 ? rotulos.join("") : `${rotulos.slice(0, -1).join(", ")} y ${rotulos[rotulos.length - 1]}`;

  const graves = avisos.filter((a) => a.grave);
  const leves = avisos.filter((a) => !a.grave);
  const porCompletar = tareas.length + extras.length;
  const nombresFalta = [...tareas.map((p) => p.nombre), ...extras.map((e) => e.corto ?? e.texto.toLowerCase())];
  const pendientes = graves.length + leves.length + porCompletar;

  const colorBarra = graves.length ? "bg-red-400" : leves.length ? "bg-amber-400" : pendientes === 0 ? "bg-emerald-400" : "bg-[#C8A96B]";
  const hechosPorBloque = SECCIONES_VIAJE
    .map((seccion) => ({ seccion, hechos: lista.filter((p) => p.seccion === seccion && p.hecho) }))
    .filter((g) => g.hechos.length > 0);
  const ordenados = [...graves, ...leves];

  /*
  | 20/11/2026 (fútbol y marketing, ronda 5): si no hay errores ni avisos y
  | sólo quedan datos por poner, plegado es una pastilla «5 datos por poner»
  | y no una barra a todo lo ancho que parece un formulario a medias.
  */
  if (!abierta && graves.length === 0 && leves.length === 0) {
    if (porCompletar === 0) return null;

    /*
    | 27/12/2026 (jueces de fútbol): «6 datos por poner» era lo que bloquea el
    | viaje y quedaba en una pastilla cerrada. Ahora cada dato es un botón que
    | lleva a su campo, con el tiempo de viaje el primero (de él sale la hora de
    | salida de Valdebebas).
    */
    const esTiempo = (t: string) => /tiempo de viaje|duraci[oó]n del viaje/i.test(t);
    const tareasOrden = [...tareas].sort((a, b) => Number(esTiempo(b.nombre)) - Number(esTiempo(a.nombre)));

    return (
      <div id="viaje-estado" className="mt-3 flex min-w-0 scroll-mt-20 flex-wrap items-center gap-1.5">
        <Pastilla color={ORO_CP}>{porCompletar === 1 ? "1 dato por poner" : `${porCompletar} datos por poner`}</Pastilla>
        {tareasOrden.map((p) => (
          <button
            key={p.clave}
            type="button"
            onClick={() => (onCampo ? onCampo(p) : onIr(p.seccion))}
            className={`inline-flex min-h-[32px] items-center rounded-full border px-2.5 text-[12px] transition hover:bg-[#C8A96B]/10 hover:text-white ${esTiempo(p.nombre) ? "border-[#C8A96B]/70 font-semibold text-white" : "border-white/15 text-white/80"}`}
          >
            {p.nombre.charAt(0).toUpperCase() + p.nombre.slice(1)}
            <span aria-hidden className="ml-1 text-[var(--rmcf-gold-ink)]">+</span>
          </button>
        ))}
        {extras.map((extra) => (
          <button
            key={extra.clave}
            type="button"
            onClick={() => (extra.accion ? extra.accion() : onIr(extra.seccion))}
            className="inline-flex min-h-[32px] items-center rounded-full border border-white/15 px-2.5 text-[12px] text-white/80 transition hover:bg-[#C8A96B]/10 hover:text-white"
          >
            {extra.corto ? extra.corto.charAt(0).toUpperCase() + extra.corto.slice(1) : extra.texto}
            <span aria-hidden className="ml-1 text-[var(--rmcf-gold-ink)]">+</span>
          </button>
        ))}
        {/* 27/11/2026 (marketing, ronda 9): el aviso de que es trabajo de quien monta el viaje (el resto del cuerpo técnico no lo ve). */}
        <InfoTip etiqueta="Qué datos faltan">
          Sólo lo ves tú, como administrador: {nombresFalta.join(", ")}. Cada botón abre su campo.
        </InfoTip>
      </div>
    );
  }

  return (
    /*
    | pr-12: el botón flotante de herramientas (⋮, components/ui/MenuFlotante)
    | va pegado al borde derecho a media altura y tapaba el final de los datos
    | en escritorio y la fila «Completar el estadio» en el móvil.
    |
    | 12/11/2026 (quinta vuelta): plegado bajo UN titular con el contador. El
    | estado con palabras («El horario no cuadra») lo dice sólo la chapa de la
    | cabecera; aquí no se repite.
    */
    <details
      id="viaje-estado"
      open={abierta}
      onToggle={(evento) => {
        const abiertaAhora = evento.currentTarget.open;
        if (abiertaAhora !== abierta) onAbierta(abiertaAhora);
      }}
      className="group/estado mt-3 scroll-mt-20 rounded-2xl border border-[#C8A96B]/25 bg-[#C8A96B]/[0.05] py-3 pl-4 pr-12"
    >
      <summary className="flex cursor-pointer select-none list-none flex-wrap items-center gap-x-3 gap-y-1 [&::-webkit-details-marker]:hidden">
        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-[0.14em] text-white/70">
          <ChevronRight size={14} className="shrink-0 transition group-open/estado:rotate-90" aria-hidden />
          {viaje.condicion === "local" ? "Día de partido en casa" : "Cómo va el viaje"}
        </span>

        <span className="h-1.5 min-w-[60px] flex-1 overflow-hidden rounded-full bg-white/10 sm:max-w-[180px]" aria-hidden>
          <span className={`block h-full rounded-full transition-all ${colorBarra}`} style={{ width: `${(hechos / lista.length) * 100}%` }} />
        </span>

        <span className="flex flex-wrap items-center gap-x-1.5 text-[14px] tabular-nums">
          {graves.length > 0 && <span className="font-semibold text-red-300">{plural(graves.length, "error", "errores")}</span>}
          {leves.length > 0 && <span className="text-amber-300">{graves.length ? "· " : ""}{plural(leves.length, "aviso", "avisos")}</span>}
          {porCompletar > 0 && (
            <span className="min-w-0 text-[#C8A96B]">
              {graves.length || leves.length ? "· " : ""}
              <span className="font-semibold">{porCompletar} por completar</span>
              {/* 16/11/2026 (jueces): la única vez que se cuenta, y dice qué falta; un clic lo abre. */}
              <span className="text-white/60">
                {": "}
                {nombresFalta.slice(0, 3).join(", ")}
                {nombresFalta.length > 3 ? ` y ${nombresFalta.length - 3} más` : ""}
              </span>
            </span>
          )}
          {pendientes === 0 && <span className="font-semibold text-emerald-300">todo listo</span>}
        </span>
      </summary>

      {/* Los arreglos que no piden decidir nada, juntos; cada uno sigue en su aviso. */}
      {acciones && onSeguros && seguros && seguros.n > 1 && (
        <div className="mt-3">
          <button type="button" onClick={onSeguros} className={BOTON_FILA_PRIMARIO} title={`${seguros.que.join(" · ")}. Se puede deshacer.`}>
            Aplicar los {seguros.n} arreglos seguros
          </button>
        </div>
      )}

      {avisos.length > 0 && (
        <ul className="mt-3 divide-y divide-white/[0.06] border-t border-white/10 pt-1">
          {ordenados.slice(0, AVISOS_A_LA_VISTA).map((aviso) => (
            <FilaAviso key={aviso.clave} aviso={aviso} acciones={acciones} />
          ))}
        </ul>
      )}

      {avisos.length > AVISOS_A_LA_VISTA && (
        <details className="group mt-1 min-w-0">
          <summary className="flex cursor-pointer select-none list-none items-center gap-1.5 text-[13px] font-semibold text-amber-300/90 hover:text-amber-200 [&::-webkit-details-marker]:hidden">
            <ChevronRight size={14} className="shrink-0 transition group-open:rotate-90" aria-hidden />
            {plural(avisos.length - AVISOS_A_LA_VISTA, "aviso más", "avisos más")}
          </summary>
          <ul className="mt-1 divide-y divide-white/[0.06]">
            {ordenados.slice(AVISOS_A_LA_VISTA).map((aviso) => (
              <FilaAviso key={aviso.clave} aviso={aviso} acciones={acciones} />
            ))}
          </ul>
        </details>
      )}

      {/*
      | Lo «por completar», campo a campo y con el botón que lo abre (quinta
      | vuelta): «foto del hotel · Poner», no «hotel». Abierto sólo si no hay
      | ningún aviso: entonces es lo único que queda.
      */}
      {/*
      | 16/11/2026 (jueces): sin un segundo «N por completar» plegado dentro:
      | la barra ya lo cuenta y, al abrirla, la lista está a la vista.
      */}
      {porCompletar > 0 && (
        <div className="mt-2 min-w-0 border-t border-white/10 pt-2">
          {/* 20/11/2026 (marketing, ronda 5): cinco filas «Poner» iguales eran un
              formulario; ahora una sola fila con una pastilla por dato que abre su campo. */}
          {tareas.length > 0 && (
            <p className="flex min-w-0 flex-wrap items-center gap-1.5 py-1.5">
              <span className="text-[13px] text-white/60">Por poner:</span>
              {tareas.map((p) => (
                <button
                  key={p.clave}
                  type="button"
                  onClick={() => (onCampo ? onCampo(p) : onIr(p.seccion))}
                  className="rounded-full border border-[#C8A96B]/40 px-2.5 py-0.5 text-[13px] text-white/85 transition hover:bg-[#C8A96B]/10 hover:text-white"
                >
                  {p.nombre.charAt(0).toUpperCase() + p.nombre.slice(1)}
                  <span aria-hidden className="ml-1 text-[#C8A96B]">{p.seccion === "viaje-horario" ? "· montar" : "+"}</span>
                </button>
              ))}
            </p>
          )}
          <ul className="divide-y divide-white/[0.06]">
            {extras.map((extra) => (
              <li key={extra.clave} className="flex min-w-0 items-start gap-2.5 py-1.5">
                <Circle size={12} className="mt-[4px] shrink-0 text-[#C8A96B]" aria-hidden />
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 text-[14px] text-white/85">
                    <span className="font-semibold">{extra.texto}</span>
                    {extra.detalle ? <span className="text-white/55"> · {extra.detalle}</span> : null}
                  </span>
                  <button type="button" onClick={() => (extra.accion ? extra.accion() : onIr(extra.seccion))} className={extra.accion ? BOTON_FILA_PRIMARIO : BOTON_FILA}>
                    {extra.boton}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Lo ya hecho, plegado al final: «7 de 15 datos listos». */}
      {hechosPorBloque.length > 0 && (
        <details className="group mt-2 min-w-0 border-t border-white/10 pt-2">
          <summary className="flex cursor-pointer select-none list-none items-center gap-1.5 text-[13px] tabular-nums text-white/55 hover:text-white/85 [&::-webkit-details-marker]:hidden">
            <ChevronRight size={14} className="shrink-0 transition group-open:rotate-90" aria-hidden />
            Hecho: {hechos} de {lista.length} datos
          </summary>
          <ul className="mt-1.5 space-y-0.5 pl-5 text-[14px] text-white/65">
            {hechosPorBloque.map((g) => (
              <li key={g.seccion} className="flex min-w-0 items-start gap-1.5">
                <CheckCircle2 size={14} className="mt-[3px] shrink-0 text-emerald-400/80" aria-hidden />
                <span className="min-w-0">
                  <span className="font-semibold text-white/80">{NOMBRE_SECCION[g.seccion]}</span>
                  {/* «No olvidar: no olvidar» no: si el dato es el bloque, basta con el nombre. */}
                  {g.hechos.length === 1 && g.hechos[0].rotulo === NOMBRE_SECCION[g.seccion] ? null : (
                    <span>: {listaDe(g.hechos.map((p) => p.rotulo.toLowerCase()))}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </details>
  );
}

/**
 * Los campos que estaban vacíos al abrir el viaje, tras «Añadir datos»
 * (12/11/2026, expertos): diez casillas en blanco no dicen nada. La decisión
 * se toma al montar y no cambia al escribir —si cambiara a la primera letra,
 * el campo se montaría en otro sitio y perdería el foco—; se rehace con la
 * `key` del viaje. `data-anadir`: ir a la tarea desde «Cómo va» lo abre.
 */
function CamposOpcionales({
  campos,
  plegar = true,
  className = "grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4",
}: {
  campos: { clave: string; rotulo: string; vacio: boolean; nodo: React.ReactNode }[];
  plegar?: boolean;
  className?: string;
}) {
  const [vacios] = useState(() => new Set(campos.filter((c) => c.vacio).map((c) => c.clave)));
  const llenos = campos.filter((c) => !plegar || !vacios.has(c.clave));
  const ocultos = plegar ? campos.filter((c) => vacios.has(c.clave)) : [];

  return (
    <>
      {llenos.length > 0 && <div className={className}>{llenos.map((c) => <div key={c.clave} className="min-w-0">{c.nodo}</div>)}</div>}
      {ocultos.length > 0 && (
        <details data-anadir className={`group rounded-xl border border-dashed border-white/15 px-3 py-2 ${llenos.length ? "mt-3" : ""}`}>
          <summary className="cursor-pointer select-none text-[13px] font-semibold text-[#C8A96B] hover:underline">
            Añadir datos
            <span className="ml-2 font-normal text-white/45">{ocultos.map((c) => c.rotulo.toLowerCase()).join(", ")}</span>
          </summary>
          <div className={`mt-2 pb-1 ${className}`}>{ocultos.map((c) => <div key={c.clave} className="min-w-0">{c.nodo}</div>)}</div>
        </details>
      )}
    </>
  );
}

/**
 * Las imágenes de un bloque (12/11/2026, expertos): las puestas, en rejilla y
 * a la misma altura; las que faltan, como botones compactos «Añadir foto»
 * (se sigue pudiendo pegar con Ctrl+V o soltar el archivo encima).
 */
function RejillaImagenes({
  imagenes,
  columnas = "sm:grid-cols-2 lg:grid-cols-3",
}: {
  imagenes: { clave: string; tiene: boolean; nodo: (compacto: boolean) => React.ReactNode }[];
  columnas?: string;
}) {
  const puestas = imagenes.filter((i) => i.tiene);
  const faltan = imagenes.filter((i) => !i.tiene);

  return (
    <div className="mt-3 min-w-0">
      {puestas.length > 0 && (
        <div className={`grid min-w-0 items-stretch gap-3 ${columnas}`}>
          {puestas.map((i) => (
            <div key={i.clave} className="min-w-0">{i.nodo(false)}</div>
          ))}
        </div>
      )}
      {faltan.length > 0 && (
        <div className={`flex min-w-0 flex-wrap gap-2 ${puestas.length ? "mt-3" : ""}`}>
          {faltan.map((i) => (
            <div key={i.clave} className="min-w-0">{i.nodo(true)}</div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Un enlace a la ruta en Google Maps, al lado de los campos de distancia y tiempo. */
function EnlaceRuta({ desde, hasta, rotulo }: { desde: string; hasta: string; rotulo: string }) {
  const url = enlaceRuta(desde, hasta);

  if (!url) return null;

  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-[#C8A96B] hover:underline">
      <Navigation size={12} /> {rotulo}
    </a>
  );
}

/**
 * Lo que sobra en casa, plegado (30/10/2026): en el Di Stéfano no hay ruta
 * de autobús ni kilómetros que contar, y los campos vacíos ocupaban media
 * pantalla. Siguen ahí, bajo «Datos del estadio», por si se quieren rellenar.
 */
/*
| 10/11/2026: también se pliega lo que está vacío (estadio sin dirección ni
| planos, hotel sin nada). La decisión se toma al abrir el viaje y no cambia
| al escribir: si se desplegara a la primera letra, el campo se montaría de
| nuevo y perdería el foco. Va con `key` del viaje para rehacerla al cambiar.
*/
function Plegable({
  plegado,
  titulo = "Datos del estadio",
  detalle = "dirección, distancia, plano y ruta",
  children,
}: {
  plegado: boolean;
  titulo?: string;
  detalle?: string;
  children: React.ReactNode;
}) {
  const [plegar] = useState(plegado);

  if (!plegar) return <>{children}</>;

  return (
    <details className="group mt-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
      <summary className="cursor-pointer select-none text-xs font-semibold text-white/70 hover:text-white">
        {titulo}
        <span className="ml-2 font-normal text-white/40">{detalle}</span>
      </summary>
      <div className="pb-1">{children}</div>
    </details>
  );
}

/** Un bloque de «Datos que faltan»: se abre desde «Cómo va el viaje» o a mano. */
function DetalleFalta({
  id,
  titulo,
  detalle,
  abierto,
  onCambia,
  children,
}: {
  id: string;
  titulo: string;
  detalle: string;
  abierto: boolean;
  onCambia: (abierto: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <details
      id={id}
      open={abierto}
      onToggle={(evento) => onCambia(evento.currentTarget.open)}
      className="scroll-mt-20 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2"
    >
      <summary className="cursor-pointer select-none text-[14px] font-semibold text-white/80 hover:text-white">
        {titulo}
        <span className="ml-2 font-normal text-white/50">{detalle}</span>
      </summary>
      <div className="pb-1">{children}</div>
    </details>
  );
}

/**
 * EL FORMULARIO DEL MÓVIL, PLEGADO (30/10/2026). A 390 px el formulario eran
 * metros de campos: partido, estadio, horario y recordatorios van plegados,
 * con su título y lo que llevan; en escritorio se ven siempre. Sólo CSS
 * («hidden sm:block»): nada cambia de sitio al girar el teléfono.
 */
function SeccionMovil({
  titulo,
  resumen,
  abierta,
  onCambia,
  escritorio = false,
  sinCabecera = false,
  children,
}: {
  titulo: string;
  resumen?: string;
  abierta: boolean;
  onCambia: () => void;
  /** 12/11/2026: plegada también en escritorio, con «Editar» / «Plegar». */
  escritorio?: boolean;
  /**
   * Sin botón propio (12/11/2026, expertos): partido, estadio y hotel se
   * abren desde una sola fila, «Partido · estadio · hotel» (`FilaDatos`).
   */
  sinCabecera?: boolean;
  children: React.ReactNode;
}) {
  if (sinCabecera) return <div className={abierta ? "min-w-0" : "hidden"}>{children}</div>;

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={onCambia}
        aria-expanded={abierta}
        /* pr-12: el botón flotante ⋮ va pegado a la derecha y tapaba la flecha. */
        className={`flex w-full min-w-0 items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] py-3 pl-4 pr-12 text-left transition hover:border-white/20 ${escritorio ? "sm:pr-14" : "sm:hidden"}`}
      >
        <span className="min-w-0 flex-1">
          {/* 17/12/2026 (estilo visual común, marketing): título de tarjeta del kit (versalitas mono oro) y resumen con más contraste en modo día. */}
          <span className="block font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{titulo}</span>
          {resumen ? <span className="mt-0.5 block truncate text-[12px] text-white/65 sm:text-[13px]">{resumen}</span> : null}
        </span>
        {escritorio && (
          <span className="hidden shrink-0 rounded-full border border-[#C8A96B]/45 px-3 py-1 text-[12px] font-semibold text-[#C8A96B] sm:inline">
            {abierta ? "Plegar" : "Editar"}
          </span>
        )}
        <ChevronDown size={16} className={`shrink-0 text-white/50 transition ${abierta ? "rotate-180" : ""} ${escritorio ? "sm:hidden" : ""}`} />
      </button>
      <div className={abierta ? (escritorio ? "mt-2" : "mt-2 sm:mt-0") : escritorio ? "hidden" : "hidden sm:block"}>{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LA PÁGINA                                                          */
/* ------------------------------------------------------------------ */

export default function DesplazamientoPage() {
  /* El escudo del club, que la hoja no trae: ver `hooks/useEscudos`. */
  const escudoDe = useEscudos();
  const esJugador = useEsJugador();

  /* El día de hoy, para saber si el partido ya se jugó (la valoración se pliega antes). */
  const ahora = useAhora(60 * 60 * 1000);
  const hoyIso = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;

  /*
  | El botón fijo del móvil sólo cuando ya no se ve el de la cabecera
  | (11/11/2026, expertos): arriba tapaba la tarjeta de resumen.
  */
  const [bajado, setBajado] = useState(false);

  useEffect(() => {
    const mira = () => setBajado(window.scrollY > 700);

    mira();
    window.addEventListener("scroll", mira, { passive: true });

    return () => window.removeEventListener("scroll", mira);
  }, []);

  const {
    value: store,
    setValue: setStore,
    status,
    localOnly,
    lastSavedAt,
  } = useRemoteDoc<ViajeStore>({
    key: "desplazamientos",
    kind: "operativa",
    fallback: EMPTY_VIAJE_STORE,
  });

  /* --------------------------- CALENDARIO -------------------------- */

  /** El partido que se está mirando, cuando alguien lo ha elegido a mano. */
  const [pedido, setPedido] = useState("");

  const [jugados, setJugados] = useState<MatchMeta[]>([]);
  const [jornadas, setJornadas] = useState<JornadaRival[]>([]);
  const [cargando, setCargando] = useState(true);

  /*
  | Tiempo límite del calendario (30/10/2026): la hoja RIVALES puede tardar
  | medio minuto en frío y la pantalla se quedaba en «cargando» sin salida. A
  | los 15 s se avisa y se ofrece reintentar; si llega después, se pinta igual.
  */
  const [intentoCalendario, setIntentoCalendario] = useState(0);
  const [calendarioTarda, setCalendarioTarda] = useState(false);

  /*
  | Las dos fuentes se piden a la vez y **fallan por separado**, como en la
  | pizarra de balón parado: el CSV sólo tiene lo jugado, así que la jornada
  | que viene —la que se está preparando— sale de la hoja RIVALES, y con
  | cualquiera de las dos se puede trabajar.
  */
  useEffect(() => {
    const control = new AbortController();
    const reloj = setTimeout(() => setCalendarioTarda(true), 15_000);

    const carga = async () => {
      const [csv, hoja] = await Promise.all([
        fetchMatches(control.signal).catch((error) => {
          if (!control.signal.aborted) {
            console.error("[desplazamiento] calendario", error);
          }

          return [] as MatchMeta[];
        }),
        cargaJornadas(control.signal).catch((error) => {
          if (!control.signal.aborted) {
            console.error("[desplazamiento] hoja RIVALES", error);
          }

          return [] as JornadaRival[];
        }),
      ]);

      clearTimeout(reloj);

      if (control.signal.aborted) return;

      setJugados([...csv].sort(compareMatches));
      setJornadas(hoja);
      setCargando(false);
      setCalendarioTarda(false);

      /*
      | Llegada desde el Calendario Operativo (07/11/2026):
      | /desplazamiento?partido=<id del viaje> o ?jornada=<N>.
      */
      const parametros = new URLSearchParams(window.location.search);
      const partidoUrl = parametros.get("partido");
      const jornadaUrl = Number(parametros.get("jornada")) || 0;

      if (partidoUrl || jornadaUrl) {
        const calendario = mezclaCalendario(csv, hoja);
        const destino =
          (partidoUrl ? calendario.find((item) => item.id === partidoUrl) : undefined) ??
          (jornadaUrl ? calendario.find((item) => Number(item.competition.match(/^Jornada\s+(\d+)/i)?.[1]) === jornadaUrl) : undefined);

        if (destino) setPedido(destino.id);

        window.history.replaceState({}, "", "/desplazamiento");

        return;
      }

      /* Llegada desde el plan de partido: /desplazamiento?rival=<ID>. */
      const pedidoUrl = parametros.get("rival");

      if (!pedidoUrl) return;

      const fila = hoja.find((item) => item.id === pedidoUrl);

      if (!fila) return;

      const calendario = mezclaCalendario(csv, hoja);

      const destino =
        (fila.fecha
          ? calendario.find((item) => item.date === fila.fecha)
          : undefined) ?? calendario.find((item) => item.opponent === fila.equipo);

      if (destino) setPedido(destino.id);

      window.history.replaceState({}, "", "/desplazamiento");
    };

    void carga();

    return () => {
      clearTimeout(reloj);
      control.abort();
    };
  }, [intentoCalendario]);

  /* El calendario de BeSoccer, con la HORA de cada partido (19/10/2026): ver `lib/viaje/calendario.ts`. */
  const [besoccer, setBesoccer] = useState<PartidoBesoccer[] | null>(null);

  useEffect(() => {
    let vivo = true;
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), 15_000);

    fetch(`/api/docs?key=${encodeURIComponent(CALENDARIO_CASTILLA_KEY)}`, { signal: corte.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ data?: { partidos?: PartidoBesoccer[] } | null }>) : null))
      .then((d) => {
        if (vivo) setBesoccer(d?.data?.partidos ?? []);
      })
      .catch(() => {
        if (vivo) setBesoccer([]);
      })
      .finally(() => clearTimeout(reloj));

    return () => {
      vivo = false;
      clearTimeout(reloj);
      corte.abort();
    };
  }, []);

  /* El estadio y la ciudad del rival, de su informe (los mismos que enseña la portada). */
  const [equiposInforme, setEquiposInforme] = useState<EquipoPortada[]>([]);

  useEffect(() => {
    let vivo = true;

    fetch("/api/data-analisis?portada=1")
      .then((r) => (r.ok ? (r.json() as Promise<{ equipos?: EquipoPortada[] }>) : null))
      .then((d) => {
        if (vivo) setEquiposInforme(d?.equipos ?? []);
      })
      .catch(() => {
        if (vivo) setEquiposInforme([]);
      });

    return () => {
      vivo = false;
    };
  }, []);

  const partidos = useMemo(
    () => mezclaCalendario(jugados, jornadas),
    [jugados, jornadas],
  );

  /* Fecha de cada partido según BeSoccer (hora de Madrid), para el selector. */
  const fechaBesoccer = useMemo(() => {
    const mapa = new Map<string, string>();

    for (const item of partidos) {
      const hallado = horaDelCalendario(besoccer, {
        fecha: item.date,
        rival: item.opponent,
        jornada: Number(item.competition.match(/^Jornada\s+(\d+)/i)?.[1]) || null,
      });

      if (hallado?.fecha) mapa.set(item.id, hallado.fecha);
    }

    return mapa;
  }, [besoccer, partidos]);

  /*
  | EL PRÓXIMO, CON LA REGLA DE LA PORTADA (21/11/2026, jueces): el día del
  | próximo partido según `alrededorDe` (hora de Madrid de BeSoccer, 2,5 h de
  | gracia) y la fecha de BeSoccer de cada fila. Antes era «fecha de la hoja de
  | hoy en adelante»: la J13, jugada el viernes 20/11, seguía de próxima el
  | sábado porque la hoja la tenía el domingo 22. Sin BeSoccer, la de antes.
  */
  const instante = ahora.getTime();
  const diaDelProximo = useMemo(() => {
    if (!besoccer?.length) return "";

    const sig = alrededorDe(besoccer.map((p) => ({ golesLocal: null, golesVisitante: null, ...p })), instante).proximo;

    return sig ? sig.cuando.slice(0, 10) : "";
  }, [besoccer, instante]);

  /* «Hoy», una vez al montar (en hora local, como todo `lib/viaje`: en UTC, a
     las 00:30 de un domingo español el «hoy» era el sábado). */
  const [hoy] = useState(() => comoIso(new Date()));

  /*
  | Al entrar manda el PRÓXIMO partido: preparar un viaje es tarea de la
  | semana de antes. Antes mandaba el último viaje tocado, y en cuanto se
  | montaba uno la pantalla seguía abriendo ese partido ya jugado (19/10/2026).
  | Si la temporada se ha acabado, el último con viaje.
  */
  const porJugar = useCallback(
    (item: MatchMeta) => {
      const fecha = fechaBesoccer.get(item.id) ?? item.date;

      return Boolean(fecha) && fecha >= (diaDelProximo || hoy);
    },
    [fechaBesoccer, diaDelProximo, hoy],
  );

  const porDefecto = useMemo(() => {
    if (partidos.length === 0) return "";

    /* 30/10/2026: la pantalla es de desplazamientos: abre el próximo partido FUERA; los de casa siguen en el selector. */
    const proximoFuera = partidos.find((item) => porJugar(item) && !item.isHome);

    if (proximoFuera) return proximoFuera.id;

    const proximo = partidos.find(porJugar);

    if (proximo) return proximo.id;

    const conViaje = partidos.filter((item) => store.viajes?.[item.id]);

    return (conViaje[conViaje.length - 1] ?? partidos[partidos.length - 1]).id;
  }, [partidos, store.viajes, porJugar]);

  const elegido = pedido || porDefecto;

  const estrecho = useEstrecho();

  const indiceElegido = partidos.findIndex((item) => item.id === elegido);

  const proximoId = useMemo(() => partidos.find(porJugar)?.id ?? "", [partidos, porJugar]);

  /* El selector enseña las 5 próximas jornadas (y la que se esté mirando); las demás, bajo «Ver todas». */
  const [verTodas, setVerTodas] = useState(false);

  const visibles = useMemo(() => {
    if (verTodas || !proximoId) return partidos;

    const desde = partidos.findIndex((item) => item.id === proximoId);
    const cinco = new Set(partidos.slice(desde, desde + 5).map((item) => item.id));

    if (elegido) cinco.add(elegido);

    return partidos.filter((item) => cinco.has(item.id));
  }, [partidos, proximoId, verTodas, elegido]);

  const partido = useMemo(
    () => partidos.find((item) => item.id === elegido) ?? null,
    [partidos, elegido],
  );

  /* La fila de la hoja: de ahí salen las dimensiones del campo y los enlaces. */
  const jornada = useMemo(() => {
    if (!partido) return null;

    return buscaJornada(jornadas, {
      rival: partido.opponent,
      fecha: partido.date,
    });
  }, [jornadas, partido]);

  /* Lo que dice BeSoccer de este partido: fecha, hora y jornada. */
  const delCalendario = useMemo(
    () =>
      partido
        ? horaDelCalendario(besoccer, {
            fecha: partido.date,
            rival: partido.opponent,
            jornada: Number(partido.competition.match(/^Jornada\s+(\d+)/i)?.[1]) || null,
          })
        : null,
    [besoccer, partido],
  );

  /* ---------------------------- EL VIAJE --------------------------- */

  /*
  | Las medidas del campo según OpenStreetMap (11/11/2026), con la consulta
  | con la que se pidieron: así una respuesta de otro estadio no se cuela.
  */
  const [osm, setOsm] = useState<{ consulta: string; medidas: { largo: number; ancho: number } | null } | null>(null);
  /* Valdebebas → estadio (16/11/2026), con la llave de la ruta: la de otro estadio no se cuela. */
  const [ruta, setRuta] = useState<{ par: string; dato: TrayectoEstadio | null } | null>(null);

  /**
   * El desplazamiento del partido elegido.
   *
   * Se **deriva** en lugar de guardarse al abrir: crear el documento en un
   * efecto llenaría el almacén de viajes vacíos con sólo pasar por la lista de
   * partidos. Existe de verdad en cuanto alguien escribe algo.
   */
  const viaje: Desplazamiento | null = useMemo(() => {
    if (!partido) return null;

    const guardado = store.viajes?.[partido.id];

    /* Los desplazamientos guardados cuando el viaje era un solo día llevan
       `horario` y no `dias`: se convierten al leerlos. */
    if (guardado) return normalizaViaje(guardado);

    /* Con la hora del calendario el viaje abre montado a su hora (antes, a las 20:00 hasta que alguien la tecleaba). */
    const base = viajeVacio(partido.id, {
      rival: partido.opponent,
      jornada: jornada?.jornada || (delCalendario ? String(delCalendario.jornada) : ""),
      rivalId: jornada?.id,
      /* BeSoccer manda en la fecha: la hoja RIVALES ponía el Ibiza el 11 y se jugó el 9. */
      fecha: delCalendario?.fecha || partido.date || "",
      hora: delCalendario?.hora ?? "",
      condicion: partido.isHome ? "local" : "visitante",
      competicion: comoCompeticion(partido.competition),
      /* 16/11/2026: sin distancia no se propone hotel; con ella se rehace abajo. */
      trayecto: null,
    });

    /* La hoja RIVALES trae las dimensiones del campo del rival: es el único
       dato del dossier que ya está escrito en algún sitio. */
    const delRival =
      base.condicion === "visitante"
        ? equipoDelInforme(equiposInforme, partido.opponent) ?? equipoDelInforme(equiposInforme, jornada?.equipo ?? "")
        : null;

    /*
    | 11/11/2026: todo lo que BeSoccer sabe del campo viene relleno —nombre,
    | ciudad, dirección, aforo, medidas y foto— y el escudo del rival. Es una
    | propuesta: se cambia escribiendo encima.
    */
    const escudo = escudoDe(partido.opponent) || delRival?.escudo || "";

    const conCampo = delRival?.estadio
      ? {
          ...base,
          ...(escudo ? { escudo } : {}),
          estadio: {
            ...base.estadio,
            nombre: delRival.estadio,
            ciudad: delRival.ciudad || base.estadio.ciudad,
            direccion: delRival.direccion || base.estadio.direccion,
            ...(delRival.capacidad ? { capacidad: delRival.capacidad } : {}),
            ...(delRival.fotoEstadio ? { foto: { url: delRival.fotoEstadio, pie: delRival.estadio } } : {}),
          },
        }
      : base.condicion === "local" && !base.estadio.nombre.trim()
        ? { ...base, ...(escudo ? { escudo } : {}), estadio: { ...base.estadio, nombre: "Estadio Alfredo Di Stéfano", ciudad: base.estadio.ciudad.trim() || "Madrid" } }
        : { ...base, ...(escudo ? { escudo } : {}) };

    /* Las medidas: la hoja RIVALES manda; si no, BeSoccer; si no, OpenStreetMap. */
    const deBesoccer = leeMedidas(delRival?.tamano);
    const campoOsm = osm && osm.consulta === consultaDeEstadio(conCampo.estadio) ? osm.medidas : null;

    const medidas =
      jornada?.fila?.DIMENSIONES ||
      (deBesoccer ? comoMedidas(deBesoccer) : "") ||
      (campoOsm && base.condicion === "visitante" ? comoMedidas(campoOsm) : "");

    const conDimensiones = medidas
      ? {
          ...conCampo,
          estadio: { ...conCampo.estadio, dimensiones: medidas },
        }
      : conCampo;

    /*
    | 16/11/2026 (jueces): el viaje se propone según lo que se tarda de
    | Valdebebas al estadio —la ruta de OSRM o la memoria del analista; si
    | no, una columna de distancia de la hoja RIVALES, si la tiene—. Cerca, en
    | el día y sin hotel; lejos, la víspera con la llegada al hotel a su hora.
    | Sin distancia, sin hotel. La distancia y el tiempo se quedan escritos.
    */
    const kmHoja = Number(String(jornada?.fila?.DISTANCIA ?? jornada?.fila?.KM ?? "").replace(",", ".").match(/\d+(?:\.\d+)?/)?.[0]) || 0;
    /*
    | 16/11/2026 (jueces): sin ruta ni distancia en la hoja, el tiempo de un
    | viaje anterior al mismo rival (su estadio ya tiene «Tiempo» escrito): así
    | el horario propuesto lleva la «Salida bus» con una base medida y no
    | empieza en «Llegada estadio». Sin ninguna base, la salida no sale.
    */
    const deOtroViaje = (() => {
      for (const otro of Object.values(store.viajes ?? {})) {
        if (!otro || otro.partidoId === partido.id || otro.condicion === "local" || !otro.rival || !mismoEquipo(otro.rival, partido.opponent)) continue;

        const minutos = leeDuracion(String(otro.estadio?.tiempo ?? ""));
        const km = Number(String(otro.estadio?.distancia ?? "").replace(",", ".").match(/\d+(?:\.\d+)?/)?.[0]) || undefined;

        if (minutos && minutos > 0) return { km, minutos };
      }

      return null;
    })();
    /*
    | Y si no hay viaje anterior a ese rival, la media de los viajes fuera de
    | la temporada con tiempo escrito (desde el 17/11/2026, r20, basta uno: el
    | horario de Majadahonda empezaba en la llegada al estadio). Sólo sirve para proponer la
    | salida: no se escribe como distancia ni tiempo del estadio, y no decide
    | hotel (con la media nunca se propone dormir fuera).
    */
    const deLaMedia = (() => {
      if (deOtroViaje) return null;

      const tiempos = Object.values(store.viajes ?? {})
        .filter((otro) => otro && otro.partidoId !== partido.id && otro.condicion !== "local")
        .map((otro) => leeDuracion(String(otro.estadio?.tiempo ?? "")) ?? 0)
        .filter((m) => m > 0);

      if (!tiempos.length) return null;

      const media = Math.round(tiempos.reduce((s, m) => s + m, 0) / tiempos.length);

      /* Por debajo del umbral de dormir fuera (2 h): con una media no se propone hotel. */
      return { minutos: Math.min(media, 115) };
    })();
    const trayecto: TrayectoEstadio | null = trayectoUsable(
      ruta && ruta.par && ruta.par === parAlEstadio(conDimensiones, store.lugares) && ruta.dato
        ? ruta.dato
        : kmHoja > 0
          ? { km: Math.round(kmHoja), minutos: Math.round((kmHoja / 70) * 60) }
          : (deOtroViaje ?? deLaMedia));
    const conRuta = Boolean(ruta && ruta.par && ruta.par === parAlEstadio(conDimensiones, store.lugares) && ruta.dato);
    const esMedia = !conRuta && !(kmHoja > 0) && !deOtroViaje && Boolean(deLaMedia);
    const conDistancia =
      base.condicion === "visitante" && trayecto
        ? (() => {
            const propuesta = diasPorDistancia(conDimensiones, trayecto);

            return {
              ...conDimensiones,
              conHotel: propuesta.conHotel,
              dias: propuesta.dias,
              /* Con la media de la temporada no se escribe nada del estadio: no es su dato. */
              estadio: esMedia
                ? conDimensiones.estadio
                : {
                    ...conDimensiones.estadio,
                    distancia: conDimensiones.estadio.distancia || (trayecto.km ? `${trayecto.km} km` : ""),
                    tiempo: conDimensiones.estadio.tiempo || comoDuracion(trayecto.minutos),
                  },
            };
          })()
        : conDimensiones;

    /* Y la jornada 1 viene montada entera desde los documentos originales. */
    return conSemilla(conDistancia);
  }, [partido, store.viajes, store.lugares, jornada, delCalendario, equiposInforme, escudoDe, osm, ruta]);

  /* La ruta Valdebebas → estadio del viaje propuesto: se pide una vez por estadio (el servidor la cachea). */
  const parRuta = viaje && !store.viajes?.[viaje.partidoId] && viaje.condicion === "visitante" ? parAlEstadio(viaje, store.lugares) : "";

  useEffect(() => {
    if (!parRuta || !viaje) return;

    let cancelado = false;
    const pedido = viaje;

    const reloj = window.setTimeout(() => {
      void pideTrayecto(CITA_AL_ESTADIO, pedido, store.lugares).then((respuesta) => {
        if (cancelado) return;
        setRuta({ par: parRuta, dato: "error" in respuesta ? null : { km: respuesta.km, minutos: respuesta.minutos } });
      });
    }, 800);

    return () => {
      cancelado = true;
      window.clearTimeout(reloj);
    };
    /* Sólo cuando cambia la ruta: el viaje entero cambia al llegar la respuesta. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parRuta]);

  const guardado = Boolean(partido && store.viajes?.[partido.id]);

  /* El campo en OpenStreetMap: se pide una vez por estadio (el servidor lo cachea). */
  const consultaCampo = viaje && viaje.condicion === "visitante" ? consultaDeEstadio(viaje.estadio) : "";

  useEffect(() => {
    if (!consultaCampo) return;

    const corte = new AbortController();

    /* Con espera: mientras se escribe el nombre del estadio no se pregunta letra a letra. */
    const reloj = window.setTimeout(() => {
      void pideMedidasCampo(consultaCampo, corte.signal).then((medidas) => {
        if (!corte.signal.aborted) setOsm({ consulta: consultaCampo, medidas });
      });
    }, 1500);

    return () => {
      window.clearTimeout(reloj);
      corte.abort();
    };
  }, [consultaCampo]);

  const medidasOsm = osm && osm.consulta === consultaCampo ? osm.medidas : null;

  /* Lo que BeSoccer sabe del estadio del rival, para cotejar y rellenar huecos. */
  /*
  | La revisión del horario, una vez por render (12/11/2026): con el nombre
  | del rival según BeSoccer y la hoja, para corregirlo en las citas
  | («Gimnastic» → «Gimnàstic»). La usan el titular, «Cómo va» y la salida.
  */
  const avisosViaje = useMemo(
    () => (viaje ? avisosHorario(viaje, [delCalendario?.rival ?? "", partido?.opponent ?? ""]) : []),
    [viaje, delCalendario, partido],
  );
  const horarioNoCuadra = avisosViaje.some((a) => a.grave);

  const besoccerEstadio = useMemo(() => {
    if (!partido || partido.isHome) return null;

    return equipoDelInforme(equiposInforme, partido.opponent) ?? equipoDelInforme(equiposInforme, jornada?.equipo ?? "");
  }, [partido, equiposInforme, jornada]);

  /*
  | Las medidas del campo y DE DÓNDE SALEN (12/11/2026, expertos): la ficha
  | decía «Viene de la hoja RIVALES» enseñando la medida de BeSoccer. La
  | fuente es la elegida con su botón o, si no, la que coincide con la cifra.
  | Por defecto manda la hoja RIVALES, luego BeSoccer y luego OpenStreetMap.
  */
  const besoccerMedidas = leeMedidas(besoccerEstadio?.tamano);
  const fuentesMedidas = [
    jornada?.fila?.DIMENSIONES ? { de: "Hoja RIVALES", texto: jornada.fila.DIMENSIONES } : null,
    besoccerMedidas ? { de: "BeSoccer", texto: comoMedidas(besoccerMedidas) } : null,
    medidasOsm ? { de: "OSM", texto: comoMedidas(medidasOsm) } : null,
  ].filter((f): f is { de: string; texto: string } => f !== null);
  const mismaMedida = (a: string, b: string) => a.replace(/\s/g, "").toLowerCase() === b.replace(/\s/g, "").toLowerCase();
  const fuenteMedidas = viaje?.estadio.dimensiones.trim()
    ? viaje.estadio.dimensionesFuente?.trim() || fuentesMedidas.find((f) => mismaMedida(f.texto, viaje.estadio.dimensiones))?.de || ""
    : "";

  /*
  | Las medidas por elegir (12/11/2026, expertos): es una tarea, así que va en
  | «Cómo va el viaje» con su botón y no como coletilla del resumen plegado.
  */
  const medidasPorElegir = Boolean(
    viaje &&
      viaje.condicion !== "local" &&
      !viaje.estadio.dimensionesFuente?.trim() &&
      fuentesMedidas.some((f) => !mismaMedida(f.texto, viaje.estadio.dimensiones)),
  );
  /*
  | 12/11/2026 (expertos, tercera vuelta): una sola regla en el aviso, en el
  | resumen y en la diapositiva. Si el viaje ya tiene medidas, el dossier las
  | imprime con su fuente («102 × 67 · BeSoccer»): el aviso dice cuál se usa y
  | ofrece cambiarla, no pide «Elegir». Sólo sin medidas se pide elegir.
  */
  const medidasEnUso = viaje?.estadio.dimensiones.trim() ?? "";
  const comoFuente = (f: { de: string; texto: string }) => `${f.texto} (${f.de === "Hoja RIVALES" ? "hoja RIVALES" : f.de})`;
  const otrasMedidas = fuentesMedidas.filter((f) => !mismaMedida(f.texto, medidasEnUso));
  const tareasMedidas: TareaExtra[] = medidasPorElegir
    ? [
        medidasEnUso
          ? {
              clave: "medidas",
              texto: `Medidas del campo: se usa ${medidasEnUso}${fuenteMedidas ? ` (${fuenteMedidas === "Hoja RIVALES" ? "hoja RIVALES" : fuenteMedidas})` : " (escritas a mano)"}`,
              detalle: otrasMedidas.length ? `también ${otrasMedidas.map(comoFuente).join(" o ")}` : undefined,
              boton: "Cambiar",
              seccion: "medidas",
              corto: "medidas",
            }
          : {
              clave: "medidas",
              texto: "Elegir las medidas del campo",
              detalle: fuentesMedidas.map(comoFuente).join(" o "),
              boton: "Elegir",
              seccion: "medidas",
              corto: "medidas",
            },
      ]
    : [];

  /* Lo que se ve y se exporta: el viaje con la fuente de la medida («102 × 67 · BeSoccer»). */
  const viajeVista =
    viaje && fuenteMedidas && fuenteMedidas !== viaje.estadio.dimensionesFuente
      ? { ...viaje, estadio: { ...viaje.estadio, dimensionesFuente: fuenteMedidas } }
      : viaje;

  /*
  | Lo que queda por revisar al sacar los documentos (12/11/2026): se pregunta
  | antes de exportar con el diálogo de la app, nunca con window.confirm.
  */
  const porRevisar = ((): string[] => {
    if (!viaje) return [];

    const avisos = avisosViaje;
    const lista = avisos.filter((a) => a.grave).map((a) => a.texto);
    const leves = avisos.filter((a) => !a.grave).length;

    if (leves) lista.push(leves === 1 ? "Hay 1 aviso más del horario en «Cómo va el viaje»." : `Hay ${leves} avisos más del horario en «Cómo va el viaje».`);

    if (
      viaje.condicion === "visitante" &&
      viaje.estadio.dimensiones.trim() &&
      !viaje.estadio.dimensionesFuente?.trim() &&
      fuentesMedidas.some((f) => !mismaMedida(f.texto, viaje.estadio.dimensiones))
    ) {
      lista.push(
        `El dossier lleva ${viaje.estadio.dimensiones.trim()}${fuenteMedidas ? ` (${fuenteMedidas})` : ""}; también hay ${fuentesMedidas
          .filter((f) => !mismaMedida(f.texto, viaje.estadio.dimensiones))
          .map((f) => `${f.texto} (${f.de})`)
          .join(" o ")}. Se cambia en «El estadio».`,
      );
    }

    return lista;
  })();

  const muta = useCallback(
    (fn: (actual: Desplazamiento) => Desplazamiento) => {
      if (!partido || !viaje) return;

      setStore((actual) => ({
        ...actual,
        viajes: {
          ...actual.viajes,
          [partido.id]: {
            /* Se normaliza antes de tocarlo: así el primer cambio sobre un
               documento viejo lo deja ya convertido a días. */
            ...fn(
              actual.viajes?.[partido.id]
                ? normalizaViaje(actual.viajes[partido.id])
                : viaje,
            ),
            actualizado: new Date().toISOString(),
          },
        },
      }));
    },
    [partido, setStore, viaje],
  );

  const campo = useCallback(
    <K extends keyof Desplazamiento>(clave: K, valor: Desplazamiento[K]) =>
      muta((actual) => ({ ...actual, [clave]: valor })),
    [muta],
  );

  const estadio = useCallback(
    (parche: Partial<Desplazamiento["estadio"]>) =>
      muta((actual) => ({ ...actual, estadio: { ...actual.estadio, ...parche } })),
    [muta],
  );

  const hotel = useCallback(
    (parche: Partial<Desplazamiento["hotel"]>) =>
      muta((actual) => ({ ...actual, hotel: { ...actual.hotel, ...parche } })),
    [muta],
  );

  /*
  | 16/11/2026 (jueces): «la primera cita no nombra Valdebebas» salía en rojo
  | pequeño dentro de la tarjeta. Ahora es una tarea más de «por completar»,
  | con «Corregir», que le pone el sitio al texto de la cita.
  */
  const salidaViaje = viaje && viaje.condicion !== "local" ? salidaDelViaje(viaje) : null;
  /*
  | 16/11/2026 (jueces, segunda vuelta): las citas sin hora calculada. Salen
  | «por fijar», son la primera tarea de «Cómo va el viaje» y bloquean
  | «Sacar los documentos» («Faltan N horas») hasta que se ponen.
  */
  const citasSinHora = viaje ? citasDelViaje(viaje).filter(({ cita }) => !tieneHora(cita)) : [];
  const irASinHora = () => {
    const primera = citasSinHora[0];
    if (primera) verCita(primera.dia.id, primera.cita.id);
  };
  const tareasExtra: TareaExtra[] = [
    ...(citasSinHora.length
      ? [
          {
            clave: "sin-hora",
            texto: citasSinHora.length === 1 ? "1 cita sin hora" : `${citasSinHora.length} citas sin hora`,
            detalle: citasSinHora.slice(0, 3).map(({ cita }) => cita.texto.trim()).filter(Boolean).join(", "),
            boton: "Poner la hora",
            seccion: "viaje-horario",
            corto: citasSinHora.length === 1 ? "1 hora por fijar" : `${citasSinHora.length} horas por fijar`,
            accion: irASinHora,
          },
        ]
      : []),
    ...tareasMedidas,
    ...(salidaViaje?.corregido
      ? [
          {
            clave: "salida-origen",
            texto: `La primera cita no nombra ${salidaViaje.origen}`,
            detalle: `«${salidaViaje.cita.texto.trim()}» → «${salidaViaje.corregido}»`,
            boton: "Corregir",
            seccion: "viaje-horario",
            corto: `salida sin ${salidaViaje.origen}`,
            accion: () => {
              const { dia, cita, corregido } = salidaViaje;
              muta((actual) => ({
                ...actual,
                dias: actual.dias.map((d) =>
                  d.id === dia.id ? { ...d, citas: d.citas.map((c) => (c.id === cita.id ? { ...c, texto: corregido ?? c.texto } : c)) } : d,
                ),
              }));
            },
          },
        ]
      : []),
  ];

  /** El último partido anterior a éste que ya tenga desplazamiento montado. */
  const anterior = useMemo(() => {
    if (!partido) return null;

    const indice = partidos.findIndex((item) => item.id === partido.id);

    for (let i = indice - 1; i >= 0; i -= 1) {
      if (store.viajes?.[partidos[i].id]) return partidos[i];
    }

    return null;
  }, [partido, partidos, store.viajes]);

  /* ------------------------ COPIAR DE OTRO VIAJE ------------------- */

  /*
  | Cualquier viaje montado sirve de punto de partida, no sólo el anterior:
  | el de la jornada con el mismo horario, el de la ida contra este mismo
  | rival —mismo estadio, mismo hotel—, el de la última vez que se durmió
  | fuera. Se elige cuál y qué se trae.
  */
  const otrosViajes = useMemo(() => {
    if (!partido || !viaje) return [];

    return Object.entries(store.viajes ?? {})
      .filter(([id]) => id !== partido.id)
      .map(([id, guardadoAhi]) => {
        const suyo = normalizaViaje(guardadoAhi);

        const delCalendario = partidos.find((item) => item.id === id);

        return {
          id,
          etiqueta: delCalendario
            ? etiquetaPartido(delCalendario, fechaBesoccer.get(id))
            : `${suyo.rival || "Sin rival"} · ${suyo.fecha || "sin fecha"}`,
          fecha: suyo.fecha,
          dias: suyo.dias.length,
          citas: suyo.dias.reduce((suma, dia) => suma + dia.citas.length, 0),
          mismoRival:
            Boolean(suyo.rivalId && suyo.rivalId === viaje.rivalId) ||
            Boolean(suyo.rival && viaje.rival && mismoEquipo(suyo.rival, viaje.rival)),
        };
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [partido, partidos, store.viajes, viaje, fechaBesoccer]);

  const [copiando, setCopiando] = useState(false);
  const [fuenteCopia, setFuenteCopia] = useState("");
  const [queCopiar, setQueCopiar] = useState<QueCopiar>(COPIA_POR_DEFECTO);

  /* Estadio y hotel sólo se proponen si es el mismo rival: si no, mandarían al
     equipo a la ciudad equivocada. */
  const eligeFuente = (id: string) => {
    const uno = otrosViajes.find((item) => item.id === id);

    setFuenteCopia(id);

    setQueCopiar({
      horario: true,
      rutina: true,
      estadio: Boolean(uno?.mismoRival),
      hotel: Boolean(uno?.mismoRival),
    });
  };

  const abreCopia = () => {
    const propuesta =
      otrosViajes.find((item) => item.mismoRival)?.id ??
      (anterior && otrosViajes.some((item) => item.id === anterior.id)
        ? anterior.id
        : otrosViajes[0]?.id) ??
      "";

    eligeFuente(propuesta);

    setCopiando(true);
  };

  const confirmaCopia = () => {
    if (!partido || !viaje) return;

    const fuente = store.viajes?.[fuenteCopia];

    if (!fuente) return;

    /* Lo de antes, para poder volver atrás desde el aviso. */
    const previo = store.viajes?.[partido.id];
    const id = partido.id;

    /* El horario se reancla a la fecha del partido de destino: sin ella, se
       quedaría con las del de origen, así que no se copia y se dice. */
    const sinFecha = queCopiar.horario && !viaje.fecha;

    muta((actual) => copiaViaje(fuente, actual, queCopiar));

    setCopiando(false);

    if (sinFecha) {
      toast.warning("El horario no se ha copiado", {
        description:
          "Este partido todavía no tiene fecha, y sin ella los días se quedarían con las del otro viaje. Pon la fecha y vuelve a copiar.",
      });
    }

    const partes = [
      queCopiar.horario && "el horario",
      queCopiar.rutina && "la salida y los avisos",
      queCopiar.estadio && "el estadio",
      queCopiar.hotel && "el hotel",
    ].filter(Boolean);

    const de = otrosViajes.find((item) => item.id === fuenteCopia)?.etiqueta ?? "otro viaje";

    toast.success(`Copiado de ${de}: ${partes.join(", ")}`, {
      description: queCopiar.horario
        ? "El día del partido va reanclado a la hora de este partido; los demás días, a su hora."
        : undefined,
      duration: 10000,
      action: {
        label: "Deshacer",
        onClick: () =>
          setStore((actual) => {
            const viajes = { ...actual.viajes };

            if (previo) viajes[id] = previo;
            else delete viajes[id];

            return { ...actual, viajes };
          }),
      },
    });
  };

  /* ------------------ PLAN DE VIAJE POR RIVAL (11/11/2026) ------------------ */

  /*
  | El viaje se guarda como «plan de viaje ante <rival>» y, al volver a jugar
  | contra él —o en su campo—, se propone como punto de partida con lo que
  | pasó la última vez. Vive en el mismo documento (`planes`), así que se
  | guarda con el autoguardado de siempre.
  */
  const plan = useMemo(() => (viaje ? planPara(store.planes, viaje, mismoEquipo) : null), [store.planes, viaje]);
  const planAjeno = plan && partido && plan.partidoId !== partido.id ? plan : null;

  const guardaPlan = () => {
    if (!viaje || !partido) return;

    const clave = clavePlan(viaje);

    if (!clave) {
      toast.error("Pon el nombre del rival para guardar el plan");

      return;
    }

    const id = partido.id;

    setStore((actual) => ({
      ...actual,
      planes: {
        ...(actual.planes ?? {}),
        [clave]: {
          rival: viaje.rival,
          ...(viaje.rivalId ? { rivalId: viaje.rivalId } : {}),
          estadio: viaje.estadio.nombre,
          guardado: new Date().toISOString(),
          partidoId: id,
          viaje: actual.viajes?.[id] ? normalizaViaje(actual.viajes[id]) : viaje,
        },
      },
    }));

    toast.success(`Guardado el plan de viaje ante ${viaje.rival}`, {
      description: "Se propondrá al volver a jugar contra él o en su campo.",
    });
  };

  const usaPlan = () => {
    if (!planAjeno || !partido) return;

    const previo = store.viajes?.[partido.id];
    const id = partido.id;

    muta((actual) => copiaViaje(planAjeno.viaje, actual, { horario: true, rutina: true, estadio: true, hotel: true }));

    toast.success(`Montado desde el plan ante ${planAjeno.rival}`, {
      description: "Horario reanclado a la hora de este partido, con su estadio y su hotel. Revisa lo que haya cambiado.",
      duration: 10000,
      action: {
        label: "Deshacer",
        onClick: () =>
          setStore((actual) => {
            const viajes = { ...actual.viajes };

            if (previo) viajes[id] = previo;
            else delete viajes[id];

            return { ...actual, viajes };
          }),
      },
    });
  };

  /* La foto de un lugar fijo de Madrid, puesta una vez y para todos los viajes. */
  const fotoLugar = (clave: string, imagen: ImagenViaje | undefined) =>
    setStore((actual) => {
      const lugares = { ...(actual.lugares ?? {}) };

      if (imagen) lugares[clave] = imagen;
      else delete lugares[clave];

      return { ...actual, lugares };
    });

  /* ---------------------- HORA Y FECHA DEL PARTIDO ------------------ */

  /*
  | Cambiar la hora del partido mueve el día del partido.
  |
  | Es lo que prometía la pantalla y no hacía: se escribía la hora y el
  | horario se quedaba donde estaba —en un viaje recién abierto, montado para
  | las 20:00—. Se mueve desde la hora a la que ESTÁ montado el día (la cita
  | «Partido»), así que la comida, la charla y el calentamiento quedan a la
  | misma distancia del saque inicial. Los demás días van por reloj.
  */
  const cambiaHora = useCallback(
    (minuto: number | null) => {
      if (!viaje) return;

      const antes = anclaDelHorario(viaje);

      muta((actual) => {
        const ancla = anclaDelHorario(actual);

        const salto = minuto !== null && ancla !== null ? minuto - ancla : 0;

        return {
          ...actual,
          hora: minuto === null ? "" : aHora(minuto),
          dias: salto ? mueveDiaPartido(actual, salto) : actual.dias,
        };
      });

      if (minuto !== null && antes !== null && minuto !== antes) {
        toast.success(
          `El día del partido se mueve ${comoDesfase(minuto - antes)}`,
          {
            description:
              "Todo sigue a la misma distancia del saque inicial. Los demás días no se tocan.",
          },
        );
      }
    },
    [muta, viaje],
  );

  /* Y cambiar la fecha lleva todo el viaje con ella: la víspera sigue siendo la víspera. */
  const cambiaFecha = useCallback(
    (fecha: string) => {
      if (!viaje) return;

      const salto = viaje.fecha && fecha ? diasEntre(viaje.fecha, fecha) : 0;

      muta((actual) => ({
        ...actual,
        fecha,
        dias: mueveFechas(
          actual.dias,
          actual.fecha && fecha ? diasEntre(actual.fecha, fecha) : 0,
        ),
      }));

      if (salto && viaje.dias.length) {
        toast.success(
          `Los ${viaje.dias.length} días del viaje se mueven con el partido (${
            salto > 0 ? "+" : "−"
          }${Math.abs(salto)} ${Math.abs(salto) === 1 ? "día" : "días"})`,
        );
      }
    },
    [muta, viaje],
  );

  /* Lo copiado de un día: aquí arriba para poder pegarlo en otro viaje. */
  const [diaCopiado, setDiaCopiado] = useState<DiaCopiado | null>(null);

  /* ----------------------------- VISTA ----------------------------- */

  const [vista, setVista] = useState<"dossier" | "horario">("dossier");

  const carpeta = `desplazamientos/${partido?.id ?? "suelto"}`;

  /*
  | El titular dice el viaje, no la pantalla (30/10/2026): «Viaje a Cartagena:
  | salida viernes 08:00». La salida es la primera cita del primer día; sin
  | citas, sólo el destino. En casa no hay viaje: el rival y la hora.
  */
  const titular = useMemo(() => {
    if (!viaje) return "Viaje";

    const rival = (viaje.rival || partido?.opponent || "").trim();

    if (viaje.condicion === "local") {
      const dia = viaje.fecha ? diaLargo(viaje.fecha).split(" ")[0].toLowerCase() : "";
      const cuando = [dia, viaje.hora].filter(Boolean).join(" a las ");

      return rival ? `En casa contra ${rival}${cuando ? `: ${cuando}` : ""}` : "Partido en casa";
    }

    /*
    | 12/11/2026 (expertos, tercera vuelta): el titular dice sólo el viaje,
    | «Viaje a Gimnàstic de Tarragona · viernes 13, 21:15». Cómo va (el
    | horario no cuadra, lo que falta) es la chapa de al lado; la salida, el
    | resumen del viaje.
    */
    const partidoCuando = [viaje.fecha ? diaCorto(viaje.fecha).toLowerCase() : "", viaje.hora].filter(Boolean).join(", ");

    /*
    | 17/12/2026 (estilo visual común, jueces de fútbol y marketing): la cifra clave
    | del viaje en el mismo titular: la hora de salida (si ya se sabe) y las citas.
    */
    const salida = salidaDelViaje(viaje);
    const horaSalida = salida && tieneHora(salida.cita) ? aHora(salida.cita.minuto) : "";
    const nCitas = viaje.dias.reduce((n, d) => n + d.citas.length, 0);
    const cifras = [horaSalida ? `salida ${horaSalida}` : "", nCitas ? `${nCitas} ${nCitas === 1 ? "cita" : "citas"}` : ""].filter(Boolean).join(" · ");

    return rival ? `Viaje a ${rival}${partidoCuando ? ` · ${partidoCuando}` : ""}${cifras ? ` · ${cifras}` : ""}` : "Desplazamiento de Partido";
  }, [viaje, partido]);

  /* La chapa del estado, con los mismos recuentos que «Cómo va el viaje». */
  const nExtras = tareasExtra.length;
  const recuento = useMemo(() => {
    if (!viaje) return null;

    const tareas = tareasDe(viaje, pendientesDe(viaje, avisosViaje));

    return {
      errores: avisosViaje.filter((a) => a.grave).length,
      avisos: avisosViaje.filter((a) => !a.grave).length,
      porCompletar: tareas.length + nExtras,
    };
  }, [viaje, avisosViaje, nExtras]);

  /* El botón de sacar: con errores, «Sacar igualmente» y el porqué (quinta vuelta). */
  /* 16/11/2026: con horas sin resolver no se saca nada: el botón dice cuántas faltan y lleva a la primera. */
  const faltanHoras = citasSinHora.length;
  const rotuloSacar = faltanHoras
    ? faltanHoras === 1
      ? "Falta 1 hora"
      : `Faltan ${faltanHoras} horas`
    : horarioNoCuadra
      ? "Sacar igualmente"
      : "Sacar los documentos";
  const motivoSacar = faltanHoras
    ? `${faltanHoras === 1 ? "Hay una cita" : `Hay ${faltanHoras} citas`} sin hora: ponla${faltanHoras === 1 ? "" : "s"} antes de sacar los documentos.`
    : horarioNoCuadra && recuento
      ? `El horario tiene ${plural(recuento.errores, "error", "errores")}; se puede sacar igual, pero saldrá así.`
      : "";
  const pulsaSacar = () => (faltanHoras ? irASinHora() : setExportando(true));

  /* Los arreglos que no piden decidir nada, juntos (12/11/2026, expertos). */
  const seguros = useMemo(() => (viaje ? arreglosSeguros(viaje, avisosViaje) : { n: 0, que: [], dias: [] }), [viaje, avisosViaje]);

  /* En casa no hay viaje (30/10/2026): sin hotel, sin «Sale de» y la ruta del autobús plegada con los datos del estadio. */
  const enCasa = viaje?.condicion === "local";

  /* Las secciones abiertas en el móvil; ir a una desde «Cómo va» la abre. */
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({});
  const conmuta = (id: string) => setAbiertas((a) => ({ ...a, [id]: !a[id] }));
  const abreYVe = (id: string) => {
    /* Lo que vive en «Más datos» (16/11/2026) abre también ese bloque. */
    const enMas = id.startsWith("faltan-") || id === "viaje-valoracion" || id === "viaje-faltan";
    setAbiertas((a) => ({ ...a, [id]: true, ...(enMas ? { "mas-datos": true } : {}) }));
    window.setTimeout(() => {
      /* Lo que estaba tras «Añadir datos» también se abre: la tarea lleva al campo que falta. */
      document.querySelectorAll<HTMLDetailsElement>(`#${id} details[data-anadir]`).forEach((d) => {
        d.open = true;
      });
      irA(id);
    }, 50);
  };

  /*
  | Los botones de «Revisa el horario» (12/11/2026, expertos). «Ver» abre el
  | horario (también en el móvil), su día y centra la cita; los arreglos los
  | pulsa el analista y todos se pueden deshacer desde el aviso.
  */
  const [enfoque, setEnfoque] = useState<{ diaId: string; citaId: string; n: number } | null>(null);

  const verCita = (diaId: string, citaId: string) => {
    setAbiertas((a) => ({ ...a, "viaje-horario": true }));
    setEnfoque((previo) => ({ diaId, citaId, n: (previo?.n ?? 0) + 1 }));
  };

  const arreglaAviso = (aviso: AvisoHorario, cual: "arreglo" | "otroArreglo" = "arreglo") => {
    const arreglo = aviso[cual];

    if (!arreglo || !viaje) return;

    const previos = viaje.dias;

    muta((actual) => ({ ...actual, dias: arreglo.dias(actual) }));

    toast.success(arreglo.hecho, {
      duration: 10000,
      action: { label: "Deshacer", onClick: () => campo("dias", previos) },
    });
  };

  /* Todos los arreglos seguros de una vez, con un solo «Deshacer». */
  const aplicaSeguros = () => {
    if (!viaje || seguros.n === 0) return;

    const previos = viaje.dias;
    const n = seguros.n;

    muta((actual) => ({ ...actual, dias: arreglosSeguros(actual, avisosViaje).dias }));

    toast.success(`Aplicados ${n} arreglos`, {
      description: seguros.que.join(" · "),
      duration: 10000,
      action: { label: "Deshacer", onClick: () => campo("dias", previos) },
    });
  };

  const corrigeTexto = (linea: LineaAviso) => {
    const corregido = linea.corregido;

    if (!corregido || !viaje) return;

    const antes = viaje.dias.find((d) => d.id === linea.diaId)?.citas.find((c) => c.id === linea.citaId)?.texto ?? "";

    const pon = (texto: string) =>
      muta((actual) => ({
        ...actual,
        dias: actual.dias.map((d) =>
          d.id !== linea.diaId ? d : { ...d, citas: d.citas.map((c) => (c.id === linea.citaId ? { ...c, texto } : c)) },
        ),
      }));

    pon(corregido);

    toast.success(`Corregido: «${corregido}»`, {
      duration: 10000,
      action: { label: "Deshacer", onClick: () => pon(antes) },
    });
  };

  /*
  | «DATOS QUE FALTAN» (11/11/2026, revisión de los expertos): lo vacío del
  | estadio (dirección, distancia, planos) y el hotel sin nada escrito van
  | juntos en un acordeón, en vez de ocupar dos tarjetas medio vacías. La
  | decisión se toma al abrir el viaje y no cambia al escribir —si cambiara a
  | la primera letra, el campo se montaría en otro sitio y perdería el foco—;
  | se rehace al cambiar de partido o al llegar el guardado.
  */
  const estadioExtrasVacio = Boolean(
    viaje &&
      ![viaje.estadio.direccion, viaje.estadio.distancia, viaje.estadio.tiempo, viaje.estadio.enlace].some((x) => x.trim()) &&
      !viaje.estadio.plano?.url &&
      !viaje.estadio.ruta?.url,
  );
  const hotelVacio = Boolean(
    viaje &&
      ![viaje.hotel.nombre, viaje.hotel.direccion, viaje.hotel.telefono, viaje.hotel.entrada, viaje.hotel.distancia, viaje.hotel.tiempo, viaje.hotel.enlace].some((x) => x.trim()) &&
      !viaje.hotel.foto?.url &&
      !viaje.hotel.ruta?.url,
  );
  const claveFaltan = `${viaje?.partidoId ?? ""}|${status === "loading" ? "leyendo" : "listo"}`;
  const [faltan, setFaltan] = useState<{ clave: string; estadio: boolean; hotel: boolean } | null>(null);

  /* Estado ajustado durante el render, el patrón de React para «rehacer al cambiar la clave». */
  if (faltan?.clave !== claveFaltan) {
    setFaltan({ clave: claveFaltan, estadio: !enCasa && estadioExtrasVacio, hotel: !enCasa && hotelVacio });
  }

  const estadioEnFaltan = Boolean(faltan?.estadio);
  const hotelEnFaltan = Boolean(faltan?.hotel && viaje?.conHotel && !enCasa);

  /* Adónde lleva cada tarea de «Cómo va el viaje»: al campo que falta, esté donde esté. */
  const irATarea = (seccion: string) => {
    if (seccion === "medidas") return abreYVe("viaje-estadio");
    if (seccion === "viaje-estadio" && estadioEnFaltan && viaje?.estadio.nombre.trim()) return abreYVe("faltan-estadio");
    if (seccion === "viaje-hotel" && hotelEnFaltan) return abreYVe("faltan-hotel");

    abreYVe(seccion);
  };

  /*
  | «Poner» lleva al CAMPO que falta, no a la sección (12/11/2026, quinta
  | vuelta): abre su bloque (o «Datos que faltan»), busca el rótulo del campo
  | y lo enfoca. Si no lo encuentra, se queda en la sección.
  */
  const irACampo = (p: Pendiente) => {
    irATarea(p.seccion);

    const etiqueta = p.etiqueta;
    if (!etiqueta) return;

    window.setTimeout(() => {
      const zonas = [p.seccion, p.seccion === "viaje-estadio" ? "faltan-estadio" : p.seccion === "viaje-hotel" ? "faltan-hotel" : ""]
        .map((id) => (id ? document.getElementById(id) : null))
        .filter((z): z is HTMLElement => z !== null);

      for (const zona of zonas) {
        const rotulo = [...zona.querySelectorAll<HTMLElement>("span, p, label, div")].find(
          (el) => el.childElementCount === 0 && el.textContent?.trim().toLowerCase() === etiqueta.toLowerCase(),
        );

        if (!rotulo) continue;

        const caja = rotulo.closest("label") ?? rotulo.parentElement ?? rotulo;
        caja.scrollIntoView({ behavior: "smooth", block: "center" });
        caja.querySelector<HTMLElement>("input, textarea, select, button")?.focus({ preventScroll: true });
        return;
      }
    }, 140);
  };

  /* «Cómo va el viaje», plegado bajo su titular; la chapa de la cabecera lo abre (quinta vuelta). */
  /* 17/11/2026 (r20, jueces): plegado de entrada salvo que haya un error; los
     pendientes ya se nombran en el titular y no parece a medio hacer. */
  const [estadoElegido, setEstadoAbierto] = useState<boolean | null>(null);
  /*
  | 20/11/2026 (jueces): lo que falta por rellenar es trabajo del administrador
  | (quien monta el viaje). Para él, «Cómo va el viaje» abre ya desplegado con
  | lo que falta; el resto del cuerpo técnico sólo lo ve si hay errores o
  | avisos del horario. Lo que no tiene dato no se nombra.
  */
  const { admin } = useAdmin();
  /* 14/12/2026 (jueces de marketing): el microciclo de la semana del partido, si es la semana en curso. */
  const { semana: semanaHoy } = useSemanaDeHoy();
  /* 14/12/2026 (2.ª vuelta, marketing): el tiempo de viaje que falta, escrito en línea bajo la línea del día; se aplica al pulsar «Poner» o Intro. */
  const [tiempoEnLinea, setTiempoEnLinea] = useState("");
  /* 17/12/2026 (estilo visual común): «Sus goles en vídeo» va en el menú «Ir a ▾»; el pop-up vive aquí, fuera del menú, para que no se cierre con él. */
  const [golesEnVideo, setGolesEnVideo] = useState(false);
  const cierraGolesEnVideo = useCallback(() => setGolesEnVideo(false), [setGolesEnVideo]);
  /*
  | 14/12/2026 (2.ª vuelta, marketing): «Cómo va a quedar» abre a todo el ancho,
  | encima del editor (a media columna la hoja no se leía). «Al lado del
  | editor» vuelve a la vista de dos columnas con el documento fijo (12/11).
  */
  const [vistaAlLado, setVistaAlLado] = useState(false);
  const conEstado = admin === true || Boolean(recuento && (recuento.errores > 0 || recuento.avisos > 0));
  /* 20/11/2026 (ronda 5): lo por completar ya no abre la lista ni al administrador: es una pastilla «N datos por poner». */
  const estadoAbierto = estadoElegido ?? Boolean(recuento && recuento.errores > 0);
  const abreEstado = () => {
    setEstadoAbierto(true);
    window.setTimeout(() => irA("viaje-estado"), 30);
  };


  /*
  | Los campos de más del estadio y los del hotel: se pintan en su tarjeta o en
  | «Datos que faltan». 12/11/2026 (expertos): los vacíos, tras «Añadir datos»;
  | las imágenes puestas, a la misma altura, y las que faltan, en un botón.
  | `plegar = false` dentro de «Datos que faltan», que ya va plegado.
  */
  const claveCampos = `${viaje?.partidoId ?? ""}-${status === "loading" ? "leyendo" : "listo"}`;

  const camposEstadioExtra = (plegar = true, conAforo = false) => {
    if (!viaje || !partido) return null;

    const imagen = (
      clave: "foto" | "plano" | "ruta",
      etiqueta: string,
      ayuda: string,
    ) => ({
      clave,
      tiene: Boolean(viaje.estadio[clave]?.url),
      nodo: (compacto: boolean) => (
        <CampoImagen
          etiqueta={etiqueta}
          ayuda={ayuda}
          carpeta={carpeta}
          imagen={viaje.estadio[clave]}
          onCambio={(nueva) => estadio({ [clave]: nueva })}
          compacto={compacto}
        />
      ),
    });

    return (
      <>
        <div className="mt-3">
          <CamposOpcionales
            key={`estadio-${claveCampos}`}
            plegar={plegar}
            campos={[
              {
                clave: "direccion",
                rotulo: "Dirección",
                vacio: !viaje.estadio.direccion.trim(),
                nodo: <Field label="Dirección" value={viaje.estadio.direccion} onChange={(valor) => estadio({ direccion: valor })} placeholder="Calle, número y ciudad" />,
              },
              ...(conAforo
                ? [
                    {
                      clave: "aforo",
                      rotulo: "Aforo",
                      vacio: !(viaje.estadio.capacidad ?? "").trim(),
                      nodo: (
                        <Field
                          label="Aforo"
                          value={viaje.estadio.capacidad ?? ""}
                          onChange={(valor) => estadio({ capacidad: valor })}
                          placeholder="Espectadores"
                          hint={besoccerEstadio?.capacidad && besoccerEstadio.capacidad === viaje.estadio.capacidad ? "Viene de BeSoccer." : undefined}
                        />
                      ),
                    },
                  ]
                : []),
              {
                clave: "distancia",
                rotulo: "Distancia",
                vacio: !viaje.estadio.distancia.trim(),
                nodo: <Field label="Distancia" value={viaje.estadio.distancia} onChange={(valor) => estadio({ distancia: valor })} placeholder="Kilómetros" />,
              },
              {
                clave: "tiempo",
                rotulo: "Tiempo de viaje",
                vacio: !viaje.estadio.tiempo.trim(),
                nodo: <Field label="Tiempo de viaje" value={viaje.estadio.tiempo} onChange={(valor) => estadio({ tiempo: valor })} placeholder="Horas y minutos" />,
              },
              {
                clave: "enlace",
                rotulo: "Enlace del mapa",
                vacio: !viaje.estadio.enlace.trim(),
                nodo: <Field label="Enlace del mapa" value={viaje.estadio.enlace} onChange={(valor) => estadio({ enlace: valor })} placeholder="https://maps.app.goo.gl/…" />,
              },
            ]}
          />
        </div>

        {/* La ruta abierta en Google Maps: de ahí salen la distancia, el tiempo y la captura (19/10/2026). */}
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <EnlaceRuta
            desde={viaje.origen || "Ciudad Real Madrid, Valdebebas"}
            hasta={viaje.estadio.direccion || [viaje.estadio.nombre, viaje.estadio.ciudad || equipoDelInforme(equiposInforme, viaje.rival || partido.opponent)?.nombre || viaje.rival || partido.opponent].filter(Boolean).join(", ")}
            rotulo={`Ruta ${viaje.origen || "Valdebebas"} · estadio en Google Maps`}
          />

          {viaje.estadio.enlace.trim() && /^https?:\/\//i.test(viaje.estadio.enlace.trim()) && (
            <a href={viaje.estadio.enlace.trim()} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-[#C8A96B] hover:underline">
              <Landmark size={12} /> Abrir el mapa del estadio
            </a>
          )}
        </div>

        {/* La foto del estadio (11/11/2026): la de BeSoccer por defecto; es la del destino del bus. */}
        <RejillaImagenes
          imagenes={[
            imagen("foto", "Foto del estadio", "Sale en «El viaje» y, sin plano, en «El estadio»"),
            imagen("plano", "Plano del estadio", "Pie: «Nombre del estadio · acceso autobús»"),
            imagen("ruta", "Ruta del autobús", "Pie: «Valdebebas · ciudad del estadio, kilómetros»"),
          ]}
        />
      </>
    );
  };

  const camposHotel = (plegar = true) => {
    if (!viaje) return null;

    const opcional = (clave: "telefono" | "entrada" | "distancia" | "tiempo" | "enlace", rotulo: string, placeholder: string) => ({
      clave,
      rotulo,
      vacio: !viaje.hotel[clave].trim(),
      nodo: <Field label={rotulo} value={viaje.hotel[clave]} onChange={(valor) => hotel({ [clave]: valor })} placeholder={placeholder} />,
    });

    return (
      <>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <Field label="Nombre" value={viaje.hotel.nombre} onChange={(valor) => hotel({ nombre: valor })} placeholder="Nombre del hotel" />
          <Field label="Dirección" value={viaje.hotel.direccion} onChange={(valor) => hotel({ direccion: valor })} placeholder="Calle, número y ciudad" />
        </div>

        <div className="mt-3">
          <CamposOpcionales
            key={`hotel-${claveCampos}`}
            plegar={plegar}
            campos={[
              opcional("telefono", "Teléfono", "Teléfono de recepción"),
              opcional("entrada", "Entrada", "Día y hora de entrada"),
              opcional("distancia", "Distancia al campo", "Kilómetros al estadio"),
              opcional("tiempo", "Tiempo al campo", "Minutos al estadio"),
              opcional("enlace", "Enlace de la reserva", "https://…"),
            ]}
          />
        </div>

        <div className="mt-2">
          <EnlaceRuta
            desde={viaje.hotel.direccion || viaje.hotel.nombre}
            hasta={viaje.estadio.direccion || [viaje.estadio.nombre, viaje.estadio.ciudad].filter(Boolean).join(", ")}
            rotulo="Ruta hotel · estadio en Google Maps"
          />
        </div>

        <RejillaImagenes
          columnas="sm:grid-cols-2"
          imagenes={[
            {
              clave: "foto",
              tiene: Boolean(viaje.hotel.foto?.url),
              nodo: (compacto) => (
                <CampoImagen
                  etiqueta="Foto del hotel"
                  ayuda="Pie: «Nombre del hotel»"
                  pista="Una foto del hotel (la fachada o la entrada). La captura del mapa va en «Ruta hotel · estadio»."
                  carpeta={carpeta}
                  imagen={viaje.hotel.foto}
                  onCambio={(nueva) => hotel({ foto: nueva })}
                  compacto={compacto}
                />
              ),
            },
            {
              clave: "ruta",
              tiene: Boolean(viaje.hotel.ruta?.url),
              nodo: (compacto) => (
                <CampoImagen
                  etiqueta="Ruta hotel · estadio"
                  ayuda="Pie: «Hotel · estadio, minutos»"
                  carpeta={carpeta}
                  imagen={viaje.hotel.ruta}
                  onCambio={(nueva) => hotel({ ruta: nueva })}
                  compacto={compacto}
                />
              ),
            },
          ]}
        />
      </>
    );
  };

  /*
  | ================= EL VIAJE DE UN VISTAZO =================
  | 10/11/2026: salida, partido, hotel y horario antes del formulario. Lo que
  | no está escrito no se nombra. 12/11/2026 (expertos): van dentro de «Cómo
  | va el viaje», lo primero de la página, y con el horario en rojo la salida
  | lleva «revisar».
  */
  const datosViaje = ((): DatoViaje[] => {
    if (!viaje) return [];

    const dias = [...viaje.dias].filter((d) => d.fecha).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const salida = salidaDelViaje(viaje);
    const citas = dias.reduce((n, d) => n + d.citas.length, 0);
    /*
    | 16/11/2026 (jueces): la tarjeta queda limpia. Si la primera cita no
    | nombra el sitio de «Sale de», lo dice «Cómo va el viaje» con «Corregir».
    */
    const datos: (DatoViaje | null)[] = [
      !enCasa && salida
        ? {
            que: "Salida",
            valor: `${diaLargo(salida.dia.fecha).split(" ")[0].toLowerCase()} ${tieneHora(salida.cita) ? aHora(salida.cita.minuto) : "· hora por fijar"}${viaje.origen ? ` · desde ${viaje.origen}` : ""}`,
          }
        : null,
      viaje.fecha
        ? { que: "Partido", valor: `${diaLargo(viaje.fecha).toLowerCase()}${viaje.hora ? ` · ${viaje.hora}` : ""}${viaje.estadio.nombre ? ` · ${viaje.estadio.nombre}` : ""}` }
        : null,
      !enCasa && viaje.conHotel && viaje.hotel.nombre.trim()
        ? { que: "Hotel", valor: [viaje.hotel.nombre, viaje.hotel.entrada].filter((x) => x.trim()).join(" · ") }
        : null,
      /* 11/11/2026: las horas de cada día (de la primera a la última cita), para leerlo sin bajar.
         27/12/2026 (jueces de fútbol): con un solo día, la línea del día de debajo ya lo dice cita a cita; «Horario propuesto» como texto aparte, fuera. */
      citas > 0 && dias.filter((d) => d.citas.some(tieneHora)).length > 1
        ? {
            que: guardado ? "Horario" : "Horario propuesto",
            valor:
              dias
                /* 16/11/2026: el tramo de cada día sólo con las citas que tienen hora (las otras van «por fijar» en «Cómo va el viaje»). */
                .filter((d) => d.citas.some(tieneHora))
                .map((d) => {
                  const orden = d.citas.filter(tieneHora).sort((a, b) => a.minuto - b.minuto);
                  const dia = diaLargo(d.fecha).split(" ")[0].toLowerCase();
                  const desde = aHora(orden[0].minuto);
                  const ultimo = orden[orden.length - 1].minuto;
                  const hasta = aHora(ultimo);
                  /* Pasada la medianoche se dice el día real: «viernes 09:30 – sáb 14 03:15». */
                  if (esDiaSiguiente(ultimo)) return `${dia} ${desde} – ${diaSiguienteCorto(d.fecha).toLowerCase()} ${hasta}`;
                  return `${dia} ${desde}${hasta !== desde ? `–${hasta}` : ""}`;
                })
                .join(" · ") + ` · ${citas} ${citas === 1 ? "cita" : "citas"}`,
          }
        : null,
    ];

    return datos.filter((d): d is DatoViaje => d !== null);
  })();

  /* La vista previa a pantalla completa, con zoom (12/11/2026): en el móvil la miniatura no se lee. */
  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  /* El diálogo de «Sacar los documentos» (12/11/2026): uno solo, desde la cabecera o el botón fijo del móvil. */
  const [exportando, setExportando] = useState(false);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    if (!pantallaCompleta) return;

    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setPantallaCompleta(false);
    };

    window.addEventListener("keydown", alPulsar);

    return () => window.removeEventListener("keydown", alPulsar);
  }, [pantallaCompleta]);

  /* Lo que se ve en la vista previa: el dossier o las hojas del horario. */
  /*
  | El mismo viaje para contar, dibujar y exportar (12/11/2026): la cuenta de
  | diapositivas salía del viaje sin la fuente de la medida y el dibujo, de
  | `viajeVista`; si algún día difieren, la vista previa cortaría la última.
  */
  const enVista = viajeVista ?? viaje;
  const nDiapositivas = enVista ? titulosDossier(enVista).length : 0;
  const rotuloDossier = `Dossier · ${nDiapositivas} ${nDiapositivas === 1 ? "diapositiva" : "diapositivas"}`;
  const rotuloHorario = viaje ? `Horario · ${viaje.dias.length} ${viaje.dias.length === 1 ? "hoja A4" : "hojas A4"}` : "Horario";

  const documentoVista = enVista
    ? vista === "dossier"
      ? (
          <Escalado ancho={DOSSIER_W} alto={(DOSSIER_H + 26) * nDiapositivas}>
            <DossierViaje viaje={enVista} lugares={store.lugares} />
          </Escalado>
        )
      : (
          <Escalado ancho={HOJA_W} alto={(HOJA_H + 26) * Math.max(1, enVista.dias.length)}>
            <HojasHorario viaje={enVista} />
          </Escalado>
        )
    : null;

  return (
    <main
      className={`min-h-screen overflow-x-clip bg-[#0B0F14] text-white`}
      style={
        {
          "--fuente-viaje": barlowCondensed.style.fontFamily,
        } as React.CSSProperties
      }
    >
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          <div className="min-w-0 px-4 pb-24 pt-6 sm:px-6 sm:pb-6 lg:px-10">
            <AbpHeader
              area="RMCF Castilla · Operativa · Desplazamiento"
              title={titular}
              /* 12/11/2026 (expertos): el estado, en una chapa bajo el titular; lleva a «Cómo va el viaje». */
              lead={partido && viaje && recuento ? <ChapaEstado {...recuento} onPulsa={abreEstado} /> : undefined}
              /* 30/10/2026: el párrafo de entrada pasa a la ayuda («?», lib/ayuda/paginas.ts);
                 delante, el titular y el botón de vista previa y exportar. */
              aside={
                <div className="flex flex-wrap items-center gap-2">
                  {/* 11/11/2026: un solo estado. Con el viaje aún propuesto, la cabecera no
                      dice «Guardado 19:25» (era la hora de otro viaje del almacén). */}
                  {viaje && !guardado && status === "saved" && !localOnly ? (
                    /* 16/11/2026 (jueces): una palabra; la explicación, en la ayuda emergente. */
                    /* 20/11/2026 (jueces): «Propuesta · aún sin guardar» confundía en una pantalla de consulta; se dice de dónde sale. */
                    <span className="cursor-help text-[12px] text-white/55" title="Es el horario que propone la pantalla a partir de la hora del partido: se guarda en cuanto cambies algo. Se pueden sacar los documentos tal cual">
                      Horario tipo por la hora del partido
                    </span>
                  ) : (
                    <SaveState
                      status={status}
                      localOnly={localOnly}
                      savedAt={lastSavedAt}
                    />
                  )}
                  {/*
                  | 12/11/2026 (expertos): sacar los documentos es la acción principal,
                  | también en el móvil, y está UNA vez: abre el panel de exportar en
                  | un diálogo (antes había además una tarjeta bajo la vista previa).
                  */}
                  {/*
                  | 12/11/2026 (quinta vuelta): con errores en el horario, el botón
                  | no dice lo mismo que sin ellos: «Sacar igualmente», con el
                  | motivo en el propio botón; se puede sacar, y el diálogo lista
                  | lo que queda.
                  */}
                  {viaje && (
                    <>
                      <Button tone="primary" icon={Download} onClick={pulsaSacar} title={motivoSacar || undefined}>
                        {rotuloSacar}
                      </Button>
                      {/* Desde xl la vista previa ya está a la vista, a la derecha: el botón sobra. */}
                      <span className="contents xl:hidden">
                        <Button icon={Eye} onClick={() => irA("viaje-vista")}>
                          Vista previa
                        </Button>
                      </span>
                    </>
                  )}
                </div>
              }
            />

            {/* ===================== PARTIDO ===================== */}

            {/* 02/12/2026: a 1024 px la columna de botones se comía el desplegable del partido (26 px); con un mínimo, baja de línea si no cabe. */}
            <div className="viaje-form mt-6 grid min-w-0 gap-3 xl:grid-cols-[minmax(16rem,1fr)_auto]">
              <div className="block min-w-0">
                <span id="etiqueta-partido" className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-white/40">
                  Partido
                </span>

                <span className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Partido anterior"
                  disabled={indiceElegido <= 0}
                  onClick={() => setPedido(partidos[indiceElegido - 1]?.id ?? elegido)}
                  className="shrink-0 rounded-xl border border-white/10 px-2.5 py-2 text-white/60 transition hover:text-white disabled:opacity-30"
                >
                  <ChevronLeft size={16} />
                </button>

                <select
                  aria-labelledby="etiqueta-partido"
                  value={elegido}
                  onChange={(evento) => {
                    if (evento.target.value === "__todas") setVerTodas(true);
                    else setPedido(evento.target.value);
                  }}
                  className="w-full min-w-0 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                >
                  {partidos.length === 0 && (
                    <option value="">
                      {cargando ? "Leyendo el calendario…" : "Elige partido"}
                    </option>
                  )}

                  {visibles.map((item) => (
                    <option key={item.id} value={item.id} className="bg-[#11161C]">
                      {etiquetaPartido(item, fechaBesoccer.get(item.id), estrecho)}
                      {store.viajes?.[item.id] ? " ✓" : ""}
                      {item.id === proximoId && !estrecho ? " · próximo" : ""}
                    </option>
                  ))}

                  {!verTodas && visibles.length < partidos.length && (
                    <option value="__todas" className="bg-[#11161C]">
                      Ver todas las jornadas…
                    </option>
                  )}
                </select>

                <button
                  type="button"
                  aria-label="Partido siguiente"
                  disabled={indiceElegido < 0 || indiceElegido >= partidos.length - 1}
                  onClick={() => setPedido(partidos[indiceElegido + 1]?.id ?? elegido)}
                  className="shrink-0 rounded-xl border border-white/10 px-2.5 py-2 text-white/60 transition hover:text-white disabled:opacity-30"
                >
                  <ChevronRight size={16} />
                </button>

                {porDefecto && porDefecto !== elegido && (
                  <button
                    type="button"
                    onClick={() => setPedido(porDefecto)}
                    className="shrink-0 rounded-xl border border-[#C8A96B]/40 px-3 py-2 text-xs text-[#C8A96B] transition hover:bg-[#C8A96B]/10"
                  >
                    {partidos.find((item) => item.id === porDefecto)?.isHome ? "Próximo" : "Próximo fuera"}
                  </button>
                )}
                </span>
              </div>

              {/* 12/11/2026 (quinta vuelta): en el móvil, los tres en una sola fila que se desliza de lado; ninguno suelto en otra línea. */}
              <div className="grid min-w-0 grid-cols-2 items-end gap-2 sm:flex sm:flex-wrap [&>*]:min-w-0 max-sm:[&_button]:w-full">
                {viaje && otrosViajes.length > 0 && (
                  <Button
                    icon={Copy}
                    onClick={abreCopia}
                    title="Traer el horario, los avisos, el estadio o el hotel de cualquier otro viaje ya montado"
                  >
                    Copiar de otro viaje
                  </Button>
                )}

                {/*
                | 17/12/2026 (estilo visual común, jueces de fútbol y marketing): la fila de
                | nueve botones (plan, micro, convocatoria, informe, ABP, goles, duelos y
                | «Más del rival») pasa a UN `Desplegable` «Ir a ▾», con el rival de este
                | viaje ya elegido. Están todos los enlaces de antes; sólo cambia la forma.
                */}
                {partido && (
                  <Desplegable
                    etiqueta="Ir a: este partido y su rival en el resto de la plataforma"
                    boton={
                      <>
                        Ir a <ChevronDown size={14} aria-hidden />
                      </>
                    }
                    ancho={290}
                  >
                    {(cierra) => {
                      const equipoRival = jornada?.equipo || partido.opponent;
                      const esta = Boolean(semanaHoy && semanaHoy.dias.some((d) => d.fecha === partido.date));
                      const conFecha = /^\d{4}-\d{2}-\d{2}$/.test(partido.date);
                      return (
                        <nav aria-label="Este partido en el resto de la plataforma" className="grid gap-0.5">
                          <span className="px-2.5 pb-1 pt-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Nuestra semana</span>
                          {/* El plan de partido es del cuerpo técnico: los jugadores no lo ven (18/11/2026). */}
                          {!esJugador && (
                            <Link href={enlacePlanDePartido(jornada)} className={ITEM_MENU} onClick={cierra}>
                              <ClipboardList size={14} className={ICONO_MENU} aria-hidden /> Plan de partido
                            </Link>
                          )}
                          {!esJugador && esta && semanaHoy ? (
                            <Link href={`/microcycles?micro=${semanaHoy.micro}`} className={ITEM_MENU} onClick={cierra}>
                              <CalendarRange size={14} className={ICONO_MENU} aria-hidden /> {`Micro ${semanaHoy.etiqueta} · la semana`}
                            </Link>
                          ) : null}
                          {/* 14/12/2026 (2.ª vuelta, marketing): la convocatoria del partido; sólo con el partido de esta semana. */}
                          {!esJugador && esta ? (
                            <Link href="/pizarra" className={ITEM_MENU} onClick={cierra}>
                              <Users size={14} className={ICONO_MENU} aria-hidden /> Convocatoria
                            </Link>
                          ) : null}
                          {/* 10/12/2026 (jueces de marketing): el calendario del mes del partido y la sesión de la víspera (MD-1). */}
                          {conFecha ? (
                            <>
                              <Link href={`/calendar_general?mes=${partido.date.slice(0, 7)}`} className={ITEM_MENU} onClick={cierra}>
                                <CalendarRange size={14} className={ICONO_MENU} aria-hidden /> Calendario del mes
                              </Link>
                              <Link href={`/jugadores-sesion?fecha=${new Date(Date.parse(`${partido.date}T12:00:00Z`) - 86400000).toISOString().slice(0, 10)}`} className={ITEM_MENU} onClick={cierra}>
                                <Users size={14} className={ICONO_MENU} aria-hidden /> Sesión del MD-1
                              </Link>
                            </>
                          ) : null}
                          <span className="mt-1 border-t border-white/10 px-2.5 pb-1 pt-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">{rivalCorto(equipoRival)}</span>
                          <Link href={jornada ? enlaceAnalisisRival(jornada) : `/rivals?equipo=${encodeURIComponent(partido.opponent)}`} className={ITEM_MENU} onClick={cierra}>
                            <Binoculars size={14} className={ICONO_MENU} aria-hidden /> Informe del rival
                          </Link>
                          {/* 20/11/2026 (marketing, ronda 5): su ABP y el análisis de sus goles, a un toque y con el rival ya elegido. */}
                          <Link href={`/scout-rival-abp?equipo=${encodeURIComponent(equipoRival)}`} className={ITEM_MENU} onClick={cierra}>
                            <Goal size={14} className={ICONO_MENU} aria-hidden /> Su balón parado
                          </Link>
                          <span onClickCapture={cierra} className="contents">
                            <EnlaceComoSonSusGoles equipo={equipoRival} texto="Análisis de sus goles" className={ITEM_MENU} />
                          </span>
                          {/* 18/11/2026: sus goles, en el pop-up de la portada (sin salir del viaje). El pop-up vive en la página: el menú se cierra al abrirlo. */}
                          <button
                            type="button"
                            className={ITEM_MENU}
                            aria-haspopup="dialog"
                            onClick={() => {
                              cierra();
                              setGolesEnVideo(true);
                            }}
                          >
                            <Clapperboard size={14} className={ICONO_MENU} aria-hidden /> Sus goles en vídeo
                          </button>
                          {/* 11/12/2026 (jueces): su once contra el nuestro, puesto a puesto. */}
                          <Link href={`/duelos?equipo=${encodeURIComponent(equipoRival)}`} className={ITEM_MENU} onClick={cierra}>
                            <ShieldHalf size={14} className={ICONO_MENU} aria-hidden /> Duelos · su once
                          </Link>
                          <Link href={`/rivals?equipo=${encodeURIComponent(equipoRival)}`} className={ITEM_MENU} onClick={cierra}>
                            <Shield size={14} className={ICONO_MENU} aria-hidden /> Su plantilla
                          </Link>
                        </nav>
                      );
                    }}
                  </Desplegable>
                )}
                {partido && golesEnVideo ? (
                  <ModalGolesEnVideo
                    equipo={jornada?.equipo || partido.opponent}
                    lado="favor"
                    etiqueta={`${jornada?.equipo || partido.opponent} · vídeo`}
                    alCerrar={cierraGolesEnVideo}
                    alVacio={cierraGolesEnVideo}
                  />
                ) : null}
              </div>
            </div>

            {!partido ? (
              <div className="mt-6">
                {cargando && !calendarioTarda ? (
                  /* Mientras llega el calendario, la forma de lo que viene: la franja del viaje y el primer panel. */
                  <div aria-label="Leyendo el calendario de partidos" className="space-y-3">
                    <div className="h-16 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
                    <div className="h-48 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
                  </div>
                ) : (
                  <Notice
                    tone="warn"
                    title={cargando ? "El calendario está tardando" : "Ningún partido para montar un viaje"}
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span>
                        {cargando
                          ? "El calendario de partidos y la hoja RIVALES no han contestado en 15 segundos."
                          : "Ni el calendario ni la hoja RIVALES traen partidos. El viaje se crea eligiendo su partido."}
                      </span>
                      <Button
                        icon={RotateCcw}
                        onClick={() => {
                          setCargando(true);
                          setCalendarioTarda(false);
                          setIntentoCalendario((n) => n + 1);
                        }}
                      >
                        {cargando ? "Reintentar" : "Volver a leer el calendario"}
                      </Button>
                    </span>
                  </Notice>
                )}
              </div>
            ) : (
              viaje && (
                <>
                  {/*
                  | DOS COLUMNAS EN ESCRITORIO ANCHO (12/11/2026, expertos): a 1440 px la
                  | página eran más de tres pantallas de una columna. Desde xl, el
                  | formulario con «Cómo va el viaje» a la izquierda y el documento
                  | (vista previa y «Sacar los documentos») a la derecha.
                  */}
                  {/*
                  | 12/11/2026 (expertos, tercera vuelta): el semáforo y los avisos
                  | de arriba, a todo lo ancho y antes que nada; detrás, el documento
                  | y el formulario, en el MISMO orden en el móvil y en el escritorio
                  | (en el móvil, la vista previa justo después del semáforo).
                  */}
                  {/* `viaje-form` (globals.css): la letra del formulario a 13 px las etiquetas y 15 px los campos; la vista previa queda fuera. */}
                  <div className="viaje-form">
                  {/*
                  | ============ PARTIDO · ESTADIO · HOTEL ============
                  | 12/11/2026 (expertos): eran tres tarjetas plegadas que repetían
                  | lo que ya dice «Cómo va el viaje». Ahora es una sola fila con un
                  | único «Editar», que abre las tres; las tareas de arriba siguen
                  | abriendo sólo la suya. El resumen dice lo que la tarjeta no.
                  | 12/11/2026 (tercera vuelta): es EL resumen del viaje —salida,
                  | partido, hotel, horario— y sale una sola vez; el semáforo de
                  | arriba ya no lo repite.
                  | 12/11/2026 (quinta vuelta): lo PRIMERO tras la cabecera, en el
                  | móvil y en el escritorio; detrás, «Cómo va el viaje» plegado y
                  | la vista previa.
                  */}
                  <div className="mt-4">
                  {(() => {
                    const claves = ["viaje-partido", "viaje-estadio", ...(viaje.conHotel && !enCasa && !hotelEnFaltan ? ["viaje-hotel"] : [])];
                    const alguna = claves.some((clave) => abiertas[clave]);
                    /* La medida con su fuente: la misma regla que el aviso y la diapositiva («102 × 67 (BeSoccer)»). */
                    const medidas = viaje.estadio.dimensiones.trim();
                    const resumen = [
                      viaje.jornada.trim() ? `J${viaje.jornada.trim()}` : "",
                      comoCompeticion(viaje.competicion),
                      enCasa ? "en casa" : "fuera",
                      !enCasa && viaje.conHotel ? "con hotel" : "",
                      viaje.estadio.superficie,
                      /* 27/11/2026 (fútbol, ronda 9): la fuente («Hoja RIVALES») va en la ayuda de la pantalla, no en la línea del cuerpo técnico. */
                      medidas,
                    ].filter((x) => x?.trim()).join(" · ");

                    return (
                      <div className="scroll-mt-20 rounded-2xl border border-white/10 bg-white/[0.03] py-3 pl-4 pr-12 sm:pr-14" id="viaje-datos">
                        <div className="flex min-w-0 items-start gap-2">
                          <span className="min-w-0 flex-1">
                            {/* 17/12/2026 (estilo visual común): el título de la tarjeta, en versalitas mono oro como el `Bloque` del kit. */}
                            <span className="block font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">
                              {claves.length === 3 ? "Partido · estadio · hotel" : "Partido · estadio"}
                            </span>
                            {resumen ? <span className="mt-1 block break-words text-[13px] text-white/60 sm:text-[14px]">{resumen}</span> : null}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setAbiertas((a) => ({ ...a, ...Object.fromEntries(claves.map((clave) => [clave, !alguna])) }))
                            }
                            aria-expanded={alguna}
                            /* 27/12/2026 (jueces de fútbol): «Editar», secundario (tinta, no oro). */
                            className="shrink-0 rounded-full border border-white/15 px-3 py-1 text-[13px] font-semibold text-white/80 transition hover:bg-white/[0.06] hover:text-white"
                          >
                            {alguna ? "Plegar" : "Editar"}
                          </button>
                        </div>

                        {/* Los cuatro datos del viaje: lo que no está escrito no se nombra. */}
                        {datosViaje.length > 0 && (
                          <dl className="mt-3 grid min-w-0 gap-x-6 gap-y-2 sm:grid-cols-2">
                            {datosViaje.map((dato) => (
                              <div key={dato.que} className="min-w-0">
                                <dt className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
                                  {dato.que}
                                  {/* 17/12/2026 (estilo visual común): «revisar» como `Pastilla` (texto en tinta, legible en modo día). */}
                                  {dato.motivo && <Pastilla color={ESTADO.medio}>revisar</Pastilla>}
                                </dt>
                                <dd className="mt-0.5 break-words text-sm font-semibold tabular-nums text-white">{dato.valor}</dd>
                                {/* El porqué del «revisar», en una línea (quinta vuelta). */}
                                {dato.motivo && <dd className="mt-0.5 break-words text-[12px] text-white/60">Revisar: {dato.motivo}.</dd>}
                              </div>
                            ))}
                          </dl>
                        )}

                        {/* 17/11/2026 (r20, jueces): el día del partido en una línea de tiempo, arriba. */}
                        <LineaDelDia
                          viaje={viaje}
                          propuesta={!guardado}
                          /* 17/12/2026 (estilo visual común, fútbol): sin salida de ida, la línea en gris y la pastilla «falta el tiempo de viaje» (todos la ven; «ponerlo», sólo el administrador). */
                          sinTrayecto={!enCasa && !salidaDelViaje(viaje)}
                          /* 11/12/2026 (jueces de fútbol): la cita sin hora es un dato por poner; sólo la ve el administrador, junto a «N datos por poner». */
                          faltaSalida={admin === true && !enCasa && !salidaDelViaje(viaje) ? `Salida desde ${(viaje.origen || "Valdebebas").split(",")[0].trim()} · falta el tiempo de viaje` : ""}
                          onFalta={() => irACampo({ clave: "tiempo", rotulo: "Tiempo de viaje", nombre: "tiempo de viaje al estadio", etiqueta: "Tiempo de viaje", hecho: false, seccion: "viaje-estadio" })}
                        />
                        {/* 14/12/2026 (2.ª vuelta, marketing): el dato que falta se pone aquí mismo; con él, la salida sale sola (llegada menos trayecto). */}
                        {admin === true && !enCasa && !salidaDelViaje(viaje) && !viaje.estadio.tiempo.trim() ? (
                          <form
                            className="mt-2 flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-dashed border-amber-300/50 bg-amber-300/[0.05] px-3 py-2 text-[13px] text-white/85"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const valor = tiempoEnLinea.trim();
                              if (!valor) return;
                              estadio({ tiempo: valor });
                              setTiempoEnLinea("");
                            }}
                          >
                            <label htmlFor="tiempo-en-linea" className="font-semibold">
                              Tiempo de viaje de {(viaje.origen || "Valdebebas").split(",")[0].trim()} al estadio
                            </label>
                            <input
                              id="tiempo-en-linea"
                              value={tiempoEnLinea}
                              onChange={(e) => setTiempoEnLinea(e.target.value)}
                              placeholder="p. ej. 3 h 45"
                              className="min-h-9 w-32 rounded-md border border-white/15 bg-white/[0.04] px-2 text-[13px] text-white outline-none focus:border-[#C8A96B]/60"
                            />
                            <button
                              type="submit"
                              disabled={!tiempoEnLinea.trim()}
                              className="min-h-9 rounded-md border border-[#C8A96B]/50 px-3 font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/10 disabled:opacity-40"
                            >
                              Poner
                            </button>
                          </form>
                        ) : null}
                      </div>
                    );
                  })()}
                  </div>
                  {/* Cómo va el viaje, plegado bajo su titular con el contador (quinta vuelta). */}
                  {conEstado && (
                  <ListaPendiente
                    viaje={viaje}
                    avisos={avisosViaje}
                    onIr={irATarea}
                    onCampo={irACampo}
                    acciones={{ onVer: verCita, onArregla: arreglaAviso, onCorrige: corrigeTexto }}
                    extras={tareasExtra}
                    seguros={seguros}
                    onSeguros={aplicaSeguros}
                    abierta={estadoAbierto}
                    onAbierta={setEstadoAbierto}
                  />
                  )}

                  {/* El plan de viaje ante este rival (o en este campo), de otra vez (11/11/2026). */}
                  {planAjeno && (() => {
                    const resumen = resumenValoracion(planAjeno.viaje);
                    const cuando = planAjeno.viaje.fecha ? diaLargo(planAjeno.viaje.fecha).toLowerCase() : "";

                    return (
                      <div className="mt-3">
                        <Notice title={`Hay un plan de viaje ante ${planAjeno.rival || "este rival"}${cuando ? ` (${cuando})` : ""}`}>
                          {resumen.length > 0 && <p>La última vez: {resumen.join(", ")}.</p>}
                          <span className="mt-2 flex flex-wrap items-center gap-2">
                            <Button icon={Copy} onClick={usaPlan} title="Trae el horario (reanclado a esta hora), la salida, los avisos, el estadio y el hotel de aquel viaje">
                              Usarlo como punto de partida
                            </Button>
                            {guardado && <span className="text-[12px] text-white/50">Sustituye lo que hay montado; se puede deshacer.</span>}
                          </span>
                        </Notice>
                      </div>
                    );
                  })()}

                  {/*
                  | El hotel, arriba cuando se duerme fuera (11/11/2026): «El viaje
                  | lleva hotel» salía marcado con el hotel en blanco y nada lo
                  | decía hasta bajar tres pantallas.
                  */}
                  {!guardado && tieneSemilla(viaje) && (
                    <div className="mt-4">
                      {tieneSemilla(viaje) ? (
                        <Notice title="Viene relleno de fábrica">
                          Este desplazamiento sale montado con los textos, los
                          planos y el horario de los documentos originales
                          (AWAY_TERUEL.pptx y HORARIO_CD_TERUEL.pdf). Cámbialo a
                          gusto: en cuanto escribas algo se guarda solo y manda
                          lo escrito.
                        </Notice>
                      ) : null}
                    </div>
                  )}

                  {/* La hora guardada no es la del calendario (o no hay): se propone, no se cambia sola. */}
                  {guardado && delCalendario?.hora && (delCalendario.hora !== viaje.hora || (delCalendario.fecha && delCalendario.fecha !== viaje.fecha)) && (() => {
                    const otraFecha = Boolean(delCalendario.fecha && delCalendario.fecha !== viaje.fecha);
                    const cuando = `${otraFecha ? `${diaLargo(delCalendario.fecha).toLowerCase()} a las ` : ""}${delCalendario.hora}`;

                    return (
                      <div className="mt-3">
                        <Notice tone="warn" title={viaje.hora || otraFecha ? `El calendario dice ${cuando}` : `El calendario ya tiene la hora: ${delCalendario.hora}`}>
                          <span className="flex flex-wrap items-center gap-2">
                            <span>
                              Sale del calendario de BeSoccer
                              {viaje.hora || viaje.fecha ? ` (aquí: ${[viaje.fecha ? diaLargo(viaje.fecha).toLowerCase() : "", viaje.hora].filter(Boolean).join(" a las ")})` : ""}. Al usarlo, los días del viaje se mueven con el partido.
                            </span>
                            <Button
                              icon={Clock}
                              onClick={() => {
                                if (otraFecha) cambiaFecha(delCalendario.fecha);
                                cambiaHora(aMinutos(delCalendario.hora));
                              }}
                            >
                              Usar {otraFecha ? `${diaCorto(delCalendario.fecha).toLowerCase()} · ` : ""}{delCalendario.hora}
                            </Button>
                          </span>
                        </Notice>
                      </div>
                    );
                  })()}

                  </div>

                  {/* 16/11/2026 (jueces): la vista previa, la columna ancha; a 1440 px no se leía. */}
                  <div className={`mt-5 flex min-w-0 flex-col ${vistaAlLado ? "xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] xl:items-start xl:gap-6" : ""}`}>
                  <div className="mt-5 min-w-0 xl:mt-0">
                  <div className="viaje-form">

                  {/* ================== EL PARTIDO ================== */}

                  <div className={`scroll-mt-20 ${abiertas["viaje-partido"] ? "mt-3" : ""}`} id="viaje-partido">
                    <SeccionMovil
                      titulo="El partido"
                      abierta={Boolean(abiertas["viaje-partido"])}
                      onCambia={() => conmuta("viaje-partido")}
                      sinCabecera
                    >
                    <Panel
                      title="El partido"
                      subtitle={`La cabecera que llevan ${titulosDossier(viaje).length === 1 ? "la diapositiva" : `las ${titulosDossier(viaje).length} diapositivas`} del dossier y la hoja del horario`}
                      icon={Shield}
                      action={
                        /* A quién se viaja, con su escudo: el desplegable de
                           arriba es un <select> nativo y no puede llevarlo. */
                        <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-white/70">
                          <EscudoEquipo
                            nombre={viaje.rival || partido.opponent}
                            escudo={escudoDe(viaje.rival || partido.opponent)}
                            lado={26}
                          />

                          <span className="truncate">
                            {viaje.rival || partido.opponent}
                          </span>
                        </span>
                      }
                    >
                      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Field
                          label="Rival"
                          value={viaje.rival}
                          onChange={(valor) => campo("rival", valor)}
                          placeholder={partido.opponent}
                          hint="El nombre corto, como se dice en la caseta."
                        />

                        <Field
                          label="Jornada"
                          value={viaje.jornada}
                          onChange={(valor) => campo("jornada", valor)}
                          placeholder="1"
                        />

                        <label className="block min-w-0">
                          <span className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-white/40">
                            Fecha
                          </span>

                          <input
                            type="date"
                            value={viaje.fecha}
                            onChange={(evento) => cambiaFecha(evento.target.value)}
                            className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm tabular-nums text-white outline-none transition [color-scheme:dark] focus:border-[#C8A96B]/50"
                          />

                          <span className="mt-1 block text-[12px] leading-snug text-white/35">
                            Si cambia, los días del viaje se mueven con ella.
                          </span>
                        </label>

                        <label className="block min-w-0">
                          <span className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-white/40">
                            Hora del partido
                          </span>

                          <EntradaHora
                            minuto={aMinutos(viaje.hora)}
                            onCambia={cambiaHora}
                            permiteVacio
                            placeholder="21:15"
                            etiqueta="Hora del partido"
                            className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm tabular-nums text-white outline-none transition placeholder:text-white/25 focus:border-[#C8A96B]/50"
                          />

                          <span className="mt-1 block text-[12px] leading-snug text-white/35">
                            {delCalendario?.hora && delCalendario.hora === viaje.hora
                              ? "La del calendario de BeSoccer. Al cambiarla, el día del partido se mueve solo."
                              : "La que manda: al cambiarla, el día del partido se mueve solo."}
                          </span>
                        </label>
                      </div>

                      <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <label className="block min-w-0">
                          <span className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-white/40">
                            Dónde se juega
                          </span>

                          <select
                            value={viaje.condicion}
                            onChange={(evento) =>
                              campo(
                                "condicion",
                                evento.target.value as "local" | "visitante",
                              )
                            }
                            className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                          >
                            <option value="visitante" className="bg-[#11161C]">
                              Fuera
                            </option>
                            <option value="local" className="bg-[#11161C]">
                              En casa
                            </option>
                          </select>
                        </label>

                        <Field
                          label="Competición"
                          /* 12/11/2026: el calendario la traía como «Jornada 12»; se enseña la liga y se guarda al escribir. */
                          value={comoCompeticion(viaje.competicion)}
                          onChange={(valor) => campo("competicion", valor)}
                          placeholder="Primera Federación"
                          hint={comoCompeticion(viaje.competicion) !== viaje.competicion.trim() ? "La liga del calendario; la jornada va en su campo." : undefined}
                        />

                        {!enCasa && (
                        <Field
                          label="Sale de"
                          value={viaje.origen}
                          onChange={(valor) => campo("origen", valor)}
                          placeholder="Valdebebas"
                        />
                        )}

                        {!enCasa && (
                        <label className="flex min-w-0 items-center gap-2 self-end rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={viaje.conHotel}
                            onChange={(evento) =>
                              campo("conHotel", evento.target.checked)
                            }
                            className="h-4 w-4 accent-[#C8A96B]"
                          />

                          <span className="min-w-0 text-xs text-white/70">
                            El viaje lleva hotel
                          </span>
                        </label>
                        )}
                      </div>

                      {viaje.rival.trim() !== partido.opponent.trim() && (
                        <div className="mt-3">
                          <Button
                            icon={RotateCcw}
                            onClick={() => campo("rival", partido.opponent)}
                          >
                            Usar el nombre del calendario
                          </Button>
                        </div>
                      )}
                    </Panel>
                    </SeccionMovil>
                  </div>

                  {/* ================== EL ESTADIO ================= */}

                  {(() => {
                    /*
                    | 11/11/2026: de dónde salen las medidas, a la vista y cotejadas
                    | —OpenStreetMap (el polígono del campo) y BeSoccer—. 12/11/2026
                    | (expertos): si no coinciden, UNA decisión con su botón
                    | principal, y la fuente se dice una sola vez.
                    */
                    const otras = fuentesMedidas.filter((f) => !mismaMedida(f.texto, viaje.estadio.dimensiones));
                    const elegida = Boolean(viaje.estadio.dimensionesFuente?.trim());
                    const medidas = viaje.estadio.dimensiones.trim();
                    const porElegir = otras.length > 0 && !elegida && !enCasa;

                    const huecos = besoccerEstadio
                      ? ([
                          ["nombre", "nombre", besoccerEstadio.estadio],
                          ["ciudad", "ciudad", besoccerEstadio.ciudad],
                          ["direccion", "dirección", besoccerEstadio.direccion ?? ""],
                          ["capacidad", "aforo", besoccerEstadio.capacidad ?? ""],
                        ] as const).filter(([clave, , dato]) => dato.trim() && !(viaje.estadio[clave] ?? "").trim())
                      : [];
                    const sinFoto = Boolean(besoccerEstadio?.fotoEstadio && !viaje.estadio.foto?.url);
                    const sinEscudo = Boolean(!viaje.escudo && (escudoDe(partido.opponent) || besoccerEstadio?.escudo));

                    const usa = (f: { de: string; texto: string }) => estadio({ dimensiones: f.texto, dimensionesFuente: f.de });

                    return (
                  <div className={`scroll-mt-20 ${abiertas["viaje-estadio"] ? "mt-3" : ""}`} id="viaje-estadio">
                    <SeccionMovil
                      titulo="El estadio"
                      abierta={Boolean(abiertas["viaje-estadio"])}
                      onCambia={() => conmuta("viaje-estadio")}
                      sinCabecera
                    >
                    <Panel
                      title="El estadio"
                      subtitle="Dónde se juega y cómo se llega: la diapositiva del campo"
                      icon={Landmark}
                    >
                      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Field
                          label="Nombre"
                          value={viaje.estadio.nombre}
                          onChange={(valor) => estadio({ nombre: valor })}
                          placeholder="Nombre del estadio"
                        />

                        <Field
                          label="Ciudad"
                          value={viaje.estadio.ciudad}
                          onChange={(valor) => estadio({ ciudad: valor })}
                          placeholder={
                            /* Sin la ciudad en el informe del rival, se sugiere su nombre corto (la hoja no la trae). */
                            equipoDelInforme(equiposInforme, viaje.rival || partido.opponent)?.nombre || "Ciudad del estadio"
                          }
                        />

                        <Field
                          label="Superficie"
                          value={viaje.estadio.superficie}
                          onChange={(valor) => estadio({ superficie: valor })}
                          placeholder="Natural o artificial"
                        />

                        <Field
                          label="Dimensiones"
                          value={viaje.estadio.dimensiones}
                          /* Escrita a mano ya no es de ninguna fuente. */
                          onChange={(valor) => estadio({ dimensiones: valor, dimensionesFuente: undefined })}
                          placeholder="105 × 68"
                          /* La fuente, una vez: si las medidas no coinciden, la dice el aviso de abajo. */
                          hint={medidas && !porElegir ? (fuenteMedidas ? `Fuente: ${fuenteMedidas}` : "Escrita a mano.") : undefined}
                        />
                      </div>

                      {porElegir && (
                        <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-3 py-2 text-[13px] text-white/80">
                          <p className="tabular-nums" title="OSM: el polígono del campo en OpenStreetMap, medido con su rectángulo mínimo">
                            {/* 12/11/2026 (expertos): la misma regla que el aviso de arriba y el dossier: cuál se usa y cuáles hay. */}
                            {medidas ? (
                              <>
                                <span className="font-semibold text-amber-300">Se usa {medidas}{fuenteMedidas ? ` (${fuenteMedidas})` : " (escritas a mano)"}</span>
                                {": es lo que lleva el dossier. También: "}
                              </>
                            ) : (
                              <span className="font-semibold text-amber-300">Sin medidas en el dossier. Hay: </span>
                            )}
                            {otras.map((f) => `${f.texto} (${f.de})`).join(" o ")}.
                          </p>
                          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                            {medidas && fuenteMedidas ? (
                              <button type="button" onClick={() => estadio({ dimensionesFuente: fuenteMedidas })} className={BOTON_FILA_PRIMARIO}>
                                Dejar {medidas}
                              </button>
                            ) : (
                              <button type="button" onClick={() => usa(otras[0])} className={BOTON_FILA_PRIMARIO}>
                                Usar {otras[0].texto}
                              </button>
                            )}
                            {(medidas && fuenteMedidas ? otras : otras.slice(1)).map((f) => (
                              <span key={f.de} className="text-[12px] text-white/50">
                                o{" "}
                                <button type="button" onClick={() => usa(f)} className="font-semibold text-[#C8A96B] hover:underline">
                                  usar {f.texto}
                                </button>
                              </span>
                            ))}
                          </p>
                        </div>
                      )}

                      {((otras.length > 0 && elegida) || huecos.length > 0 || sinFoto || sinEscudo) && (
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-white/60">
                          {otras.length > 0 && elegida && (
                            <details className="min-w-0">
                              <summary className="cursor-pointer select-none text-white/50 hover:text-white/80">
                                Otras medidas ({otras.length})
                              </summary>
                              <span className="mt-1 flex flex-wrap items-center gap-1.5">
                                {otras.map((f) => (
                                  <button
                                    key={f.de}
                                    type="button"
                                    onClick={() => usa(f)}
                                    className="rounded-full border border-[#C8A96B]/40 px-2 py-0.5 text-[#C8A96B] transition hover:bg-[#C8A96B]/10"
                                  >
                                    Usar {f.de} {f.texto}
                                  </button>
                                ))}
                              </span>
                            </details>
                          )}
                          {(huecos.length > 0 || sinFoto || sinEscudo) && (
                            <button
                              type="button"
                              onClick={() =>
                                muta((actual) => ({
                                  ...actual,
                                  ...(sinEscudo ? { escudo: escudoDe(partido.opponent) || besoccerEstadio?.escudo || "" } : {}),
                                  estadio: {
                                    ...actual.estadio,
                                    ...Object.fromEntries(huecos.map(([clave, , dato]) => [clave, dato])),
                                    ...(sinFoto && besoccerEstadio?.fotoEstadio ? { foto: { url: besoccerEstadio.fotoEstadio, pie: besoccerEstadio.estadio } } : {}),
                                  },
                                }))
                              }
                              className="rounded-full border border-[#C8A96B]/40 px-2 py-0.5 text-[#C8A96B] transition hover:bg-[#C8A96B]/10"
                            >
                              Rellenar con BeSoccer: {[...huecos.map(([, rotulo]) => rotulo), sinFoto ? "foto" : "", sinEscudo ? "escudo" : ""].filter(Boolean).join(", ")}
                            </button>
                          )}
                        </div>
                      )}

                      {enCasa ? (
                        <>
                          <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            <Field
                              label="Aforo"
                              value={viaje.estadio.capacidad ?? ""}
                              onChange={(valor) => estadio({ capacidad: valor })}
                              placeholder="Espectadores"
                            />
                          </div>
                          <Plegable key={`estadio-${claveCampos}`} plegado>
                            {camposEstadioExtra(false)}
                          </Plegable>
                        </>
                      ) : estadioEnFaltan ? (
                        /* Lo de cómo se llega va en «Datos que faltan»; aquí sólo el aforo. */
                        <div className="mt-3">
                          <CamposOpcionales
                            key={`aforo-${claveCampos}`}
                            campos={[
                              {
                                clave: "aforo",
                                rotulo: "Aforo",
                                vacio: !(viaje.estadio.capacidad ?? "").trim(),
                                nodo: (
                                  <Field
                                    label="Aforo"
                                    value={viaje.estadio.capacidad ?? ""}
                                    onChange={(valor) => estadio({ capacidad: valor })}
                                    placeholder="Espectadores"
                                  />
                                ),
                              },
                            ]}
                          />
                        </div>
                      ) : (
                        camposEstadioExtra(true, true)
                      )}
                    </Panel>
                    </SeccionMovil>
                  </div>
                    );
                  })()}

                  {/* =================== EL HOTEL ================== */}

                  {viaje.conHotel && !enCasa && !hotelEnFaltan && (
                    <div className={`scroll-mt-20 ${abiertas["viaje-hotel"] ? "mt-3" : ""}`} id="viaje-hotel">
                      {/* 12/11/2026: se abre desde la fila «Partido · estadio · hotel». */}
                      <SeccionMovil
                        titulo="El hotel"
                        abierta={Boolean(abiertas["viaje-hotel"])}
                        onCambia={() => conmuta("viaje-hotel")}
                        sinCabecera
                      >
                      <Panel
                        title="El hotel"
                        subtitle="Dónde se come y se descansa, y a cuánto queda del campo"
                        icon={Hotel}
                      >
                        {camposHotel()}
                      </Panel>
                      </SeccionMovil>
                    </div>
                  )}

                  {/* =================== HORARIO =================== */}

                  <div className="mt-5 scroll-mt-20" id="viaje-horario">
                    {/*
                    | Con `key`: al cambiar de partido el editor empieza de
                    | cero. Sin ella, «Deshacer» guardaba los días del viaje
                    | anterior y los podía meter en éste.
                    */}
                    <SeccionMovil
                      titulo={enCasa ? "Horario del día de partido" : "Horario"}
                      resumen={`${viaje.dias.length} ${viaje.dias.length === 1 ? "día" : "días"} · ${viaje.dias.reduce((n, d) => n + d.citas.length, 0)} citas`}
                      abierta={Boolean(abiertas["viaje-horario"])}
                      onCambia={() => conmuta("viaje-horario")}
                    >
                    <EditorHorario
                      key={partido.id}
                      viaje={viaje}
                      onCambio={(dias) => campo("dias", dias)}
                      copiado={diaCopiado}
                      onCopiado={setDiaCopiado}
                      lugares={store.lugares}
                      enfoque={enfoque && viaje.dias.some((d) => d.id === enfoque.diaId) ? enfoque : null}
                      erratas={avisosViaje.find((a) => a.clave === "erratas")?.lineas}
                      onCorrige={corrigeTexto}
                    />

                    </SeccionMovil>
                  </div>

                  {/* ==================== AVISOS ================== */}

                  {/* 20/11/2026 (jueces): «No olvidar» vacío no se enseña al cuerpo técnico; el administrador lo rellena. */}
                  <div className={`mt-5 scroll-mt-20 ${!viaje.avisos.some((a) => a.trim()) && !abiertas["viaje-avisos"] ? "hidden" : ""}`} id="viaje-avisos">
                    <SeccionMovil
                      titulo="No olvidar"
                      /* 17/11/2026 (jueces): plegado también en el ordenador; el horario y la vista previa, primero. */
                      escritorio
                      resumen={viaje.avisos.filter((a) => a.trim()).slice(0, 3).join(" · ")}
                      abierta={Boolean(abiertas["viaje-avisos"])}
                      onCambia={() => conmuta("viaje-avisos")}
                    >
                    <Panel
                      title="No olvidar"
                      subtitle="La línea del pie de la hoja del horario."
                      icon={Bus}
                    >
                      {/*
                      | 12/11/2026 (quinta vuelta): sin el rótulo «AVISOS» dentro de
                      | la tarjeta (el panel ya se llama «No olvidar») y el ejemplo
                      | FUERA del cuadro: escrito dentro parecía contenido.
                      */}
                      <TextArea
                        label="No olvidar"
                        ocultaRotulo
                        value={viaje.avisos.join("\n")}
                        onChange={(valor) =>
                          campo(
                            "avisos",
                            valor.split("\n").map((linea) => linea.trimStart()),
                          )
                        }
                        placeholder="Una cosa por línea"
                        rows={4}
                      />
                      {!viaje.avisos.some((a) => a.trim()) && (
                        <p className="mt-1.5 text-[12px] text-white/45">Por ejemplo: traje de paseo, DNI, botas de recambio.</p>
                      )}
                    </Panel>
                    </SeccionMovil>
                  </div>

                  </div>

                  {/*
                  | ================== MÁS DATOS (16/11/2026) ==================
                  | Los jueces vieron cinco bloques plegados seguidos (estadio,
                  | hotel, fotos, cómo salió…) que le quitaban el sitio al horario.
                  | Ahora van juntos en «Más datos», detrás del horario y de «No
                  | olvidar»; las tareas de «Cómo va el viaje» lo abren solas.
                  */}
                  <details
                    id="viaje-mas"
                    open={abiertas["mas-datos"] ?? Boolean(viaje.fecha && viaje.fecha < hoyIso)}
                    onToggle={(evento) => {
                      const abierto = evento.currentTarget.open;
                      setAbiertas((a) => (Boolean(a["mas-datos"]) === abierto ? a : { ...a, "mas-datos": abierto }));
                    }}
                    className="group/mas viaje-form mt-5 scroll-mt-20 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3"
                  >
                    <summary className="flex cursor-pointer select-none list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                      <ChevronRight size={16} className="shrink-0 text-white/60 transition group-open/mas:rotate-90" aria-hidden />
                      <span className="min-w-0 flex-1">
                        {/* 17/12/2026 (estilo visual común, marketing): título de tarjeta del kit (versalitas mono oro). */}
                        <span className="block font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Más datos</span>
                        <span className="mt-0.5 block text-[13px] text-white/65">
                          {[
                            estadioEnFaltan && "cómo se llega al estadio",
                            hotelEnFaltan && "el hotel",
                            !enCasa && "fotos de los lugares de salida",
                            "cómo salió el viaje",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </summary>

                    <div className="mt-3 space-y-2" id="viaje-faltan">
                    {(estadioEnFaltan || hotelEnFaltan) && (
                      <div className="space-y-2">
                            {estadioEnFaltan && (
                              <DetalleFalta
                                id="faltan-estadio"
                                titulo="El estadio"
                                detalle="dirección, distancia, plano y ruta del autobús"
                                abierto={Boolean(abiertas["faltan-estadio"])}
                                onCambia={(abierto) => setAbiertas((a) => (Boolean(a["faltan-estadio"]) === abierto ? a : { ...a, "faltan-estadio": abierto }))}
                              >
                                {camposEstadioExtra(false)}
                              </DetalleFalta>
                            )}
                            {hotelEnFaltan && (
                              <DetalleFalta
                                id="faltan-hotel"
                                titulo="El hotel"
                                detalle="nombre, dirección, teléfono, entrada y fotos"
                                abierto={Boolean(abiertas["faltan-hotel"])}
                                onCambia={(abierto) => setAbiertas((a) => (Boolean(a["faltan-hotel"]) === abierto ? a : { ...a, "faltan-hotel": abierto }))}
                              >
                                {camposHotel(false)}
                              </DetalleFalta>
                            )}
                          </div>
                    )}

                    {!enCasa && (
                        <details className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                          <summary className="cursor-pointer select-none text-[13px] font-semibold text-white/70 hover:text-white">
                            Fotos de los lugares de salida
                            {/* 12/11/2026 (expertos): sin «0 de 4 puestas»; lo que falta no se cuenta en el título. */}
                            <span className="ml-2 font-normal text-white/50">
                              · se ponen una vez y valen para todos los viajes
                            </span>
                          </summary>
                          <div className="mt-2 grid min-w-0 gap-3 pb-1 sm:grid-cols-2 lg:grid-cols-4">
                            {Object.entries(LUGARES_FIJOS).map(([clave, lugar]) => (
                              <CampoImagen
                                key={clave}
                                etiqueta={lugar.nombre}
                                ayuda="Sale en «El viaje» cuando es el destino"
                                carpeta="desplazamientos/lugares"
                                imagen={store.lugares?.[clave]}
                                onCambio={(imagen) => fotoLugar(clave, imagen)}
                              />
                            ))}
                          </div>
                        </details>
                      )}

                    <div className="scroll-mt-20" id="viaje-valoracion">
                      <details
                          open={Boolean(viaje.fecha && viaje.fecha < hoyIso) || undefined}
                          className="rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2"
                        >
                          <summary className="cursor-pointer select-none text-[13px] font-semibold text-white/70 hover:text-white">
                            Cómo salió el viaje y guardar el plan
                            <span className="ml-2 font-normal text-white/45">
                              · {viaje.fecha && viaje.fecha < hoyIso ? "valóralo ahora que ya se jugó" : "se valora después del partido"}
                            </span>
                          </summary>
                          <div className="mt-2">
                            <ValoracionViajePanel
                              viaje={viaje}
                              onCambia={(valoracion) => campo("valoracion", valoracion)}
                              plan={plan}
                              onGuardaPlan={guardaPlan}
                            />
                          </div>
                        </details>
                    </div>
                    </div>
                  </details>

                  </div>

                  {/* ================ VISTA PREVIA ================ */}

                  {/*
                  | 12/11/2026 (expertos, segunda vuelta): en escritorio ancho el
                  | documento se queda a la vista mientras se edita a la izquierda
                  | —cambias la hora y ves moverse la hoja—, bajo la barra de arriba
                  | (sticky, ~96 px) y con su propio desplazamiento si no cabe.
                  */}
                  {/* `order-first`: en el móvil, el documento va justo detrás del semáforo (12/11/2026, expertos). */}
                  <div className={`order-first min-w-0 ${vistaAlLado ? "xl:sticky xl:top-[104px] xl:order-none xl:max-h-[calc(100vh-112px)] xl:overflow-y-auto xl:overscroll-contain xl:pb-4" : ""}`}>

                  <div className="scroll-mt-20" id="viaje-vista">
                    <Panel
                      title="Cómo va a quedar"
                      /* 17/12/2026 (estilo visual común): una línea; el porqué, en la ayuda de la pantalla. */
                      subtitle="A escala: es lo que se exporta"
                      icon={Eye}
                    >
                      {/*
                      | 12/11/2026 (quinta vuelta): en el móvil la miniatura a escala
                      | no se lee, así que no se pinta: la acción principal es «Ver a
                      | pantalla completa», a todo el ancho y con zoom. Desde sm, la
                      | miniatura y el botón de siempre.
                      */}
                      <div className="mb-3 sm:hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setZoom(100);
                            setPantallaCompleta(true);
                          }}
                          /* 27/12/2026 (jueces de fútbol): un solo botón en oro por pantalla (el de sacar los documentos); éste, secundario. */
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-[15px] font-semibold text-white transition hover:bg-white/[0.08]"
                        >
                          <Maximize2 size={16} aria-hidden />
                          Ver {vista === "dossier" ? "el dossier" : "el horario"} a pantalla completa
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {/* 27/12/2026 (jueces de fútbol): Dossier / Horario es un selector (Segmentos del kit), no dos botones en oro. */}
                        <Segmentos
                          etiqueta="Qué documento se ve"
                          valor={vista}
                          onCambia={(v) => setVista(v)}
                          opciones={[
                            { k: "dossier" as const, t: rotuloDossier },
                            { k: "horario" as const, t: rotuloHorario },
                          ]}
                        />

                        <span className="hidden sm:contents">
                          <Button
                            icon={Maximize2}
                            onClick={() => {
                              setZoom(estrecho ? 250 : 100);
                              setPantallaCompleta(true);
                            }}
                          >
                            Ver a pantalla completa
                          </Button>
                        </span>
                        {/* 27/12/2026 (jueces de fútbol): el segundo «Sacar los documentos» se quita; el de la cabecera es el único en oro. */}
                        <span className="hidden xl:contents">
                          <Button onClick={() => setVistaAlLado((v) => !v)} title={vistaAlLado ? "La hoja a todo el ancho, encima del editor" : "La hoja fija a la derecha mientras se edita"}>
                            {vistaAlLado ? "A todo el ancho" : "Al lado del editor"}
                          </Button>
                        </span>
                      </div>

                      {/* 16/11/2026 (jueces): pulsar la miniatura la abre a pantalla completa. */}
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          setZoom(100);
                          setPantallaCompleta(true);
                        }}
                        onKeyDown={(evento) => {
                          if (evento.key !== "Enter" && evento.key !== " ") return;
                          evento.preventDefault();
                          setZoom(100);
                          setPantallaCompleta(true);
                        }}
                        title="Ver a pantalla completa"
                        className="group/vista relative mt-4 hidden w-full cursor-zoom-in overflow-hidden rounded-2xl border border-white/10 bg-[#11161C] p-3 text-left transition hover:border-[#C8A96B]/45 sm:block"
                      >
                        {vista === "dossier" ? (vistaAlLado ? documentoVista : <div className="mx-auto max-w-[1100px]">{documentoVista}</div>) : <div className={`mx-auto ${vistaAlLado ? "max-w-[720px]" : "max-w-[860px]"}`}>{documentoVista}</div>}
                        <span className="pointer-events-none absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-[#C8A96B] px-2.5 py-1 text-[13px] font-semibold text-[#0B0F14] opacity-0 transition group-hover/vista:opacity-100">
                          <Maximize2 size={13} aria-hidden />
                          Pulsa para leerlo a pantalla completa
                        </span>
                      </div>
                    </Panel>
                  </div>

                  {/* ======== VISTA PREVIA A PANTALLA COMPLETA ======== */}

                  {pantallaCompleta && (
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-label="Vista previa a pantalla completa"
                      className="modal-veil fixed inset-0 z-50 flex flex-col"
                    >
                      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#0B0F14] px-4 py-2 pr-14">
                        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
                          {vista === "dossier" ? rotuloDossier : rotuloHorario}
                        </p>
                        <span className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Alejar"
                            disabled={zoom <= 50}
                            onClick={() => setZoom((z) => Math.max(50, z - 50))}
                            className="rounded-lg border border-white/15 p-1.5 text-white/70 transition hover:text-white disabled:opacity-30"
                          >
                            <ZoomOut size={16} />
                          </button>
                          <button
                            type="button"
                            title="Ajustar al ancho"
                            onClick={() => setZoom(100)}
                            className="min-w-[52px] rounded-lg px-1.5 py-1 text-center text-[13px] tabular-nums text-white/80 hover:text-white"
                          >
                            {zoom} %
                          </button>
                          <button
                            type="button"
                            aria-label="Acercar"
                            disabled={zoom >= 400}
                            onClick={() => setZoom((z) => Math.min(400, z + 50))}
                            className="rounded-lg border border-white/15 p-1.5 text-white/70 transition hover:text-white disabled:opacity-30"
                          >
                            <ZoomIn size={16} />
                          </button>
                        </span>
                        <Button icon={X} onClick={() => setPantallaCompleta(false)}>
                          Cerrar
                        </Button>
                      </div>

                      {/* Al 100 % el documento va al ancho de la pantalla; por encima se desplaza en las dos direcciones. */}
                      <div className="min-h-0 flex-1 overflow-auto bg-[#11161C] p-3 [touch-action:pan-x_pan-y_pinch-zoom]">
                        <div style={{ width: `${zoom}%` }} className={vista === "horario" && zoom <= 100 ? "mx-auto max-w-[820px]" : ""}>
                          {documentoVista}
                        </div>
                      </div>
                    </div>
                  )}

                  </div>
                  </div>

                  {/* ================== EXPORTAR ================== */}

                  {/*
                  | 12/11/2026 (expertos, tercera vuelta): un solo «Sacar los
                  | documentos», el de la cabecera (y su copia fija en el móvil),
                  | que abre este panel. Antes había además una tarjeta igual bajo
                  | la vista previa.
                  */}
                  {exportando && (
                    <Dialog
                      title={rotuloSacar}
                      subtitle={`${motivoSacar ? `${motivoSacar} ` : ""}${rotuloDossier} y ${rotuloHorario.toLowerCase()}, tal y como se ven en la vista previa`}
                      onClose={() => setExportando(false)}
                    >
                      <ExportaViaje viaje={viajeVista ?? viaje} lugares={store.lugares} porRevisar={porRevisar} sinMarco />
                    </Dialog>
                  )}

                  {/*
                  | En el móvil, «Sacar los documentos» siempre a mano (11/11/2026):
                  | el formulario es largo y el botón de la cabecera se quedaba arriba.
                  | Abajo a la izquierda, lejos del botón flotante de herramientas.
                  */}
                  <div className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 justify-start px-4 pb-[max(12px,env(safe-area-inset-bottom))] sm:hidden ${bajado ? "flex" : "hidden"}`}>
                    <span className="pointer-events-auto rounded-xl shadow-lg shadow-black/30">
                      <Button tone="primary" icon={Download} onClick={pulsaSacar} title={motivoSacar || undefined}>
                        {rotuloSacar}
                      </Button>
                    </span>
                  </div>

                </>
              )
            )}

            {/*
            | La nota para el vestuario del otro equipo. Va **fuera** del
            | desplazamiento elegido: no lleva rival ni fecha y es la misma
            | todo el año, así que tiene que poder bajarse aunque no haya
            | ningún partido montado. Lo único que mira del partido es si se
            | juega en casa o fuera, para abrir de entrada la que toca.
            */}
            {/*
            | 12/11/2026 (expertos): plegada como el resto de bloques, para que no
            | alargue la página después de «Sacar los documentos». Se monta igual
            | (sólo se esconde): su autoguardado y su vista previa no cambian.
            */}
            <div className="mt-8 border-t border-white/10 pt-8">
              <SeccionMovil
                titulo="Nota para el vestuario del rival"
                resumen={
                  (partido ? !partido.isHome : true)
                    ? "Agradecimiento por recibirnos · PDF para imprimir o diapositiva"
                    : "Bienvenida al visitante · PDF para imprimir o diapositiva"
                }
                abierta={Boolean(abiertas["viaje-nota"])}
                onCambia={() => conmuta("viaje-nota")}
                escritorio
              >
                <NotasVestuario
                  condicion={
                    partido ? (partido.isHome ? "local" : "visitante") : undefined
                  }
                />
              </SeccionMovil>
            </div>

            {/* ============== COPIAR DE OTRO VIAJE ============== */}

            {copiando && viaje && (
              <Dialog
                title="Copiar de otro viaje"
                subtitle="Elige de cuál y qué te traes. Lo que marques se sustituye en este viaje; se puede deshacer justo después."
                onClose={() => setCopiando(false)}
                footer={
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button onClick={() => setCopiando(false)}>Cancelar</Button>

                    <Button
                      tone="primary"
                      icon={Copy}
                      onClick={confirmaCopia}
                      disabled={
                        !fuenteCopia ||
                        !(
                          queCopiar.horario ||
                          queCopiar.rutina ||
                          queCopiar.estadio ||
                          queCopiar.hotel
                        )
                      }
                    >
                      Copiar
                    </Button>
                  </div>
                }
              >
                <p className="mb-2 text-[11px] uppercase tracking-[0.16em] text-white/40">
                  De qué viaje
                </p>

                <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                  {otrosViajes.map((uno) => (
                    <label
                      key={uno.id}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition ${
                        fuenteCopia === uno.id
                          ? "border-[#C8A96B]/60 bg-[#C8A96B]/[0.08]"
                          : "border-white/10 hover:border-white/25"
                      }`}
                    >
                      <input
                        type="radio"
                        name="fuente-copia"
                        checked={fuenteCopia === uno.id}
                        onChange={() => eligeFuente(uno.id)}
                        className="h-4 w-4 accent-[#C8A96B]"
                      />

                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-white/85">
                          {uno.etiqueta}
                        </span>

                        <span className="block text-[12px] text-white/40">
                          {uno.dias} {uno.dias === 1 ? "día" : "días"} ·{" "}
                          {uno.citas} {uno.citas === 1 ? "cita" : "citas"}
                        </span>
                      </span>

                      {uno.mismoRival && (
                        <span className="shrink-0 rounded-full bg-[#C8A96B]/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#C8A96B]">
                          Mismo rival
                        </span>
                      )}
                    </label>
                  ))}
                </div>

                <p className="mb-2 mt-4 text-[11px] uppercase tracking-[0.16em] text-white/40">
                  Qué te traes
                </p>

                <div className="grid gap-1.5 sm:grid-cols-2">
                  {(
                    [
                      ["horario", "El horario", "Todos los días y sus citas; el del partido, movido a la hora de éste"],
                      ["rutina", "Salida y avisos", "De dónde sale el autobús y la línea «No olvidar»"],
                      ["estadio", "El estadio", "Nombre, datos y planos: sirve contra el mismo rival"],
                      ["hotel", "El hotel", "Nombre, datos y fotos: sirve contra el mismo rival"],
                    ] as const
                  ).map(([clave, rotulo, pista]) => (
                    <label
                      key={clave}
                      className="flex cursor-pointer items-start gap-2 rounded-xl border border-white/10 px-3 py-2 transition hover:border-white/25"
                    >
                      <input
                        type="checkbox"
                        checked={queCopiar[clave]}
                        onChange={(evento) =>
                          setQueCopiar((actual) => ({
                            ...actual,
                            [clave]: evento.target.checked,
                          }))
                        }
                        className="mt-0.5 h-4 w-4 accent-[#C8A96B]"
                      />

                      <span>
                        <span className="block text-sm text-white/85">{rotulo}</span>
                        <span className="block text-[12px] leading-snug text-white/40">
                          {pista}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </Dialog>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

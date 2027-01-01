"use client";

/**
 * Pizarra de balón parado: el PowerPoint del partido, vivo.
 *
 * Sustituye a montar a mano `RMCF CASTILLA - LIG.01 CD TERUEL.pptx` cada
 * semana. Un tablero por partido, con las siete diapositivas de siempre —se
 * pueden quitar, duplicar, reordenar y añadir—, las caras de la plantilla
 * colocadas sobre el campo en perspectiva y el panel de puestos a la derecha.
 *
 * Cinco cosas que el pptx no podía hacer:
 *
 * 1. **Copiar el partido anterior.** De una semana a la siguiente cambian
 *    cuatro nombres, no las siete diapositivas.
 * 2. **Aprender los puestos.** Cada vez que alguien se coloca en un puesto
 *    queda anotado; los habituales salen los primeros al elegir.
 * 3. **Colocar automáticamente.** Rellena los puestos vacíos —de una
 *    diapositiva o de todas— con lo aprendido, por prioridad y sin repetir a
 *    nadie dentro de la misma.
 * 4. **Guardar el histórico de la jornada.** El pptx se guardaba encima de sí
 *    mismo y la versión del martes se perdía. Aquí cada jornada conserva sus
 *    versiones: la app las va congelando sola cuando se deja de tocar, y se
 *    puede guardar una a mano antes de enseñarla en la sala. Se restauran.
 * 5. **Estar atada al resto de la semana.** El nombre del rival se escribe —la
 *    hoja dice «CD Teruel» y en la sala se dice «Teruel»— y el tablero se cruza
 *    con la fila de la hoja RIVALES, que es la que abren el plan de partido y
 *    el informe del rival. Desde aquí se saltan los tres.
 *
 * El modelo y las medidas viven en `lib/abp/pizarra.ts` (sacadas del propio
 * pptx); el dibujo, en `components/abp/pizarra/TableroSlide.tsx`.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cargaCalendario, useAhora } from "@/hooks/useCalendario";
import { alrededorDe, type PartidoCastilla } from "@/lib/castilla/calendario";
import { cambiaEnTextosDelTablero, mencionesFuera } from "@/lib/abp/textos-jugadores";
import { enLaLamina, enlazaNombres, mencionesDe } from "@/lib/abp/menciones";
import Link from "next/link";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import {
  AlertTriangle,
  Binoculars,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  GripVertical,
  Copy,
  CopyPlus,
  FlaskConical,
  History,
  LayoutGrid,
  Maximize2,
  MoreHorizontal,
  ChevronDown,
  ChevronUp,
  Link2,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Repeat,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Smartphone,
  Trash2,
  Type,
  Users,
  Wand2,
  Eye,
  EyeOff,
} from "lucide-react";
import { toast } from "sonner";
import { confirmar } from "@/lib/avisos";
import { TalCual } from "@/components/abp/pizarra/TalCual";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import {
  AbpHeader,
  Button,
  EmptyState,
  Field,
  Notice,
  Panel,
  SaveState,
} from "@/components/abp/ui";
import { TableroSlide } from "@/components/abp/pizarra/TableroSlide";
import { CapasLamina } from "@/components/abp/pizarra/CapasLamina";
import { limitaZonaPortero } from "@/lib/abp/capas-lamina";
import { SelectorJugador } from "@/components/abp/pizarra/SelectorJugador";
import { CambiaJugador } from "@/components/abp/pizarra/CambiaJugador";
import { PizarrasJugadores } from "@/components/abp/pizarra/PizarrasJugadores";
import { ExportaTodo } from "@/components/abp/pizarra/ExportaTodo";
import { PropuestaMarcas } from "@/components/abp/pizarra/PropuestaMarcas";
import {
  BarraDibujo,
  TECLA_HERRAMIENTA,
  type Herramienta,
} from "@/components/abp/pizarra/BarraDibujo";
import { ProyectaPizarra } from "@/components/abp/pizarra/ProyectaPizarra";
import { useReproduccionAbp } from "@/hooks/useReproduccionAbp";
import {
  arrastraTrazos,
  clonaRivales,
  clonaTrazos,
  fasesDe,
  trazosQueSalenDe,
  type FaseTrazo,
  type RivalPizarra,
  type TrazoPizarra,
} from "@/lib/abp/trazos";
import { EscudoEquipo } from "@/components/rivals/EscudoEquipo";
import { useEscudos } from "@/hooks/useEscudos";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { usePlayers } from "@/hooks/usePlayers";
import { idsDelOnce, onceDeLaPizarra, type OnceDeLaPizarra } from "@/lib/tactics/onceDeLaPizarra";
import { ajustaNombres, nombresDudosos, nombresSinFicha, nombresSueltos, papelesCruzados, type PapelCruzado } from "@/lib/abp/nombresPlantilla";
import type { Player } from "@/types/player";
import {
  compareMatches,
  fetchMatches,
  formatMatchDate,
  matchLabel,
} from "@/lib/ratings/matches";
import { RATINGS_SEASON, type MatchMeta } from "@/lib/ratings/types";
import {
  CABECERA_H,
  EMPTY_PIZARRA_STORE,
  TABLERO_H,
  TABLERO_W,
  MOTIVO_LABEL,
  PLANTILLAS,
  esPrincipios,
  PLANTILLA_BY_KEY,
  admiteRepetidos,
  aplicaVersion,
  alcanceDelCambio,
  jugadoresDelTablero,
  aprende,
  cambiaJugador,
  colocaAutomatico,
  conElegidosDelGrupo,
  ATADURAS,
  consignasRepetidas,
  fichaEnPuesto,
  quitaFichas,
  copiaTablero,
  cuentaPuestos,
  eligeEnGrupo,
  etiquetaVersion,
  fichaNueva,
  fijaVersion,
  adornosDePlantilla,
  conTexto,
  limpiaSigla,
  puestosDePlantilla,
  SIGLA_MAX,
  gruposDe,
  gruposDePlantilla,
  siglaDe,
  huellaTablero,
  huellaVersion,
  memoriaDeGrupo,
  ocupantesDeGrupo,
  puestoDe,
  puestosDe,
  puestosDeGrupo,
  puestosQueHereda,
  quitaVersion,
  registraVersion,
  renombraVersion,
  revisaTablero,
  sinTextosPropios,
  slideDePlantilla,
  avisosConsignas,
  CASILLAS_GUION,
  CONSIGNAS_MAX,
  juntaConsignas,
  lineasConsignas,
  normalizaMemoria,
  normalizaTablero,
  tableroVacio,
  textosDeSlide,
  tieneFichas,
  tieneTextosPropios,
  tituloVisible,
  type CambioTexto,
  type PizarraStore,
  type PuestoAbp,
  type SlidePizarra,
  type TableroPizarra,
  type TextosSlide,
  type VersionPizarra,
} from "@/lib/abp/pizarra";
import { consignasConOtroPapel } from "@/lib/abp/consignas-exportar";
import {
  buscaJornada,
  cargaJornadas,
  enlaceAbpRival,
  enlaceAnalisisRival,
  enlacePlanDePartido,
  etiquetaJornada,
  mezclaCalendario,
  mismoEquipo,
  type JornadaRival,
} from "@/lib/abp/jornada";
import { barlowCondensed } from "@/lib/rivals/portada-font";
import {
  colocaDefensa,
  estructuraDefensiva,
  familiaDePlantilla,
  susCabeceadores,
} from "@/lib/abp/defensa-rival";
import { SCOUT_DOC_KEY, actionsOf, type RivalScoutAction } from "@/lib/abp/rivalScout";
import { MiniaturaSlide } from "@/components/abp/pizarra/MiniaturaSlide";
import { buildAerialThreats, cargaAlturasBesoccer } from "@/lib/abp/rival";
import { enElCampo, sinOcultas } from "@/lib/abp/pizarra";
import { ajustaMenu } from "@/lib/ui/ajusta-menu";
import { nombreRivalPieza } from "@/lib/abp/nombre-rival";
import { esPortero } from "@/lib/abp/pizarra-jugador";

/** `editando` de una ficha suelta: cambiar de quién es sin puesto de la plantilla. */
const CLAVE_SUELTA = "suelta:";
import { siglasQueChocan, siglasSinChoque } from "@/lib/abp/siglas";
import { traeJson } from "@/lib/hojaCsv";
import { CLASE_ENLACE_RIVAL_NEUTRO, EnlacesDelRival } from "@/components/abp/EnlacesDelRival";
import { Desplegable, ESTADO, FilaConFundido, InfoTip, Pastilla } from "@/components/ui/kit";
import { VideoJugada } from "@/components/abp/pizarra/VideoJugada";
import {
  RecibeDelLaboratorio,
  type DestinoEnvio,
} from "@/components/abp/pizarra/RecibeDelLaboratorio";
import { useAdmin } from "@/hooks/useAdmin";
import {
  borraRecado,
  dejaRecado,
  leeRecado,
  type EnvioAPizarra,
} from "@/lib/abp-lab/puente-envio";

/**
 * Cuánto se espera, sin tocar nada, antes de congelar una versión.
 *
 * No se guarda una versión por pulsación: eso llenaría el histórico de fotos
 * indistinguibles. Se espera a que el entrenador pare —colocar una diapositiva
 * entera son muchos clics seguidos— y entonces se anota lo que ha quedado.
 */
const ESPERA_VERSION_MS = 45_000;

/**
 * Cómo se lee un partido en el desplegable: "J07 · 18 oct 2026 · @ Teruel".
 *
 * La jornada va delante porque es como el cuerpo técnico llama a la semana. Los
 * amistosos de pretemporada no la tienen y empiezan por la fecha.
 */
/**
 * El rival en corto para el desplegable (12/11/2026, jueces): a 390 px
 * «J12 · 13 nov · @ Gimnàstic de Tar…» se cortaba. Sin siglas de club y, si
 * es largo, sin el «de Ciudad»: «Gimnàstic», «Hércules», «Huesca». El nombre
 * entero va en el chip de al lado y en las láminas.
 */
function rivalCorto(nombre: string) {
  const palabras = nombre.replace(/\s+/g, " ").trim().split(" ");
  const sinSiglas = palabras.filter((p, i) => !(palabras.length > 1 && /^(ad|cd|cf|fc|sd|ud|ue|rcd|sad|cp|ce|rc|club)$/i.test(p) && (i === 0 || i === palabras.length - 1)));
  let corto = sinSiglas.join(" ");

  if (corto.length > 14) {
    const de = sinSiglas.findIndex((p, i) => i > 0 && /^(de|del)$/i.test(p));
    /* El filial («B», «C») se queda: «Atlético B» no es el Atlético. */
    const filial = /^[BC]$/.test(sinSiglas[sinSiglas.length - 1] ?? "") ? ` ${sinSiglas[sinSiglas.length - 1]}` : "";

    if (de > 0) corto = sinSiglas.slice(0, de).join(" ") + filial;
  }

  return corto || nombre;
}

/** El número de jornada de un partido («Jornada 13» → 13); 0 si no lo trae (un amistoso). */
function numeroDePartido(partido: MatchMeta) {
  return Number(partido.competition.match(/^Jornada\s+(\d+)/i)?.[1] ?? 0);
}

function etiquetaPartido(partido: MatchMeta, fechas?: Map<number, string>, corto = false) {
  const numero = partido.competition.match(/^Jornada\s+(\d+)/i);

  /* Un amistoso no tiene número de jornada: sin rótulo parecía un hueco. */
  const jornada = numero ? `J${numero[1].padStart(2, "0")} · ` : "Pretemporada · ";

  /* 29/10/2026: manda la fecha del calendario de BeSoccer (la del microciclo): la hoja
     RIVALES va un día corrida («01 nov» frente a «sábado 31 de octubre»). */
  const real = numero ? fechas?.get(Number(numero[1])) : undefined;

  const quien = corto ? `${rivalCorto(partido.opponent)} (${partido.isHome ? "casa" : "fuera"})` : matchLabel(partido);

  return `${jornada}${formatMatchDate(real ? { ...partido, date: real } : partido)} · ${quien}`;
}

/**
 * Lo que se lee al lado de un partido en el desplegable.
 *
 * Interesa el número de versiones y no un simple «con pizarra»: es lo que dice
 * de un vistazo qué jornadas se trabajaron de verdad y cuáles se quedaron a
 * medias.
 */
/*
| EL SELECTOR DE JORNADA, UNO PARA LOS DOS DESPLEGABLES (29/10/2026)
|
| El de partido y el de «Jornada del plan de partido» eran dos listas de 38
| jornadas iguales. Ahora es el mismo componente: lo jugado sin nada guardado
| va plegado (se abre con «ver todas»), arriba van tres atajos a un toque —la
| última jugada, la próxima y la siguiente— y lo demás queda igual.
*/
type OpcionJornada = {
  id: string;
  /** Lo que se lee en la lista: «J09 · Algeciras · 25/10». */
  label: string;
  /** Lo que se lee en el atajo: «J09». */
  corto: string;
  jugado: boolean;
  /** Tiene algo guardado (pizarra o versiones): no se pliega. */
  conAlgo?: boolean;
  proximo?: boolean;
};

function SelectorJornada({
  rotulo,
  opciones,
  valor,
  onCambia,
  vacio,
  pie,
  junto,
}: {
  rotulo: string;
  /** Lo que va a la derecha del desplegable, en su misma línea (el chip del rival). */
  junto?: React.ReactNode;
  /** En orden de calendario. */
  opciones: OpcionJornada[];
  valor: string;
  onCambia: (id: string) => void;
  /** La opción en blanco, si se puede no elegir ninguna. */
  vacio?: string;
  pie?: React.ReactNode;
}) {
  const [todas, setTodas] = useState(false);
  const iProximo = opciones.findIndex((una) => una.proximo);
  /* 12/11/2026 (jueces): las dos últimas jugadas (de donde se copia), no sólo una. */
  const ultimasJugadas = opciones.filter((una) => una.jugado).slice(-2);
  const atajos = [
    ...ultimasJugadas,
    ...(iProximo >= 0 ? opciones.slice(iProximo, iProximo + 2) : opciones.filter((una) => !una.jugado).slice(0, 2)),
  ].filter((una, i, lista): una is OpcionJornada => !!una && lista.findIndex((otra) => otra?.id === una.id) === i);
  /* 30/10/2026: el desplegable trae sólo las dos últimas jugadas, la próxima
     y la siguiente (y la elegida); las demás, tras «Ver las otras…». */
  const cercanas = new Set(atajos.map((una) => una.id));
  const visibles = (una: OpcionJornada) => todas || cercanas.has(una.id) || una.id === valor;
  const jugadas = opciones.filter((una) => una.jugado && visibles(una));
  const plegadas = opciones.filter((una) => !visibles(una)).length;
  const porJugar = opciones.filter((una) => !una.jugado && visibles(una));

  return (
    <div className="block min-w-0">
      {/* 07/11/2026 (jueces): un solo selector de jornada. Las pastillas
          J10/J11/J12 y el botón «Más jornadas» repetían lo del desplegable;
          las demás jornadas salen desde el propio desplegable. */}
      <span className="mb-1.5 block text-[11px] uppercase tracking-[0.16em] text-white/40">{rotulo}</span>

      <div className="flex min-w-0 items-center gap-2">
      {/* 17/12/2026 (estilo visual común, 2.ª vuelta, fútbol): el <select> nativo pasa a un Desplegable del kit; los mismos grupos («Ya jugadas», «Próxima y siguientes») y «Ver las otras N jornadas». */}
      <div className="min-w-0 flex-1">
        <Desplegable
          etiqueta={rotulo}
          lado="izquierda"
          ancho={340}
          className="!flex w-full !min-h-[44px] !justify-between !rounded-xl !px-3 !text-sm sm:!min-h-[38px]"
          boton={
            <>
              <span className="min-w-0 truncate text-left font-medium text-white">{opciones.find((una) => una.id === valor)?.label ?? vacio ?? "Elige un partido"}</span>
              <ChevronDown size={14} aria-hidden className="shrink-0 text-white/50" />
            </>
          }
        >
          {(cierra) => {
            const fila = (una: OpcionJornada) => (
              <button
                key={una.id}
                type="button"
                role="menuitemradio"
                aria-checked={una.id === valor}
                onClick={() => {
                  onCambia(una.id);
                  cierra();
                }}
                className={`flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition hover:bg-white/[0.06] ${una.id === valor ? "bg-[#C8A96B]/15 font-semibold text-white" : "text-white/75"}`}
              >
                <span className="min-w-0 flex-1 truncate">{una.label}</span>
              </button>
            );
            return (
              <div className="max-h-[60vh] overflow-y-auto">
                {jugadas.length > 0 && (
                  <>
                    <p className="px-2.5 pb-0.5 pt-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">Ya jugadas</p>
                    {jugadas.map(fila)}
                  </>
                )}
                {porJugar.length > 0 && (
                  <>
                    <p className="px-2.5 pb-0.5 pt-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">Próxima y siguientes</p>
                    {porJugar.map(fila)}
                  </>
                )}
                {(plegadas > 0 || todas) && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => setTodas((antes) => !antes)}
                    className="mt-1 flex min-h-[38px] w-full items-center rounded-lg border-t border-white/10 px-2.5 text-left text-[13px] text-white/65 hover:bg-white/[0.06] hover:text-white"
                  >
                    {todas ? "Ver sólo las cercanas" : `Ver las otras ${plegadas} jornadas…`}
                  </button>
                )}
              </div>
            );
          }}
        </Desplegable>
      </div>
      {junto}
      </div>

      {pie}
    </div>
  );
}



function marcaDeTablero(tablero?: TableroPizarra) {
  if (!tablero) return "";

  const total = tablero.versiones?.length ?? 0;

  if (total === 0) return " · con pizarra";

  /* 17/11/2026 (jueces, ronda 19): «7 v.» no se entendía; la palabra entera. */
  return ` · ${total} ${total === 1 ? "versión guardada" : "versiones guardadas"}`;
}

/**
 * Cuándo se tocó por última vez un tablero.
 *
 * `actualizado` sólo se sella al editar el rival o la jornada, así que un
 * tablero al que se le han colocado fichas sin tocar la cabecera no lo tiene.
 * Para ésos vale la versión más reciente, que es lo que de verdad dice cuándo
 * se trabajó ahí.
 */
function tocadoEn(tablero?: TableroPizarra) {
  if (!tablero) return "";

  return (tablero.versiones ?? []).reduce(
    (ultima, version) => (version.creada > ultima ? version.creada : ultima),
    tablero.actualizado ?? "",
  );
}

/* "2026-2027" → "26 / 27", que es como lo escribe la plantilla. */
/* Diapositiva defensiva → la acción del rival en su scouting (27/12/2026). */
const FAMILIA_DEFENSIVA: Record<string, RivalScoutAction["family"]> = {
  "corner-def": "corner",
  "falta-lat-def": "falta-lateral",
  "falta-dir-def": "falta-directa",
  "banda-def": "banda",
};

type ResumenRival = {
  n: number;
  lanzador: { valor: string; veces: number } | null;
  zona: { valor: string; veces: number } | null;
  rematador: { valor: string; veces: number } | null;
};

/** Lo que más hace el rival atacando esa acción, con cuántas veces sobre cuántas. Sin acciones, `null`. */
function resumenRival(acciones: RivalScoutAction[], familia: RivalScoutAction["family"]): ResumenRival | null {
  const suyas = acciones.filter((a) => a.condicion === "ofensivo" && a.family === familia);

  if (!suyas.length) return null;

  const masVeces = (valores: string[]) => {
    const cuenta = new Map<string, number>();
    for (const v of valores.map((x) => x.trim()).filter(Boolean)) cuenta.set(v, (cuenta.get(v) ?? 0) + 1);
    let mejor: { valor: string; veces: number } | null = null;
    for (const [valor, veces] of cuenta) if (!mejor || veces > mejor.veces) mejor = { valor, veces };
    return mejor;
  };

  return {
    n: suyas.length,
    lanzador: masVeces(suyas.map((a) => a.sacador)),
    zona: masVeces(suyas.map((a) => a.zonaCaida || a.zonaFalta || a.zonaSaque)),
    rematador: masVeces(suyas.map((a) => a.rematador)),
  };
}

function temporadaCorta(season: string) {
  const [desde, hasta] = season.split("-");

  return `${desde?.slice(2) ?? ""} / ${hasta?.slice(2) ?? ""}`;
}

export default function PizarraAbpPage() {
  const { players } = usePlayers();

  /* El escudo del club, que la hoja no trae: ver `hooks/useEscudos`. */
  const escudoDe = useEscudos();

  const {
    value: store,
    setValue: setStore,
    status,
    localOnly,
    lastSavedAt,
    reload,
  } = useRemoteDoc<PizarraStore>({
    key: "abp-pizarra",
    kind: "abp",
    fallback: EMPTY_PIZARRA_STORE,
  });

  /* --------------------------- PARTIDOS ---------------------------- */

  const [jugados, setJugados] = useState<MatchMeta[]>([]);

  /*
  | La hoja RIVALES: la misma que leen el plan de partido y el informe del
  | rival. Se carga junto al calendario porque las dos hacen falta a la vez
  | para saber qué fila le toca a cada partido —son dos fuentes distintas, una
  | dice «CD Teruel» y la otra «Teruel»— y para poder abrir la jornada que pida
  | el enlace de llegada.
  |
  | Si la hoja no contesta, la página sigue entera: lo único que se pierde son
  | los enlaces y el ABP que el plan ya tenga escrito.
  */
  const [jornadas, setJornadas] = useState<JornadaRival[]>([]);
  const [cargando, setCargando] = useState(true);

  /*
  | Al entrar se abre el partido que ya tenga tablero más reciente; si no hay
  | ninguno, el primero del calendario. Preparar el balón parado es una tarea
  | de la semana, así que casi siempre se vuelve a lo último tocado.
  |
  | Es un valor DERIVADO y no un estado que se rellena en un efecto: elegir
  | dentro de un efecto encadena un render de más y, sobre todo, pisa la
  | elección del usuario cada vez que llega el documento remoto.
  */
  const [pedido, setPedido] = useState<string>("");

  /*
  | 05/12/2026 (jueces): «Cómo lo defendimos, en la pizarra» abría la general.
  | Con `?rival=ID&diapositiva=corner-def` (la clave de la plantilla) se abre
  | la primera diapositiva de esa plantilla en la jornada que se resuelve.
  */
  const [plantillaPedida, setPlantillaPedida] = useState("");

  /*
  | El almacén, leído desde dentro de la carga.
  |
  | Al resolver el enlace de llegada interesa saber si algún tablero ya está
  | atado a esa jornada, pero el documento remoto puede no haber llegado
  | todavía y no se quiere rehacer la carga cada vez que cambia. Una referencia
  | dice lo que hay en ese momento sin volver a disparar nada.
  */
  const storeRef = useRef(store);

  useEffect(() => {
    storeRef.current = store;
  });

  /* La jornada de la que salió lo que llega del laboratorio (`?desdeLab=`). */
  const destinoLab = useRef("");

  /*
  | Las dos fuentes se piden a la vez y **fallan por separado**.
  |
  | Son dos sitios distintos —el CSV de partidos jugados y la hoja del plan— y
  | cualquiera de los dos puede no contestar. Encadenarlos dejaba la página en
  | «Cargando calendario…» cuando fallaba el CSV, aunque la hoja tuviera la
  | temporada entera; y al revés, sin hoja se sigue pudiendo trabajar sobre lo
  | jugado. Cada una cae sola y la pizarra se abre con lo que haya.
  */
  useEffect(() => {
    const control = new AbortController();

    const carga = async () => {
      const [jugadosCsv, hoja] = await Promise.all([
        fetchMatches(control.signal).catch((error) => {
          if (!control.signal.aborted) {
            console.error("[abp-pizarra] calendario", error);

            toast.error(
              "No se ha podido leer el calendario de partidos: se trabaja con las jornadas del plan.",
            );
          }

          return [] as MatchMeta[];
        }),
        cargaJornadas(control.signal).catch((error) => {
          if (!control.signal.aborted) {
            console.error("[abp-pizarra] hoja RIVALES", error);
          }

          return [] as JornadaRival[];
        }),
      ]);

      if (control.signal.aborted) return;

      setJugados([...jugadosCsv].sort(compareMatches));
      setJornadas(hoja);
      setCargando(false);

      /* Lo que llega del laboratorio abre la jornada de la que salió, si está en el calendario. */
      const deLab = destinoLab.current;

      if (deLab && mezclaCalendario(jugadosCsv, hoja).some((item) => item.id === deLab)) {
        setPedido(deLab);
      }

      /*
      | Llegada desde el plan de partido o desde el informe del rival:
      | /abp-pizarra?rival=<ID de la hoja RIVALES>.
      |
      | Esa fila hay que traducirla a un partido del calendario, que es sobre lo
      | que se monta el tablero. Por este orden: un tablero ya atado a la fila,
      | la fecha y el nombre. Si no cuadra ninguno no se cambia de jornada y se
      | dice: es mejor quedarse donde se estaba que abrir la equivocada.
      */
      const pedidoUrl = new URLSearchParams(window.location.search).get(
        "rival",
      );
      const diapositivaUrl = new URLSearchParams(window.location.search).get("diapositiva") ?? "";

      if (!pedidoUrl) return;

      const fila = hoja.find((item) => item.id === pedidoUrl);

      const calendario = mezclaCalendario(jugadosCsv, hoja);

      const destino = fila
        ? (calendario.find(
            (item) => storeRef.current.tableros?.[item.id]?.rivalId === fila.id,
          ) ??
          (fila.fecha
            ? calendario.find((item) => item.date === fila.fecha)
            : undefined) ??
          calendario.find((item) => mismoEquipo(item.opponent, fila.equipo)))
        : undefined;

      if (destino) {
        setPedido(destino.id);
        if (diapositivaUrl) setPlantillaPedida(diapositivaUrl);
      } else if (fila) {
        toast.info(
          `${etiquetaJornada(fila)} no está en el calendario de partidos: elige tú la jornada.`,
        );
      }

      window.history.replaceState({}, "", "/abp-pizarra");
    };

    void carga();

    return () => control.abort();
  }, []);

  /*
  | El calendario de la pizarra: lo jugado más lo que viene.
  |
  | El CSV de partidos se va llenando con lo que ya se ha jugado —en agosto
  | tiene un amistoso—, así que por sí solo no deja preparar el balón parado de
  | la jornada que viene, que es justo para lo que sirve esta página. Las
  | jornadas que faltan salen de la hoja RIVALES, la misma del plan de partido.
  */
  /* La fecha real de cada jornada, del calendario de BeSoccer. */
  const [fechasReales, setFechasReales] = useState<Map<number, string>>(() => new Map());
  /* El calendario entero y si ya llegó (21/11/2026): con él se decide la próxima jornada. */
  const [calendarioBs, setCalendarioBs] = useState<PartidoCastilla[] | null>(null);

  useEffect(() => {
    let vivo = true;

    void cargaCalendario().then((lista) => {
      if (!vivo) return;

      const mapa = new Map<number, string>();

      for (const item of lista) {
        if (item.jornada && item.cuando) mapa.set(Number(item.jornada), item.cuando.slice(0, 10));
      }

      setFechasReales(mapa);
      setCalendarioBs(lista);
    });

    return () => {
      vivo = false;
    };
  }, []);

  const partidos = useMemo(
    () =>
      /* Por fecha ascendente, y los que no la tienen al final: así el
         desplegable se lee de arriba abajo como el calendario. */
      [...mezclaCalendario(jugados, jornadas)].sort((a, b) =>
        (a.date || "9999").localeCompare(b.date || "9999"),
      ),
    [jugados, jornadas],
  );

  /*
  | Hoy en la hora de aquí, no en UTC. Con `toISOString()`, de medianoche a las
  | dos de la madrugada (verano) seguía siendo «ayer» y se abría el partido de
  | ayer como el próximo. `sv-SE` escribe la fecha como AAAA-MM-DD, que es lo
  | que traen los partidos. Se lee una vez al montar —inicializador perezoso—
  | y no en cada render.
  */
  const [hoy] = useState(() => new Date().toLocaleDateString("sv-SE"));

  /*
  | LA PRÓXIMA JORNADA, LA DE LA PORTADA (21/11/2026, jueces). Antes era «la
  | primera con fecha de hoy en adelante», con la fecha de la hoja RIVALES: la
  | J13 se jugó el viernes 20/11 y la hoja la tenía el domingo 22, así que el
  | sábado la pizarra seguía abriendo la J13. Ahora manda `alrededorDe` sobre
  | el calendario de BeSoccer (hora de Madrid, 2,5 h de gracia); sin él, la
  | regla de antes. El reloj se apunta fuera del render.
  */
  const ahora = useAhora();
  const vecinas = useMemo(
    () => (calendarioBs && calendarioBs.length && ahora ? alrededorDe(calendarioBs, ahora) : null),
    [calendarioBs, ahora],
  );
  /*
  | 27/11/2026 (jueces, ronda 9): el próximo, además, SIN resultado. Si
  | BeSoccer no ha movido la fecha de un partido ya jugado (o el CSV de
  | jugados ya lo tiene), no puede seguir siendo «el próximo»: se salta al
  | primero por delante que no tenga marcador ni esté en el CSV.
  */
  const jornadasJugadasCsv = useMemo(
    () => new Set(jugados.map((item) => numeroDePartido(item)).filter((n) => n > 0)),
    [jugados],
  );
  const { jornadaProx, jornadaJugada } = useMemo(() => {
    if (!vecinas || !ahora) return { jornadaProx: 0, jornadaJugada: 0 };
    const corte = ahora - 2.5 * 3_600_000;
    const sinJugar = vecinas.todos.find(
      (uno) => Date.parse(uno.cuando) > corte && !uno.jugado && !jornadasJugadasCsv.has(uno.jornada),
    );
    const prox = sinJugar ?? vecinas.proximo;
    /* Lo saltado por tener resultado cuenta como jugado. */
    const saltados = vecinas.todos.filter(
      (uno) => Date.parse(uno.cuando) > corte && prox && Date.parse(uno.cuando) < Date.parse(prox.cuando),
    );
    const ultimaJugada = Math.max(vecinas.anterior?.jornada ?? 0, ...saltados.map((uno) => uno.jornada));
    return { jornadaProx: prox?.jornada ?? 0, jornadaJugada: ultimaJugada };
  }, [vecinas, ahora, jornadasJugadasCsv]);

  /* El desplegable abre con lo jugado, el próximo partido y el que esté
     abierto; el resto del calendario (hasta 38 jornadas) va plegado en un
     grupo aparte para que en el móvil no sean 38 filas seguidas. */
  const proximoId = useMemo(
    () =>
      (jornadaProx ? partidos.find((item) => numeroDePartido(item) === jornadaProx)?.id : undefined) ??
      partidos.find((item) => item.date && item.date >= hoy && !jugados.some((uno) => uno.id === item.id))?.id ??
      "",
    [partidos, hoy, jornadaProx, jugados],
  );

  /*
  | Al entrar manda el último tablero tocado —preparar el ABP es tarea de toda
  | la semana—, y si no hay ninguno se abre la **próxima** jornada, que es la
  | que se va a preparar, no la primera de la temporada.
  */
  const porDefecto = useMemo(() => {
    /*
    | Hasta que el calendario no está entero no se elige nada.
    |
    | El CSV de jugados llega en un suspiro y la hoja RIVALES puede tardar
    | medio minuto, así que durante ese rato el único partido que existe es el
    | amistoso de julio. Eligiéndolo se acababa montando el balón parado de la
    | jornada que viene encima del tablero del amistoso, y al llegar la hoja el
    | partido cambiaba solo debajo de las manos.
    */
    if (cargando || partidos.length === 0 || calendarioBs === null || !ahora) return "";

    /* Lo primero que se ve es lo que hay que preparar: el próximo partido del
       calendario. Abrir el último ya jugado dejaba la semana del Algeciras con
       el Antequera delante. Desde ahí, «Rehacer desde» trae el de antes. */
    if (proximoId) return proximoId;

    const conTablero = partidos.filter((item) => store.tableros?.[item.id]);

    /* Sin partido por delante, el último **tocado**, que es a lo que se
       vuelve; no el último del calendario, que es otra cosa. */
    if (conTablero.length) {
      return conTablero.reduce((ultimo, item) =>
        tocadoEn(store.tableros?.[item.id]) >
        tocadoEn(store.tableros?.[ultimo.id])
          ? item
          : ultimo,
      ).id;
    }

    return (partidos.find((item) => item.date && item.date >= hoy) ?? partidos[0])
      .id;
  }, [cargando, partidos, store.tableros, hoy, calendarioBs, ahora, proximoId]);

  const elegido = pedido || porDefecto;

  const setElegido = setPedido;

  /* Dentro de cada grupo, por fecha ascendente (antes salían J09, J10, J11, J06…). */
  const porFechaPartido = (a: MatchMeta, b: MatchMeta) =>
    (a.date || "").localeCompare(b.date || "") || a.id.localeCompare(b.id);

  /* Sin el año (30/10/2026, expertos): toda la temporada cae en él y en el
     móvil cortaba la opción en «J10 · 31 oct 2026 · vs Cartagena · próximo · 1…». */
  const etiquetaOpcion = (item: MatchMeta) =>
    `${etiquetaPartido(item, fechasReales, true).replace(/(\d{1,2} [a-zé]+\.?) \d{4}/i, "$1")}${item.id === proximoId ? " · próximo" : ""}`;

  const esJugado = (item: MatchMeta) =>
    item.id !== proximoId &&
    (jornadaJugada > 0 && numeroDePartido(item) > 0 ? numeroDePartido(item) <= jornadaJugada : Boolean(item.date) && (item.date as string) < hoy);

  const partido = useMemo(
    () => partidos.find((item) => item.id === elegido) ?? null,
    [partidos, elegido],
  );

  /*
  | El tablero se pone al día con la plantilla al leerlo, no al guardarlo: si
  | el dibujo de una acción ha cambiado —la barrera pasa a cinco, una fila se
  | abre porque las chapas se tapaban—, la jornada montada hace semanas se abre
  | ya corregida, y lo mismo sale al exportar. Ver `normalizaTablero`.
  */
  /* Lo aprendido, con los puestos que han cambiado de nombre ya traducidos:
     si no, renombrar uno borraría de golpe quién lo hace desde agosto. */
  const memoriaAlDia = useMemo(
    () => normalizaMemoria(store.memoria ?? {}),
    [store.memoria],
  );

  const tablero: TableroPizarra | null = useMemo(() => {
    if (!partido) return null;

    const guardado = store.tableros?.[partido.id];

    return guardado
      ? normalizaTablero(guardado)
      : tableroVacio(partido.id, partido.opponent, store.textos);
  }, [store.tableros, store.textos, partido]);

  /** El último partido anterior a éste que ya tenga tablero montado. */
  const anterior = useMemo(() => {
    if (!partido) return null;

    const indice = partidos.findIndex((item) => item.id === partido.id);

    for (let i = indice - 1; i >= 0; i -= 1) {
      if (store.tableros?.[partidos[i].id]) return partidos[i];
    }

    return null;
  }, [partido, partidos, store.tableros]);

  const guardado = Boolean(partido && store.tableros?.[partido.id]);

  /* Mientras el documento no ha llegado, «sin empezar» no es verdad: puede
     haber trabajo guardado. Ni el aviso ni «Copiar de…» salen hasta entonces. */
  const leyendo = status === "loading";

  /*
  | 14/12/2026 (fútbol): en un aparato sin copia, la lectura del servidor puede
  | tardar (Supabase en frío). A los 8 s el aviso deja de ser un «Cargando…»
  | sin fin y ofrece reintentar.
  */
  const [lento, setLento] = useState(false);

  useEffect(() => {
    if (!leyendo) return;

    const t = window.setTimeout(() => setLento(true), 8000);

    return () => {
      window.clearTimeout(t);
      setLento(false);
    };
  }, [leyendo]);

  /* --------------------------- JORNADA ----------------------------- */

  const jornada = useMemo(() => {
    if (!tablero) return null;

    return buscaJornada(jornadas, {
      rivalId: tablero.rivalId,
      rival: tablero.rival,
      fecha: partido?.date,
    });
  }, [jornadas, tablero, partido]);

  /*
  | El selector de jornada con orden: primero la de la pizarra y las dos que
  | vienen detrás, luego el resto de la temporada por fecha y, al final, las
  | ya jugadas hace tiempo (antes salían en el orden de la hoja: J06→J38→J01-J05).
  */
  const gruposJornada = useMemo(() => {
    const porFecha = (a: JornadaRival, b: JornadaRival) =>
      (a.fecha || "9999").localeCompare(b.fecha || "9999") || a.id.localeCompare(b.id);
    /* 21/11/2026: con BeSoccer manda la jornada (la última jugada), no la fecha de la hoja. */
    const yaJugada = (item: JornadaRival) =>
      jornadaJugada > 0 && Number(item.jornada) > 0 ? Number(item.jornada) <= jornadaJugada : Boolean(item.fecha) && item.fecha < hoy;
    const jugadas = jornadas.filter(yaJugada).sort(porFecha);
    const proximas = jornadas.filter((item) => !yaJugada(item)).sort(porFecha);
    const laProxima = jornadaProx ? proximas.find((item) => Number(item.jornada) === jornadaProx) : undefined;

    return { jugadas, proximas, siguienteId: laProxima?.id ?? proximas.find((item) => item.fecha)?.id ?? "" };
  }, [jornadas, hoy, jornadaJugada, jornadaProx]);

  /** Atada a mano: manda sobre el parecido de nombres. */
  const atada = Boolean(tablero?.rivalId);

  /* Cada rival sale dos veces en la liga —ida y vuelta—, y en la lista de
     ayuda del nombre basta con una. */
  const rivalesDeLaHoja = useMemo(
    () => [...new Set(jornadas.map((item) => item.equipo).filter(Boolean))],
    [jornadas],
  );

  /* ---------------------------- MUTACIÓN --------------------------- */

  /*
  | SE ESCRIBE SOBRE EL TABLERO YA PUESTO AL DÍA, NO SOBRE EL GUARDADO
  |
  | La pantalla pinta `normalizaTablero(guardado)`, pero los cambios se
  | aplicaban sobre el guardado tal cual. Mientras la `rev` de la plantilla
  | fuera por delante de la de la jornada, eso dejaba las fichas clavadas: se
  | arrastraba una, el cambio se guardaba con la `rev` vieja, la siguiente
  | lectura volvía a llamar a `normalizaTablero` y la devolvía a su sitio de
  | plantilla. En la práctica, cada vez que se cambiaba el dibujo de una acción
  | las jornadas ya montadas se quedaban sin poder moverse.
  |
  | Poniéndolo al día ANTES de tocarlo, el primer cambio consolida la
  | recolocación y a partir de ahí la jornada se mueve como cualquier otra.
  | `normalizaTablero` devuelve el mismo objeto si no hay nada que cambiar, así
  | que en una jornada al día esto no cuesta nada.
  */
  const tableroAlDia = useCallback(
    (actual: PizarraStore, partidoId: string, rival: string) =>
      normalizaTablero(
        actual.tableros?.[partidoId] ??
          tableroVacio(partidoId, rival, actual.textos),
      ),
    [],
  );

  /*
  | DESHACER Y REHACER
  |
  | Se guardan las diapositivas de antes de cada cambio —no el documento
  | entero: el histórico de versiones y lo aprendido no se deshacen con
  | Ctrl+Z—, y sólo de la jornada abierta. Un gesto es UN paso: arrastrar una
  | cara son cien escrituras y se deshace de una vez. Lo mismo al escribir un
  | título o al afinar con las flechas: los cambios seguidos de la misma cosa
  | se juntan mientras no pasen dos segundos.
  |
  | Las pilas viven en refs (no se pintan); lo que se pinta son sus largos,
  | que van en estado para que los botones se enciendan y se apaguen.
  */
  const pilas = useRef<{
    partido: string;
    atras: SlidePizarra[][];
    adelante: SlidePizarra[][];
  }>({ partido: "", atras: [], adelante: [] });

  const ultimoPaso = useRef<{ clave: string; cuando: number }>({ clave: "", cuando: 0 });

  /* Con el partido de la pila: al cambiar de partido, los botones no se quedan encendidos con lo del anterior. */
  const [hayDeshacer, setHayDeshacer] = useState({ partido: "", atras: 0, adelante: 0 });

  const cuentaPilas = useCallback(() => {
    setHayDeshacer({
      partido: pilas.current.partido,
      atras: pilas.current.atras.length,
      adelante: pilas.current.adelante.length,
    });
  }, []);

  /** Apunta las diapositivas de ahora antes de un cambio. */
  const anotaPaso = useCallback(
    (clave?: string) => {
      if (!partido || !tablero) return;

      const pila = pilas.current;

      if (pila.partido !== partido.id) {
        pilas.current = { partido: partido.id, atras: [], adelante: [] };
        /* La clave del último gesto era del otro partido: no puede juntar el primero de éste. */
        ultimoPaso.current = { clave: "", cuando: 0 };
      }

      const ahora = Date.now();
      const previo = ultimoPaso.current;

      const junta =
        clave != null &&
        clave === previo.clave &&
        (clave.startsWith("gesto:") || ahora - previo.cuando < 2000);

      ultimoPaso.current = { clave: clave ?? "", cuando: ahora };

      if (junta) return;

      const { atras } = pilas.current;

      if (atras[atras.length - 1] !== tablero.slides) {
        atras.push(tablero.slides);

        if (atras.length > 80) atras.shift();
      }

      pilas.current.adelante = [];
      cuentaPilas();
    },
    [partido, tablero, cuentaPilas],
  );

  const mutaTablero = useCallback(
    (
      fn: (actual: TableroPizarra) => TableroPizarra,
      clave?: string,
      /* Lo que sólo toca el histórico de versiones: ni es un paso ni borra el rehacer. */
      sinPaso = false,
    ) => {
      if (!partido) return;

      if (!sinPaso) anotaPaso(clave);

      setStore((actual) => {
        const base = tableroAlDia(actual, partido.id, partido.opponent);

        return {
          ...actual,
          tableros: { ...actual.tableros, [partido.id]: fn(base) },
        };
      });
    },
    [tableroAlDia, partido, setStore, anotaPaso],
  );

  /** Pone unas diapositivas guardadas en la pila, sin anotar paso. */
  const ponSlides = useCallback(
    (slides: SlidePizarra[]) => {
      if (!partido) return;

      setStore((actual) => ({
        ...actual,
        tableros: {
          ...actual.tableros,
          [partido.id]: {
            ...tableroAlDia(actual, partido.id, partido.opponent),
            slides,
            actualizado: new Date().toISOString(),
          },
        },
      }));
    },
    [partido, setStore, tableroAlDia],
  );

  const deshaz = useCallback(() => {
    if (!partido || !tablero || pilas.current.partido !== partido.id) return;

    const { atras, adelante } = pilas.current;

    let previo = atras.pop();

    /* Los cambios que no tocaron las diapositivas (fijar una versión) dejan
       pasos iguales a lo que hay: se saltan. */
    while (previo && previo === tablero.slides) previo = atras.pop();

    if (previo) {
      adelante.push(tablero.slides);
      ultimoPaso.current = { clave: "", cuando: 0 };
      ponSlides(previo);
    }

    cuentaPilas();
  }, [partido, tablero, ponSlides, cuentaPilas]);

  const rehaz = useCallback(() => {
    if (!partido || !tablero || pilas.current.partido !== partido.id) return;

    const { atras, adelante } = pilas.current;

    const siguiente = adelante.pop();

    if (siguiente) {
      atras.push(tablero.slides);
      ultimoPaso.current = { clave: "", cuando: 0 };
      ponSlides(siguiente);
    }

    cuentaPilas();
  }, [partido, tablero, ponSlides, cuentaPilas]);

  /* Cada gesto del tablero (arrastrar, tirar de una flecha) es un paso. */
  const gesto = useRef(0);

  /* Ver `mueveFicha`: las carreras que se lleva la cara del gesto o de las flechas en curso. */
  const llevadas = useRef<{ clave: string; id: string; trazos: Set<string> } | null>(null);

  const pasoNuevo = useCallback(() => {
    gesto.current += 1;
  }, []);

  /* ---------------------- RIVAL Y JORNADA -------------------------- */

  /*
  | El nombre del rival es del tablero, no del calendario. Se escribe donde se
  | va a leer —la diapositiva se proyecta y se imprime—, así que hay que poder
  | corregir lo que trae la hoja sin tocar la hoja.
  */
  const cambiaRival = useCallback(
    (valor: string) => {
      mutaTablero((actual) => ({
        ...actual,
        rival: valor,
        actualizado: new Date().toISOString(),
      }));
    },
    [mutaTablero],
  );

  /** Ata el tablero a una fila de la hoja RIVALES, o lo suelta con "". */
  const ata = useCallback(
    (id: string) => {
      const elegida = jornadas.find((item) => item.id === id) ?? null;

      mutaTablero((actual) => ({
        ...actual,
        rivalId: elegida?.id ?? "",
        jornada: elegida?.jornada ?? "",
        /* El nombre escrito a mano no se pisa: se rellena si estaba vacío. */
        rival: actual.rival.trim() || elegida?.equipo || "",
        actualizado: new Date().toISOString(),
      }));

      if (elegida) toast.success(`Atada a ${etiquetaJornada(elegida)}`);
    },
    [jornadas, mutaTablero],
  );

  /* Un tablero atado a la jornada de OTRO rival (la del Cartagena se quedó
     con el plan del Algeciras al copiarla, antes del 26/10/2026) se reata
     solo al partido que se está viendo. */
  useEffect(() => {
    if (leyendo || !partido || !tablero?.rivalId || !jornadas.length) return;

    const atadaA = jornadas.find((item) => item.id === tablero.rivalId);

    if (!atadaA || mismoEquipo(atadaA.equipo, partido.opponent)) return;

    const buena =
      jornadas.find((item) => `riv-${item.id}` === partido.id) ??
      buscaJornada(jornadas, { rival: partido.opponent, fecha: partido.date });

    if (buena && mismoEquipo(buena.equipo, partido.opponent)) ata(buena.id);
  }, [leyendo, partido, tablero?.rivalId, jornadas, ata]);

  const [pedida, setPedida] = useState(0);

  /* Quitar la última diapositiva deja el índice fuera de la lista: se acota
     aquí en vez de corregirlo en un efecto. */
  const activa = tablero
    ? Math.min(pedida, Math.max(0, tablero.slides.length - 1))
    : 0;

  const slide: SlidePizarra | null = tablero?.slides[activa] ?? null;

  /* La diapositiva pedida por enlace, una sola vez, en cuanto está su tablero (ajuste en el render, sin efecto). */
  if (plantillaPedida && tablero && pedido && elegido === pedido) {
    const indice = tablero.slides.findIndex((una) => una.plantilla === plantillaPedida);

    if (indice >= 0) setPedida(indice);
    setPlantillaPedida("");
  }

  /*
  | 12/11/2026 (el analista: «que los nombres de las consignas cambien según
  | se seleccionen unos jugadores u otros»): si el cambio pone a otro jugador
  | en una ficha de la diapositiva —el selector, soltar una cara sobre otra,
  | la propuesta de marcas, el grupo entero— y no ha tocado los textos, sus
  | menciones en las consignas pasan a decir el nombre del que entra. Va en
  | el mismo paso: Ctrl+Z lo deshace todo. Ver `lib/abp/menciones.ts`.
  */
  const mutaSlide = useCallback(
    (fn: (actual: SlidePizarra) => SlidePizarra, clave?: string) =>
      mutaTablero(
        (actual) => ({
          ...actual,
          slides: actual.slides.map((item, indice) =>
            indice === activa ? enlazaNombres(item, fn(item), players) : item,
          ),
        }),
        clave,
      ),
    [mutaTablero, activa, players],
  );

  /*
  | «Poner su defensa» (ronda del sobresaliente, 21/10/2026): coloca al rival
  | como defiende esta acción según su scouting y con el dorsal de sus mejores
  | por alto. Sólo lee; las chapas quedan como cualquier rival dibujado, y la
  | colocación se deshace con Ctrl+Z.
  */
  const [poniendoDefensa, setPoniendoDefensa] = useState(false);
  /* 27/12/2026: en el móvil las herramientas de edición van plegadas (se abre en lectura). */
  const [editarMovil, setEditarMovil] = useState(false);

  /*
  | 27/12/2026 (fútbol): en las diapositivas defensivas, lo que más hace el
  | rival en esa acción (lanzador, zona de caída, rematador y cuántas), del
  | mismo scouting que «Su balón parado» y «Poner su defensa». Sólo lectura:
  | se pide una vez por rival y sólo con una defensiva abierta.
  */
  const equipoRival = tablero?.rival || partido?.opponent || "";
  const familiaDefensiva = slide ? FAMILIA_DEFENSIVA[slide.plantilla] : undefined;
  const [scoutRival, setScoutRival] = useState<{ equipo: string; acciones: RivalScoutAction[] } | null>(null);
  const scoutCargado = scoutRival?.equipo === equipoRival;

  useEffect(() => {
    if (!familiaDefensiva || !equipoRival || scoutCargado) return;

    let vivo = true;

    void fetch(`/api/docs?key=${SCOUT_DOC_KEY}`)
      .then((respuesta) => (respuesta.ok ? respuesta.json() : null))
      .catch(() => null)
      .then((doc) => {
        if (vivo) setScoutRival({ equipo: equipoRival, acciones: actionsOf(doc?.data ?? null, equipoRival) });
      });

    return () => {
      vivo = false;
    };
  }, [familiaDefensiva, equipoRival, scoutCargado]);

  const resumenDelRival = familiaDefensiva && scoutCargado && scoutRival ? resumenRival(scoutRival.acciones, familiaDefensiva) : null;
  const cuentaRival = resumenDelRival ? `${resumenDelRival.n} ${resumenDelRival.n === 1 ? "acción" : "acciones"} de su scouting` : "";
  const partesRival = resumenDelRival
    ? [
        resumenDelRival.lanzador ? `lanza ${resumenDelRival.lanzador.valor} (${resumenDelRival.lanzador.veces} de ${resumenDelRival.n})` : "",
        resumenDelRival.zona ? `cae en ${resumenDelRival.zona.valor.toLowerCase()} (${resumenDelRival.zona.veces} de ${resumenDelRival.n})` : "",
        resumenDelRival.rematador ? `remata ${resumenDelRival.rematador.valor} (${resumenDelRival.rematador.veces})` : "",
      ].filter(Boolean)
    : [];

  const ponSuDefensa = useCallback(async () => {
    if (!slide) return;

    const familia = familiaDePlantilla(slide.plantilla);
    const equipo = tablero?.rival || partido?.opponent || "";

    if (!familia || !equipo) return;

    setPoniendoDefensa(true);

    const aviso = toast.loading(`Leyendo cómo defiende ${equipo}…`);

    try {
      const [scout, plantillas] = await Promise.all([
        fetch(`/api/docs?key=${SCOUT_DOC_KEY}`, { cache: "no-store" })
          .then((respuesta) => (respuesta.ok ? respuesta.json() : null))
          .catch(() => null),
        traeJson<unknown>("/api/rivals?action=rivalesPlantillas").catch(() => []),
        cargaAlturasBesoccer(),
      ]);

      const estructura = estructuraDefensiva(actionsOf(scout?.data ?? null, equipo), familia);
      const cabeceadores = susCabeceadores(buildAerialThreats(plantillas, [], equipo));
      const hecho = colocaDefensa(slide.plantilla, slide.fichas.filter(enElCampo), estructura, cabeceadores, equipo);

      if (!hecho) {
        toast.info(
          `De ${equipo} no hay registrado cómo defiende esta acción ni rematadores de ABP: colócalos a mano con la R.`,
          { id: aviso },
        );

        return;
      }

      const pisados = slide.rivales?.length ?? 0;

      mutaSlide((actual) => ({ ...actual, rivales: hecho.rivales }), "rivales:defensa");
      toast.success(
        pisados ? `${hecho.aviso} Sustituye a los ${pisados} rivales que había; Ctrl+Z los recupera.` : hecho.aviso,
        { id: aviso, duration: 9_000 },
      );
    } finally {
      setPoniendoDefensa(false);
    }
  }, [slide, tablero?.rival, partido?.opponent, mutaSlide]);

  /* ---------------------- CARRERAS Y BALÓN ------------------------- */

  const [herramienta, setHerramienta] = useState<Herramienta>("mover");
  const [fase, setFase] = useState<FaseTrazo>(1);
  const [trazoElegido, setTrazoElegido] = useState<string | null>(null);
  const [rivalElegido, setRivalElegido] = useState<string | null>(null);

  const rivalEnMano = useMemo(
    () => (slide?.rivales ?? []).find((rival) => rival.id === rivalElegido) ?? null,
    [slide, rivalElegido],
  );

  const creaRival = useCallback(
    (rival: RivalPizarra) => {
      mutaSlide((actual) => ({ ...actual, rivales: [...(actual.rivales ?? []), rival] }));
      setRivalElegido(rival.id);
    },
    [mutaSlide],
  );

  const cambiaRivalDibujado = useCallback(
    (id: string, cambio: Partial<RivalPizarra>, clave?: string) =>
      mutaSlide(
        (actual) => ({
          ...actual,
          rivales: (actual.rivales ?? []).map((rival) =>
            rival.id === id ? { ...rival, ...cambio } : rival,
          ),
        }),
        clave,
      ),
    [mutaSlide],
  );

  const quitaRivalDibujado = useCallback(
    (id: string) => {
      mutaSlide((actual) => ({
        ...actual,
        rivales: (actual.rivales ?? []).filter((rival) => rival.id !== id),
      }));
      setRivalElegido(null);
    },
    [mutaSlide],
  );

  const trazos = useMemo(() => slide?.trazos ?? [], [slide]);

  const trazoEnMano = useMemo(
    () => trazos.find((trazo) => trazo.id === trazoElegido) ?? null,
    [trazos, trazoElegido],
  );

  const creaTrazo = useCallback(
    (trazo: TrazoPizarra) => {
      /* `ataduras`: lo dibujado desde ahora no lo recoloca la reparación de las carreras sueltas. */
      mutaSlide((actual) => ({ ...actual, ataduras: actual.ataduras ?? ATADURAS, trazos: [...(actual.trazos ?? []), trazo] }));
      llevadas.current = null;

      /* Recién dibujado queda elegido: lo normal es curvarlo o cambiarle la
         fase justo después. La herramienta sigue en la mano para el siguiente. */
      setTrazoElegido(trazo.id);
    },
    [mutaSlide],
  );

  const cambiaTrazo = useCallback(
    (id: string, cambio: Partial<TrazoPizarra>, clave?: string) =>
      mutaSlide(
        (actual) => ({
          ...actual,
          trazos: (actual.trazos ?? []).map((trazo) => {
            if (trazo.id !== id) return trazo;

            const nuevo = { ...trazo, ...cambio };

            /* «Enderezar» manda el control a undefined: se quita la clave. */
            if (nuevo.cx == null || nuevo.cy == null) {
              delete nuevo.cx;
              delete nuevo.cy;
            }

            return nuevo;
          }),
        }),
        clave,
      ),
    [mutaSlide],
  );

  const borraTrazo = useCallback(
    (id: string) => {
      mutaSlide((actual) => ({
        ...actual,
        trazos: (actual.trazos ?? []).filter((trazo) => trazo.id !== id),
      }));
      llevadas.current = null;

      setTrazoElegido(null);
    },
    [mutaSlide],
  );

  /**
   * Mueve una cara y, con ella, las flechas que salen de sus pies.
   * La clave del gesto junta el arrastre entero en un paso de deshacer.
   */
  /*
  | Las carreras que se lleva la cara que se arrastra, anotadas al primer
  | movimiento del gesto (12/11/2026). Por posición a secas, al pasar por
  | encima de otra cara se llevaba también las suyas.
  */

  const mueveFicha = useCallback(
    (id: string, x: number, y: number, clave: string) =>
      mutaSlide((actual) => {
        const antes = actual.fichas.find((ficha) => ficha.id === id);

        if (!antes || (antes.x === x && antes.y === y)) return actual;

        /* Arrastre o flechas del teclado: las suyas se anotan al empezar (al dibujar o borrar una se vuelven a anotar). */
        const anclada = clave.startsWith("gesto:") || clave.startsWith("tecla:");

        if (anclada && (llevadas.current?.clave !== clave || llevadas.current.id !== id)) {
          llevadas.current = { clave, id, trazos: trazosQueSalenDe(actual.trazos, antes) };
        }

        const suyas = anclada ? llevadas.current?.trazos : undefined;

        const movidos = arrastraTrazos(actual.trazos, antes, { x, y }, suyas);

        return {
          ...actual,
          fichas: actual.fichas.map((ficha) =>
            ficha.id === id ? { ...ficha, x, y } : ficha,
          ),
          ...(movidos ? { trazos: movidos } : {}),
        };
      }, clave),
    [mutaSlide],
  );

  /* ------------------------- REPRODUCIR ---------------------------- */

  const fases = fasesDe(trazos);

  const {
    tiempo: tiempoReloj,
    reproduce: reproduceReloj,
    para: paraReloj,
  } = useReproduccionAbp(fases);

  /* De qué diapositiva es lo que se reproduce: cambiar de diapositiva lo
     deja atrás sin tener que pararlo en cada sitio que cambia la activa. */
  const [reproducida, setReproducida] = useState<string | null>(null);

  const tiempo = slide && reproducida === slide.id ? tiempoReloj : null;

  const reproduce = useCallback(() => {
    if (!slide || fases === 0) return;

    setReproducida(slide.id);
    setTrazoElegido(null);
    reproduceReloj();
  }, [slide, fases, reproduceReloj]);

  const paraReproduccion = useCallback(() => {
    setReproducida(null);
    paraReloj();
  }, [paraReloj]);

  /* Al acabar se queda un momento en la foto final y vuelve a la fija. */
  useEffect(() => {
    if (tiempo == null || tiempo < fases) return;

    const vuelta = setTimeout(paraReproduccion, 1800);

    return () => clearTimeout(vuelta);
  }, [tiempo, fases, paraReproduccion]);

  /* Cambiar de diapositiva a media reproducción la para: si no, el reloj seguía y al volver salía la foto final con las flechas bloqueadas. */
  useEffect(() => {
    if (!reproducida || slide?.id === reproducida) return;

    const corta = setTimeout(paraReproduccion, 0);

    return () => clearTimeout(corta);
  }, [slide?.id, reproducida, paraReproduccion]);

  /* ---------------------------- TECLADO ---------------------------- */

  /*
  | Los atajos de la pizarra. No se atienden escribiendo en un campo, con un
  | diálogo abierto ni con el proyector delante (que tiene los suyos).
  */
  const teclado = useRef<(event: KeyboardEvent) => void>(() => undefined);

  useEffect(() => {
    const atiende = (event: KeyboardEvent) => teclado.current(event);

    window.addEventListener("keydown", atiende);

    return () => window.removeEventListener("keydown", atiende);
  }, []);

  /* ------------------------- PROYECTOR ----------------------------- */

  const [proyectando, setProyectando] = useState<number | null>(null);
  /* La chuleta de atajos de la barra de dibujo («?»). */
  const [atajos, setAtajos] = useState(false);
  /* En el móvil la cabecera de «de quién es» va plegada: el campo antes que los datos. */
  const [cabeceraAbierta, setCabeceraAbierta] = useState(false);

  /* ---------------------- TEXTOS DE LA SLIDE ----------------------- */

  /*
  | Reescribir un rótulo cambia SÓLO esta jornada. Es lo que se quiere casi
  | siempre —la mitad de los cambios son para el rival de esta semana—, y por
  | eso no hay que elegir nada para hacerlo. Lo que sí es una decisión es que el
  | cambio valga de aquí en adelante: eso es un botón aparte, y lo que hace es
  | dejar los textos de esta diapositiva como los que heredarán las jornadas
  | que se creen después. Las ya montadas no se tocan.
  */
  const cambiaTexto = useCallback(
    (fn: (textos: TextosSlide) => TextosSlide) =>
      mutaSlide((actual) => ({ ...actual, textos: fn(actual.textos ?? {}) })),
    [mutaSlide],
  );

  const dejaParaLasSiguientes = useCallback(
    (slide: SlidePizarra) => {
      setStore((actual) => ({
        ...actual,
        textos: { ...actual.textos, [slide.plantilla]: textosDeSlide(slide) },
      }));

      toast.success("Guardado para las siguientes jornadas", {
        description: `«${slide.titulo}» saldrá así en los partidos que montes a partir de ahora.`,
      });
    },
    [setStore],
  );

  /*
  | Un texto escrito sobre la propia diapositiva (31/10/2026). Cambia esta
  | jornada, como el panel, y ofrece al momento dejarlo para las siguientes:
  | lo que se guarda es la diapositiva tal y como queda, no sólo ese rótulo.
  */
  const cambiaTextoEnSitio = useCallback(
    (cambio: CambioTexto) => {
      if (!slide || !partido) return;

      const slideId = slide.id;
      const partidoId = partido.id;
      const rival = partido.opponent;

      mutaSlide((actual) => conTexto(actual, cambio));

      toast("Cambiado en esta jornada", {
        id: "texto-en-sitio",
        description: "Las jornadas que montes a partir de ahora siguen con el de siempre.",
        action: {
          label: "Usar también en las siguientes",
          onClick: () => {
            setStore((actual) => {
              const hecho = tableroAlDia(actual, partidoId, rival).slides.find((item) => item.id === slideId);

              if (!hecho) return actual;

              return {
                ...actual,
                textos: { ...actual.textos, [hecho.plantilla]: textosDeSlide(hecho) },
              };
            });

            toast.success("Guardado para las siguientes jornadas", { id: "texto-en-sitio" });
          },
        },
      });
    },
    [slide, partido, mutaSlide, setStore, tableroAlDia],
  );

  const vuelveALaPlantilla = useCallback(
    (slide: SlidePizarra) => {
      mutaSlide(sinTextosPropios);

      setStore((actual) => {
        if (!actual.textos?.[slide.plantilla]) return actual;

        const { [slide.plantilla]: _fuera, ...resto } = actual.textos;

        return { ...actual, textos: resto };
      });

      toast("Textos devueltos a los de la plantilla");
    },
    [mutaSlide, setStore],
  );

  /* -------------------------- JUGADORES ---------------------------- */

  const porId = useMemo(
    () => new Map(players.map((player) => [player.id, player])),
    [players],
  );

  /*
  | EL ONCE DE LA PIZARRA TÁCTICA (30/10/2026)
  |
  | «Colocar» sólo pone a los once de la pizarra táctica, que es el once de
  | toda la app. Quien está en las diapositivas y no en ese once se avisa
  | arriba, con un botón para cambiarlo. Sin tablero de onces (o con menos de
  | siete casados), se coloca con toda la plantilla, como antes.
  */
  const [onceTactica, setOnceTactica] = useState<OnceDeLaPizarra | null>(null);

  useEffect(() => {
    let vivo = true;

    void onceDeLaPizarra()
      .then((o) => {
        if (vivo) setOnceTactica(o);
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
    };
  }, []);

  const delOnce = useMemo(() => {
    const ids = onceTactica ? idsDelOnce(onceTactica, players) : [];
    return ids.length >= 7 ? ids : [];
  }, [onceTactica, players]);

  /* El portero del once: bajo palos en las defensivas del proyector (su cara, no «POR»). */
  const porteroOnce = useMemo(() => delOnce.find((id) => esPortero(porId.get(id))) ?? null, [delOnce, porId]);

  const disponibles = useMemo(
    () => new Set(delOnce.length > 0 ? delOnce : players.map((player) => player.id)),
    [delOnce, players],
  );

  /* En las diapositivas pero no en el once de la pizarra táctica. */
  const fueraDelOnce = useMemo(() => {
    if (!tablero || delOnce.length === 0) return [];
    const enOnce = new Set(delOnce);
    return jugadoresDelTablero(tablero).filter((item) => !enOnce.has(item.playerId)).map((item) => item.playerId);
  }, [tablero, delOnce]);

  /* Los mismos, con en cuántas diapositivas salen: el aviso de la cabecera de «Diapositivas». */
  const fueraConCuenta = useMemo(() => {
    if (!tablero || fueraDelOnce.length === 0) return [] as { playerId: string; slides: number }[];
    const fuera = new Set(fueraDelOnce);
    return jugadoresDelTablero(tablero).filter((item) => fuera.has(item.playerId));
  }, [tablero, fueraDelOnce]);

  /*
  | Los textos que nombran a alguien fuera del once (31/10/2026): las consignas
  | y los rótulos son texto libre y no cambiaban con las fichas.
  */
  const textosFuera = useMemo(() => {
    if (!tablero || delOnce.length === 0) return [];
    return mencionesFuera(tablero, players, new Set(delOnce));
  }, [tablero, delOnce, players]);

  /*
  | «Poner el once en la pizarra»: cada uno de fuera, por uno del once que no
  | esté aún en la pizarra y sea de su misma línea (portero, defensa, medio,
  | delantero). Lo que no tiene pareja clara se queda para «Cambiarlos».
  */
  /*
  | Pura sobre el tablero que se le pase (12/11/2026): «Copiar de J11 y poner
  | el once» la necesita sobre la copia recién hecha, antes de que llegue al
  | estado.
  */
  const parejasDe = useCallback((tab: TableroPizarra) => {
    if (delOnce.length === 0) return [] as { sale: string; entra: string; soloTexto: boolean }[];

    const enOnce = new Set(delOnce);
    const fueraDelOnce = jugadoresDelTablero(tab).filter((item) => !enOnce.has(item.playerId)).map((item) => item.playerId);
    const textosFuera = mencionesFuera(tab, players, enOnce);
    const enPizarra = new Set(jugadoresDelTablero(tab).map((item) => item.playerId));
    const libres = delOnce.filter((id) => !enPizarra.has(id));
    const linea = (id: string) => {
      const puesto = String(porId.get(id)?.posicion ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      const numero = Number(puesto);

      if (/portero/.test(puesto) || numero === 1 || numero === 13) return "portero";
      if (/lateral|central|carrilero|defensa/.test(puesto) || [2, 3, 4, 5].includes(numero)) return "defensa";
      if (/pivote|interior|medio|mediapunta|volante/.test(puesto) || [6, 8, 10].includes(numero)) return "medio";
      if (/extremo|delantero|punta/.test(puesto) || [7, 9, 11].includes(numero)) return "delantero";

      return "";
    };
    const salen = [
      ...fueraDelOnce.map((sale) => ({ sale, soloTexto: false })),
      ...textosFuera.filter((m) => !fueraDelOnce.includes(m.playerId)).map((m) => ({ sale: m.playerId, soloTexto: true })),
    ];
    const parejas: { sale: string; entra: string; soloTexto: boolean }[] = [];

    for (const { sale, soloTexto } of salen) {
      const suya = linea(sale);
      const indice = libres.findIndex((id) => suya && linea(id) === suya);

      if (indice < 0) continue;

      parejas.push({ sale, entra: libres[indice], soloTexto });
      libres.splice(indice, 1);
    }

    return parejas;
  }, [delOnce, players, porId]);

  const parejasDelOnce = useMemo(() => (tablero ? parejasDe(tablero) : []), [tablero, parejasDe]);

  /* --------------------------- PUESTOS ----------------------------- */

  const [editando, setEditando] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  /* «Tal cual» (13/11/2026): la lámina de la pantalla, fotografiada sin rehacer nada. */
  const laminaPantalla = useRef<HTMLDivElement>(null);

  /*
  | Lo que conviene mirar antes de exportar (12/11/2026, jueces): nombres de
  | las consignas que no tienen ficha en su lámina («Rachad», «Rober») y
  | variantes con las consignas copiadas de otra. No bloquea: se dice en el
  | menú «Exportar», encima de las opciones.
  */
  /* 20/11/2026 (jueces, ronda 5): los avisos de la convocatoria, también junto
     a «Exportar»; abajo, bajo la pizarra, quedaban fuera del recorrido de quien exporta. */
  const avisosConvocatoria = useMemo(() => {
    if (!tablero || tablero.slides.length < 2) return 0;

    const lista = players.map((player) => ({ id: player.id, nombre: player.nombre, apodo: player.apodo }));
    const revision = revisaTablero(tablero);

    return (
      revision.gazapos.reduce((n, gazapo) => n + gazapo.falta.length, 0) +
      tablero.slides.reduce(
        (n, item) => n + cruzadosDe(item, lista).length + (item.fichas.length ? consignasSinPuesto(item, lista).length : 0),
        0,
      )
    );
  }, [tablero, players]);

  const avisosAlExportar = useMemo(() => {
    if (!tablero) return [];

    const lista = players.map((player) => ({ id: player.id, nombre: player.nombre, apodo: player.apodo }));
    const avisos: string[] = [];

    tablero.slides.forEach((item, i) => {
      if (item.fichas.length === 0) return;

      const nombres = consignasSinPuesto(item, lista);

      if (nombres.length) {
        avisos.push(`${i + 1}. ${tituloVisible(tablero.slides, i)}: las consignas nombran a ${nombres.join(", ")}, que no tiene${nombres.length > 1 ? "n" : ""} ficha en esta lámina.`);
      }

      /* 12/11/2026 (jueces): «Cestero saca a corta» con Cestero de rechace largo en la lámina. */
      for (const otro of consignasConOtroPapel(item, lista)) {
        avisos.push(`${i + 1}. ${tituloVisible(tablero.slides, i)}: ${otro}.`);
      }

      /* 20/11/2026 (jueces, ronda 5): «Rematadores: … Sergio» con Sergio en «Saque y corta». */
      for (const cruce of cruzadosDe(item, lista)) {
        avisos.push(
          `${i + 1}. ${tituloVisible(tablero.slides, i)}: las consignas ponen a ${cruce.nombre} en «${cruce.consigna}» y el panel, en «${cruce.panel.toLocaleLowerCase("es-ES")}».`,
        );
      }
    });

    for (const grupo of consignasRepetidas(tablero.slides)) {
      avisos.push(
        `${grupo.map((i) => i + 1).join(" y ")}. ${tituloVisible(tablero.slides, grupo[0])}: las variantes llevan las mismas consignas; cada una debería decir lo suyo. Al exportar, de la segunda en adelante salen las de su lámina (quién hace qué y dónde).`,
      );
    }

    return avisos;
  }, [tablero, players]);

  /*
  | Soltar una cara encima de otra (12/11/2026): se cambian los jugadores y
  | cada sitio conserva su puesto y sus carreras. El arrastrado vuelve a su
  | sitio de salida con las suyas y pasa a ser del otro, y el de debajo pasa a
  | ser del arrastrado: así el que entra corre la línea que ya estaba dibujada.
  | Va en la misma clave del gesto, así que un Ctrl+Z deshace todo.
  */
  const intercambiaFichas = useCallback(
    (id: string, sobre: string, origen: { x: number; y: number }, clave: string) => {
      const cuando = new Date().toISOString();

      /* Lo que se aprende se cuenta FUERA del actualizador (ver la trampa de colocaAutomatico). */
      const a = slide?.fichas.find((ficha) => ficha.id === id);
      const b = slide?.fichas.find((ficha) => ficha.id === sobre);

      const aprendidos =
        a && b
          ? [
              ...(a.puesto ? [{ puesto: a.puesto, playerId: b.playerId }] : []),
              ...(b.puesto ? [{ puesto: b.puesto, playerId: a.playerId }] : []),
            ]
          : [];

      mutaSlide((actual) => {
        const arrastrada = actual.fichas.find((ficha) => ficha.id === id);
        const debajo = actual.fichas.find((ficha) => ficha.id === sobre);

        if (!arrastrada || !debajo) return actual;

        const suyas =
          llevadas.current?.clave === clave && llevadas.current.id === id
            ? llevadas.current.trazos
            : trazosQueSalenDe(actual.trazos, arrastrada);

        const trazos = arrastraTrazos(actual.trazos, arrastrada, origen, suyas);

        return {
          ...actual,
          fichas: actual.fichas.map((ficha) =>
            ficha.id === id
              ? { ...ficha, x: origen.x, y: origen.y, playerId: debajo.playerId }
              : ficha.id === sobre
                ? { ...ficha, playerId: arrastrada.playerId }
                : ficha,
          ),
          ...(trazos ? { trazos } : {}),
        };
      }, clave);

      if (aprendidos.length) {
        setStore((actual) => ({
          ...actual,
          memoria: aprendidos.reduce(
            (memoria, item) => aprende(memoria, item.puesto, item.playerId, cuando),
            normalizaMemoria(actual.memoria ?? {}),
          ),
        }));
      }

      if (a && b) {
        const nombre = (playerId: string) => porId.get(playerId)?.apodo || porId.get(playerId)?.nombre || "jugador";

        toast.success(`Cambiados: ${nombre(a.playerId)} ↔ ${nombre(b.playerId)}`, {
          description: "Cada uno hace lo del sitio en el que queda, con sus carreras. Ctrl + Z lo deshace.",
        });
      }

      setSeleccion(sobre);
    },
    [mutaSlide, setStore, slide, porId],
  );


  const puestoEditado = useMemo<PuestoAbp | null>(
    () =>
      !slide
        ? null
        : editando?.startsWith(CLAVE_SUELTA)
          ? slide.fichas.some((ficha) => ficha.id === editando.slice(CLAVE_SUELTA.length))
            ? { key: editando, code: "FS", label: "Ficha suelta", grupo: CLAVE_SUELTA }
            : null
          : puestoDe(slide, editando),
    [slide, editando],
  );

  /* La ficha elegida, para la barra: quién es y qué puesto ocupa. */
  const fichaElegida = useMemo(() => {
    const ficha = slide?.fichas.find((item) => item.id === seleccion);

    if (!slide || !ficha) return null;

    const player = porId.get(ficha.playerId);
    const puesto = ficha.puesto ? puestoDe(slide, ficha.puesto) : null;

    return {
      nombre: player?.apodo || player?.nombre || "Jugador",
      ...(puesto ? { puesto: `${siglaDe(puesto)} · ${puesto.label}` } : {}),
    };
  }, [slide, seleccion, porId]);

  /*
  | Donde se admiten repetidos, un jugador puede salir en varios sitios, así
  | que la chapa gris del selector los enseña todos: «I1·P2» se lee de un
  | vistazo y guardar la última visita escondería media verdad.
  */
  const ocupadoPor = useMemo(() => {
    const mapa = new Map<string, string>();

    if (!slide) return mapa;

    slide.fichas.forEach((ficha) => {
      const puesto = puestoDe(slide, ficha.puesto);

      /* Lo que se lee en la chapa (la sigla reescrita, si la hay). */
      const code = puesto ? siglaDe(puesto) : "";

      if (!code) return;

      const previo = mapa.get(ficha.playerId);

      mapa.set(ficha.playerId, previo ? `${previo}·${code}` : code);
    });

    return mapa;
  }, [slide]);

  /**
   * Coloca a alguien en un puesto y lo apunta en la memoria.
   *
   * Si el jugador ya estaba en otro puesto de la misma diapositiva se le mueve:
   * duplicarlo dejaría a la misma cara en dos sitios del campo, que es un error
   * de pizarra, no una decisión.
   *
   * En las diapositivas de opciones —las directas— sí es una decisión, y sólo
   * se le mueve si el otro puesto era del mismo sitio: el mismo tirador puede
   * estar en la izquierda y en el penalti, pero no ser el primero y el segundo
   * de la izquierda.
   */
  const asigna = useCallback(
    (puestoKey: string, playerId: string) => {
      if (!slide) return;

      const puesto = puestoDe(slide, puestoKey);

      const repite = admiteRepetidos(slide);

      const cuando = new Date().toISOString();

      /* Una ficha suelta (sin puesto): sólo cambia de quién es, en su sitio y con sus carreras. */
      const suelta = puestoKey.startsWith(CLAVE_SUELTA) ? puestoKey.slice(CLAVE_SUELTA.length) : null;

      if (suelta) {
        mutaSlide((actual) => {
          /* Si el que entra ya estaba en otro sitio, lo deja, y sus carreras vuelven a su puesto. */
          const sin = quitaFichas(actual, (ficha) => ficha.id !== suelta && ficha.playerId === playerId && !repite);

          return { ...sin, fichas: sin.fichas.map((ficha) => (ficha.id === suelta ? { ...ficha, playerId } : ficha)) };
        });
        setEditando(null);

        return;
      }

      mutaSlide((actual) => {
        /* Donde estaba el que sale: sus carreras salen de ahí (ver fichaEnPuesto). */
        const nueva = fichaEnPuesto(actual, playerId, puesto);

        /* El que entra deja su otro puesto de esta diapositiva, y sus carreras vuelven a ese sitio. */
        const sinSuOtra = quitaFichas(
          { ...actual, fichas: actual.fichas.filter((ficha) => ficha.puesto !== puestoKey) },
          (ficha) =>
            ficha.playerId === playerId && (!repite || puestoDe(actual, ficha.puesto)?.grupo === puesto?.grupo),
        );

        return { ...sinSuOtra, fichas: [...sinSuOtra.fichas, nueva] };
      });

      setStore((actual) => ({
        ...actual,
        memoria: aprende(normalizaMemoria(actual.memoria ?? {}), puestoKey, playerId, cuando),
      }));

      setEditando(null);
    },
    [slide, mutaSlide, setStore],
  );

  /**
   * La posición entera, cuando la plantilla dice que se elige de una vez.
   *
   * Pulsar cualquiera de sus huecos —o cualquiera de sus filas del panel— abre
   * el grupo completo: en «directas a portería» se decide quién lanza desde la
   * izquierda, no quién es el segundo de la lista.
   */
  const grupoEditado = useMemo(() => {
    if (!slide || !puestoEditado || !eligeEnGrupo(slide, puestoEditado.grupo)) {
      return null;
    }

    const grupo = gruposDe(slide).find(
      (item) => item.key === puestoEditado.grupo,
    );

    if (!grupo) return null;

    return {
      key: grupo.key,
      label: grupo.label,
      puestos: puestosDeGrupo(slide, grupo.key),
    };
  }, [slide, puestoEditado]);

  /**
   * Guarda los elegidos de una posición, por orden.
   *
   * Se aprende puesto a puesto igual que al asignar de uno en uno, pero **sólo
   * de lo que cambia**: guardar dos veces la misma lista no puede subir el
   * contador de veces de nadie, o «los habituales» acabarían diciendo quién se
   * ha guardado más, no quién ha lanzado más.
   */
  const asignaGrupo = useCallback(
    (puestos: PuestoAbp[], playerIds: string[]) => {
      if (!slide) return;

      const cuando = new Date().toISOString();

      const previos = new Map(
        slide.fichas
          .filter((ficha) => ficha.puesto)
          .map((ficha) => [ficha.puesto as string, ficha.playerId]),
      );

      const nuevos = playerIds
        .slice(0, puestos.length)
        .map((playerId, indice) => ({ puesto: puestos[indice], playerId }))
        .filter(({ puesto, playerId }) => previos.get(puesto.key) !== playerId);

      mutaSlide((actual) => conElegidosDelGrupo(actual, puestos, playerIds));

      if (nuevos.length > 0) {
        setStore((actual) => ({
          ...actual,
          memoria: nuevos.reduce(
            (memoria, { puesto, playerId }) =>
              aprende(memoria, puesto.key, playerId, cuando),
            normalizaMemoria(actual.memoria ?? {}),
          ),
        }));
      }

      setEditando(null);
    },
    [slide, mutaSlide, setStore],
  );

  const vacia = useCallback(
    (puestoKey: string) => {
      const suelta = puestoKey.startsWith(CLAVE_SUELTA) ? puestoKey.slice(CLAVE_SUELTA.length) : null;

      mutaSlide((actual) => quitaFichas(actual, (ficha) => (suelta ? ficha.id === suelta : ficha.puesto === puestoKey)));

      setEditando(null);
    },
    [mutaSlide],
  );

  /* ------------------------ AUTOMÁTICO ----------------------------- */

/*
  | El reparto se calcula ANTES de tocar el estado, no dentro del actualizador.
  | Contando dentro, el aviso se escribía con el contador todavía a cero:
  | React ejecuta el actualizador cuando le conviene —y en desarrollo, dos
  | veces—, así que decía «no hay nada que colocar» justo después de colocar.
  */
  const coloca = useCallback(
    (todas: boolean) => {
      if (!tablero) return;

      const reparto = tablero.slides.map((item, indice) =>
        !todas && indice !== activa
          ? []
          : colocaAutomatico(item, memoriaAlDia, disponibles),
      );

      const puestas = reparto.reduce((total, lista) => total + lista.length, 0);

      if (puestas === 0) {
        toast.info(
          "No hay nada que colocar: o están todos los puestos ocupados o la app todavía no ha visto a nadie en ellos.",
        );

        return;
      }

      mutaTablero((actual) => ({
        ...actual,
        slides: actual.slides.map((item, indice) =>
          reparto[indice]?.length
            ? { ...item, fichas: [...item.fichas, ...reparto[indice]] }
            : item,
        ),
      }));

      toast.success(
        `${puestas} ${puestas === 1 ? "jugador colocado" : "jugadores colocados"} por prioridad`,
      );
    },
    [tablero, mutaTablero, activa, memoriaAlDia, disponibles],
  );

  /*
  | LO QUE SE EXPORTA, CON LOS HUECOS RELLENOS (10/11/2026, jueces)
  |
  | Con la pizarra sin empezar, «Exportar» sacaba láminas con «Asignaciones
  | 0/10» y un solo PDF de jugador (el portero, que entra por el once). El
  | documento sale con los puestos vacíos rellenos como haría «Colocar en
  | todas» —lo aprendido y el once de la pizarra táctica—, sin tocar lo
  | guardado: lo que se ve en la pizarra no cambia hasta que se pulse.
  */
  /*
  | La jornada de lo exportado (12/11/2026, jueces: el PDF de cada jugador
  | decía «de la pizarra de la jornada» y el pie no llevaba la J): la del
  | tablero y, si no la tiene escrita (los de la hoja RIVALES no la traen),
  | la de su fila en la hoja.
  */
  const numeroJornada = useMemo(() => {
    const propia = String(tablero?.jornada ?? "").trim();
    const deLaHoja = /(\d+)/.exec(String(jornada?.jornada ?? ""))?.[1] ?? "";

    return propia || deLaHoja;
  }, [tablero?.jornada, jornada?.jornada]);
  const jornadaPieza = numeroJornada ? `J${numeroJornada.replace(/^j/i, "").padStart(2, "0")}` : undefined;

  const rellenaParaExportar = useCallback(
    (actual: TableroPizarra): TableroPizarra => {
      let puestas = 0;
      const slides = actual.slides.map((item) => {
        const nuevas = colocaAutomatico(item, memoriaAlDia, disponibles);

        puestas += nuevas.length;

        return nuevas.length ? { ...item, fichas: [...item.fichas, ...nuevas] } : item;
      });

      const conJornada = !actual.jornada && numeroJornada ? { jornada: numeroJornada } : null;

      if (!puestas && !conJornada) return actual;

      return { ...actual, ...(puestas ? { slides } : {}), ...conJornada };
    },
    [memoriaAlDia, disponibles, numeroJornada],
  );

  const tableroParaJugadores = useMemo(() => (tablero ? rellenaParaExportar(sinOcultas(tablero)) : null), [tablero, rellenaParaExportar]);
  /* Lo que se exporta: sin las diapositivas ocultas (12/12/2026). `visibles` = sus índices en la pizarra. */
  const tableroExporta = useMemo(() => (tablero ? sinOcultas(tablero) : null), [tablero]);
  const visibles = useMemo(() => (tablero ? tablero.slides.flatMap((s, i) => (s.oculta ? [] : [i])) : []), [tablero]);

  /*
  | Traer la jornada anterior **no borra lo de ésta**: antes de pisar las
  | diapositivas se congela lo que hubiera, y la copia queda anotada en el
  | histórico. Rehacer la semana desde la anterior era justo el momento en el
  | que el pptx se comía el trabajo del martes.
  */
  const copiaDelAnterior = useCallback((conOnce = false) => {
    if (!partido || !anterior) return;

    const origen = store.tableros?.[anterior.id];

    if (!origen) return;

    const cuando = new Date().toISOString();

    /* La jornada del plan de partido es la del partido elegido (J10 · Cartagena),
       no la que arrastrara el tablero ni la de la pizarra de la que se copia.
       Sin fila en la hoja para este partido, queda sin atar y no se enseña el
       plan de otro rival. */
    const delPartido =
      jornadas.find((item) => `riv-${item.id}` === partido.id) ??
      buscaJornada(jornadas, { rival: partido.opponent, fecha: partido.date });

    /* Con el once: las parejas se calculan sobre la copia, no sobre lo de antes,
       y ANTES del setState (contar dentro del actualizador daba cero en el aviso). */
    const parejas = conOnce && tablero ? parejasDe(copiaTablero(origen, tablero, cuando)) : [];
    const cambios = parejas.length;

    mutaTablero((actual) => {
      const conPrevia = tieneFichas(actual.slides)
        ? registraVersion(actual, { cuando, motivo: "previa" })
        : actual;

      let copia: TableroPizarra = { ...copiaTablero(origen, conPrevia, cuando), rivalId: delPartido?.id ?? "", jornada: delPartido?.jornada ?? "" };

      if (conOnce) {
        for (const { sale, entra, soloTexto } of parejas) {
          const sP = porId.get(sale);
          const eP = porId.get(entra);

          if (soloTexto) {
            if (sP && eP) copia = cambiaEnTextosDelTablero(copia, sP, eP, cuando);
            continue;
          }

          copia = cambiaJugador(copia, sale, entra, { cuando, nombres: sP && eP ? { sale: sP, entra: eP } : undefined });
        }
      }

      return registraVersion(copia, {
        cuando,
        motivo: "copia",
        etiqueta: `Traída de ${matchLabel(anterior)}${conOnce ? " con el once" : ""}`,
        forzar: true,
      });
    });

    setPedida(0);

    /* Si alguna consigna heredada no cabe en la sala, se avisa ya. */
    const conAviso = origen.slides.filter((s) => !esPrincipios(s) && avisosConsignas(s.notas).length > 0).length;

    toast.success(`Copiado de ${matchLabel(anterior)}${conOnce && cambios > 0 ? ` y puesto el once (${cambios} ${cambios === 1 ? "cambio" : "cambios"})` : ""}`, {
      description: conAviso
        ? `${conAviso} ${conAviso === 1 ? "diapositiva trae" : "diapositivas traen"} consignas largas o de más: revísalas en «Textos».`
        : undefined,
    });
  }, [partido, anterior, store.tableros, mutaTablero, jornadas, parejasDe, porId, tablero]);

  /* --------------------------- VERSIONES --------------------------- */

  const versiones = useMemo(() => tablero?.versiones ?? [], [tablero]);

  const huellaActual = useMemo(
    () => (tablero ? huellaTablero(tablero.rival, tablero.slides) : ""),
    [tablero],
  );

  /*
  | Qué versión es exactamente la que se está viendo.
  |
  | Se compara con TODAS y no sólo con la última: al restaurar la del martes, la
  | pizarra vuelve a ser esa, y decir que hay cambios sin guardar —o congelarla
  | otra vez— sería mentira. Las huellas no miran los identificadores, así que
  | restaurar (que los renueva) no cuenta como cambio.
  */
  const versionEnPantalla = useMemo(
    () => versiones.find((version) => huellaVersion(version) === huellaActual) ?? null,
    [versiones, huellaActual],
  );

  const alDia = Boolean(versionEnPantalla);

  /*
  | El histórico se escribe solo.
  |
  | El temporizador se rearma con cada cambio del tablero, así que sólo salta
  | cuando se lleva un rato sin tocar nada: una versión por sesión de trabajo,
  | no una por clic. No se guarda nada de una pizarra en blanco ni de una que
  | ya esté igual que la última versión —de eso se encarga `registraVersion`—,
  | y como la huella no mira el histórico, guardar no vuelve a dispararlo.
  */
  useEffect(() => {
    if (!partido || !tablero || !guardado) return;

    if (!tieneFichas(tablero.slides) || alDia) return;

    const timer = setTimeout(() => {
      mutaTablero(
        (actual) =>
          registraVersion(actual, {
            cuando: new Date().toISOString(),
            motivo: "auto",
          }),
        undefined,
        true,
      );
    }, ESPERA_VERSION_MS);

    return () => clearTimeout(timer);
  }, [partido, tablero, guardado, alDia, mutaTablero]);

  const [etiquetaNueva, setEtiquetaNueva] = useState("");

  const guardaVersionAhora = useCallback(() => {
    if (!tablero) return;

    if (!tieneFichas(tablero.slides)) {
      toast.info("La pizarra está en blanco: coloca a alguien antes de guardarla.");

      return;
    }

    const cuando = new Date().toISOString();

    const etiqueta = etiquetaNueva.trim();

    mutaTablero(
      (actual) =>
        registraVersion(actual, {
          cuando,
          motivo: "mano",
          etiqueta,
          /* Guardada a propósito: se queda aunque entren veinte automáticas. */
          fijada: true,
          forzar: true,
        }),
      undefined,
      true,
    );

    setEtiquetaNueva("");

    toast.success(
      etiqueta ? `Versión guardada: ${etiqueta}` : "Versión guardada",
    );
  }, [tablero, etiquetaNueva, mutaTablero]);

  /* ------------------------ CAMBIAR JUGADOR ------------------------ */

  /*
  | Uno sale del once y entra otro en su sitio en TODAS las diapositivas.
  |
  | `null` es el diálogo cerrado; abierto lleva al que sale si se abrió desde
  | un aviso concreto. Como en `coloca`, lo que se cuenta —cuántas fichas,
  | qué puestos se aprenden— se calcula ANTES de tocar el estado, y todo va en
  | un solo `setStore`: el tablero, la versión previa y la memoria se guardan
  | juntos o no se guardan.
  |
  | Antes de cambiar se congela lo que había en el histórico: si el cambio era
  | el equivocado, se restaura desde ahí.
  */
  const [cambiando, setCambiando] = useState<{ sale: string | null } | null>(null);

  /* Todas las parejas de una vez, fichas y textos, con una sola versión «antes» en el histórico. */
  const poneElOnce = useCallback(() => {
    if (!partido || !tablero || parejasDelOnce.length === 0) return;

    const cuando = new Date().toISOString();
    const nombre = (playerId: string) => porId.get(playerId)?.apodo || porId.get(playerId)?.nombre || playerId;

    /* Un paso de deshacer propio: si no, Ctrl+Z se llevaba también el gesto anterior. */
    anotaPaso();

    setStore((actual) => {
      const base = tableroAlDia(actual, partido.id, partido.opponent);
      let nuevo = tieneFichas(base.slides)
        ? registraVersion(base, { cuando, motivo: "previa", etiqueta: "Antes de poner el once de la pizarra táctica" })
        : base;
      let memoria = normalizaMemoria(actual.memoria ?? {});

      for (const { sale, entra, soloTexto } of parejasDelOnce) {
        const sP = porId.get(sale);
        const eP = porId.get(entra);

        if (soloTexto) {
          if (sP && eP) nuevo = cambiaEnTextosDelTablero(nuevo, sP, eP, cuando);
          continue;
        }

        for (const puesto of puestosQueHereda(nuevo, sale)) memoria = aprende(memoria, puesto, entra, cuando);

        nuevo = cambiaJugador(nuevo, sale, entra, { cuando, nombres: sP && eP ? { sale: sP, entra: eP } : undefined });
      }

      return { ...actual, memoria, tableros: { ...actual.tableros, [partido.id]: nuevo } };
    });

    toast.success(`El once de la pizarra táctica, puesto: ${parejasDelOnce.length} ${parejasDelOnce.length === 1 ? "cambio" : "cambios"}`, {
      description: `${parejasDelOnce.map((par) => `${nombre(par.entra)} por ${nombre(par.sale)}${par.soloTexto ? " (en los textos)" : ""}`).join(" · ")}. Fichas y textos al día; lo anterior queda en el histórico.`,
      duration: 9_000,
    });
  }, [partido, tablero, parejasDelOnce, porId, setStore, tableroAlDia, anotaPaso]);

  /* Un nombre de los textos por otro del once, sin tocar las fichas (31/10/2026). */
  const cambiaEnTextos = useCallback(
    (sale: string, entra: string) => {
      const sP = porId.get(sale);
      const eP = porId.get(entra);

      if (!partido || !sP || !eP) return;

      const cuando = new Date().toISOString();

      /* Un paso de deshacer propio: si no, Ctrl+Z se llevaba también el gesto anterior. */
      anotaPaso();

      setStore((actual) => {
        const base = tableroAlDia(actual, partido.id, partido.opponent);
        const conPrevia = registraVersion(base, { cuando, motivo: "previa", etiqueta: `Antes de cambiar en los textos a ${sP.apodo || sP.nombre} por ${eP.apodo || eP.nombre}` });

        return { ...actual, tableros: { ...actual.tableros, [partido.id]: cambiaEnTextosDelTablero(conPrevia, sP, eP, cuando) } };
      });

      toast.success(`En los textos, ${eP.apodo || eP.nombre} por ${sP.apodo || sP.nombre}`, { description: "Lo anterior queda en el histórico." });
    },
    [partido, porId, setStore, tableroAlDia, anotaPaso],
  );

  const aplicaCambio = useCallback(
    (sale: string, entra: string, intercambia: boolean) => {
      if (!partido || !tablero) return;

      const alcance = alcanceDelCambio(tablero, sale, entra, intercambia);

      if (alcance.fichas === 0) {
        setCambiando(null);

        return;
      }

      const cuando = new Date().toISOString();

      const heredaEntra = puestosQueHereda(tablero, sale);

      const heredaSale = intercambia ? puestosQueHereda(tablero, entra) : [];

      const nombre = (playerId: string) => {
        const player = porId.get(playerId);

        return player?.apodo || player?.nombre || playerId;
      };

      /* Un paso de deshacer propio: si no, Ctrl+Z se llevaba también el gesto anterior. */
      anotaPaso();

      setStore((actual) => {
        const base = tableroAlDia(actual, partido.id, partido.opponent);

        const conPrevia = tieneFichas(base.slides)
          ? registraVersion(base, {
              cuando,
              motivo: "previa",
              etiqueta: `Antes de cambiar a ${nombre(sale)} por ${nombre(entra)}`,
            })
          : base;

        let memoria = normalizaMemoria(actual.memoria ?? {});

        for (const puesto of heredaEntra) memoria = aprende(memoria, puesto, entra, cuando);

        for (const puesto of heredaSale) memoria = aprende(memoria, puesto, sale, cuando);

        return {
          ...actual,
          memoria,
          tableros: {
            ...actual.tableros,
            [partido.id]: cambiaJugador(conPrevia, sale, entra, {
              cuando,
              intercambia,
              nombres: porId.get(sale) && porId.get(entra) ? { sale: porId.get(sale)!, entra: porId.get(entra)! } : undefined,
            }),
          },
        };
      });

      /* El diálogo se queda abierto (30/10/2026): se cambian varios seguidos sin volver a entrar. */
      toast.success(
        intercambia
          ? `${nombre(entra)} y ${nombre(sale)} intercambiados`
          : `${nombre(entra)} entra por ${nombre(sale)}`,
        {
          description: `${alcance.fichas} ${alcance.fichas === 1 ? "ficha cambiada" : "fichas cambiadas"} en ${alcance.slides.length} ${alcance.slides.length === 1 ? "diapositiva" : "diapositivas"}. Lo anterior queda en el histórico.`,
        },
      );
    },
    [tableroAlDia, partido, tablero, porId, setStore, anotaPaso],
  );

  /*
  | Restaurar tampoco pierde nada: antes de traer la versión vieja se congela
  | la que está en pantalla, así que se puede ir y volver.
  */
  const restaura = useCallback(
    (version: VersionPizarra) => {
      const cuando = new Date().toISOString();

      mutaTablero((actual) => {
        const conPrevia = tieneFichas(actual.slides)
          ? registraVersion(actual, { cuando, motivo: "previa" })
          : actual;

        return aplicaVersion(conPrevia, version.id, cuando);
      });

      setPedida(0);

      toast.success(`Restaurada: ${version.etiqueta}`);
    },
    [mutaTablero],
  );

  const borraVersion = useCallback(
    (version: VersionPizarra) => {
      mutaTablero((actual) => quitaVersion(actual, version.id), undefined, true);

      toast(`Quitada del histórico: ${version.etiqueta}`, {
        action: {
          label: "Deshacer",
          onClick: () =>
            mutaTablero(
              (actual) => ({
                ...actual,
                versiones: [version, ...(actual.versiones ?? [])].sort((a, b) =>
                  b.creada.localeCompare(a.creada),
                ),
              }),
              undefined,
              true,
            ),
        },
      });
    },
    [mutaTablero],
  );

  /* ------------------- CONSIGNAS DESDE EL PLAN --------------------- */

  /** Pasa el ABP del plan de partido a las consignas de la diapositiva. */
  const anadeConsignas = useCallback(
    (texto: string) => {
      const lineas = texto
        .split(/\r?\n/)
        .map((linea) => ajustaNombres(linea.replace(/^[-•·\s]+/, "").trim(), players))
        .filter(Boolean);

      if (lineas.length === 0) return;

      mutaSlide((actual) => {
        const previas = actual.notas.filter((linea) => linea.trim());

        const nuevas = lineas.filter((linea) => !previas.includes(linea));

        return { ...actual, notas: [...previas, ...nuevas] };
      });

      toast.success("Consignas traídas del plan de partido");
    },
    [mutaSlide, players],
  );

  /* ------------------------ DIAPOSITIVAS --------------------------- */

  const anadeSlide = useCallback(
    (plantilla: string) => {
      /*
      | Los principios (01/01/2027) entran delante de su bloque: el ofensivo antes
      | de la primera acción a favor y el defensivo antes de la primera en
      | contra. Lo demás, al final, como siempre.
      */
      const base = tablero?.slides ?? [];
      const lado = PLANTILLA_BY_KEY.get(plantilla)?.lado;
      const delante = PLANTILLA_BY_KEY.get(plantilla)?.principios
        ? base.findIndex((otra) => !esPrincipios(otra) && PLANTILLA_BY_KEY.get(otra.plantilla)?.lado === lado && otra.plantilla !== "libre")
        : -1;
      const donde = delante >= 0 ? delante : base.length;

      mutaTablero((actual) => {
        const nueva = slideDePlantilla(plantilla, store.textos?.[plantilla]);
        const en = Math.min(donde, actual.slides.length);
        return { ...actual, slides: [...actual.slides.slice(0, en), nueva, ...actual.slides.slice(en)] };
      });

      setPedida(donde);
    },
    [mutaTablero, tablero, store.textos],
  );

  const duplicaSlide = useCallback(() => {
    if (!slide) return;

    mutaTablero((actual) => {
      const copia: SlidePizarra = {
        ...slide,
        id: `SL-${Math.random().toString(36).slice(2, 10)}`,
        notas: [...slide.notas],
        fichas: slide.fichas.map((ficha) => ({
          ...ficha,
          id: `FI-${Math.random().toString(36).slice(2, 10)}`,
        })),
        /* Flechas y rivales con id propio: compartirlos con la original hacía
           que deshacer un gesto en una se juntase con el de la otra. */
        ...(slide.trazos ? { trazos: clonaTrazos(slide.trazos) } : {}),
        ...(slide.rivales ? { rivales: clonaRivales(slide.rivales) } : {}),
      };

      const slides = [...actual.slides];

      slides.splice(activa + 1, 0, copia);

      return { ...actual, slides };
    });

    setPedida(activa + 1);
  }, [slide, mutaTablero, activa]);

  const quitaSlide = useCallback(() => {
    if (!tablero || tablero.slides.length <= 1) return;
    /* Revisión 12/12: no dejar sólo diapositivas ocultas (sin nada que exportar). */
    if (!tablero.slides[activa]?.oculta && tablero.slides.filter((s) => !s.oculta).length <= 1) {
      toast.info("Es la única que se exporta: vuelve a sacar otra antes de quitarla");
      return;
    }

    const fuera = tablero.slides[activa];

    mutaTablero((actual) => ({
      ...actual,
      slides: actual.slides.filter((_, indice) => indice !== activa),
    }));

    toast(`Quitada: ${fuera.titulo}`, {
      action: {
        label: "Deshacer",
        onClick: () =>
          mutaTablero((actual) => {
            /* Ya devuelta con Ctrl+Z: otra vez la duplicaría con el mismo id. */
            if (actual.slides.some((item) => item.id === fuera.id)) return actual;

            const slides = [...actual.slides];

            slides.splice(Math.min(activa, slides.length), 0, fuera);

            return { ...actual, slides };
          }),
      },
    });
  }, [tablero, activa, mutaTablero]);

  /* ------------------- PUENTE CON EL LABORATORIO ------------------- */

  /*
  | «Abrir en el laboratorio» (25/10/2026, sólo administrador, como el
  | laboratorio). La diapositiva tal y como se ve —ya puesta al día con su
  | plantilla— se deja como recado y se abre el laboratorio en otra pestaña;
  | allí se convierte en rutina y se guarda en «En la pizarra». Esta pantalla
  | no escribe nada: ver `lib/abp-lab/puente-envio.ts`.
  */
  const { admin } = useAdmin();

  const abreEnLab = useCallback(() => {
    if (!slide || !partido) return;

    const token = dejaRecado({
      tipo: "traida",
      creado: new Date().toISOString(),
      partidoId: partido.id,
      rival: tablero?.rival || partido.opponent,
      ...(tablero?.jornada ? { jornada: tablero.jornada } : {}),
      ...(partido.date ? { fecha: partido.date } : {}),
      ...(tablero ? { titulo: tituloVisible(tablero.slides, activa) } : {}),
      slide,
      jugadores: slide.fichas
        .map((ficha) => porId.get(ficha.playerId))
        .filter((player): player is Player => Boolean(player))
        .map((player) => [
          player.id,
          {
            nombre: player.apodo?.trim() || player.nombre,
            ...(player.dorsal !== undefined ? { dorsal: player.dorsal } : {}),
          },
        ]),
    });

    const consulta = new URLSearchParams({
      ...(token ? { desdePizarra: token } : {}),
      partido: partido.id,
      diapositiva: slide.id,
    });

    window.open(`/laboratorio/abp?${consulta.toString()}`, "_blank", "noopener");
  }, [slide, partido, tablero, porId, activa]);

  /*
  | Lo que llega del laboratorio: /abp-pizarra?desdeLab=<token>. Se enseña un
  | diálogo para elegir jornada y si entra como nueva o sustituyendo una; nada
  | se escribe hasta pulsar el botón, y entonces va por `mutaTablero` (con su
  | paso de deshacer) como cualquier otro cambio.
  */
  const [recibido, setRecibido] = useState<{ token: string; recado: EnvioAPizarra } | null>(null);

  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("desdeLab");

    if (!token) return;

    void Promise.resolve().then(() => {
      const recado = leeRecado(token, "envio");

      window.history.replaceState({}, "", "/abp-pizarra");

      if (!recado) {
        toast.error("No ha llegado nada del laboratorio", {
          description: "Vuelve a pulsar «Enviar a la pizarra» desde el laboratorio, en este mismo navegador.",
        });

        return;
      }

      setRecibido({ token, recado });

      /* Si salió de una jornada, se abre ésa en cuanto llegue el calendario (ver la carga). */
      destinoLab.current = recado.destino?.partidoId ?? "";
    });
  }, []);

  const cierraRecibido = useCallback(() => {
    if (recibido) borraRecado(recibido.token);

    setRecibido(null);
  }, [recibido]);

  const aplicaRecibido = useCallback(
    (destino: DestinoEnvio) => {
      if (!recibido || !tablero) return;

      const llega = recibido.recado.slide;

      if (destino.modo === "nueva") {
        const nueva: SlidePizarra = { ...llega, id: `SL-${Math.random().toString(36).slice(2, 10)}`, ataduras: ATADURAS };

        mutaTablero((actual) => ({ ...actual, slides: [...actual.slides, nueva] }));
        setPedida(tablero.slides.length);

        toast.success(`Añadida: ${nueva.titulo}`, {
          action: {
            label: "Deshacer",
            onClick: () =>
              mutaTablero((actual) => ({
                ...actual,
                slides: actual.slides.filter((item) => item.id !== nueva.id),
              })),
          },
        });
      } else {
        const indice = tablero.slides.findIndex((item) => item.id === destino.slideId);

        const antes = tablero.slides[indice];

        if (!antes) return;

        /* Conserva el id: así la rutina del laboratorio sigue sabiendo cuál es la suya. */
        const nueva: SlidePizarra = { ...llega, id: antes.id, ataduras: ATADURAS };

        mutaTablero((actual) => ({
          ...actual,
          slides: actual.slides.map((item) => (item.id === antes.id ? nueva : item)),
        }));
        setPedida(indice);

        toast.success(`Sustituida: ${antes.titulo}`, {
          action: {
            label: "Deshacer",
            onClick: () =>
              mutaTablero((actual) => ({
                ...actual,
                slides: actual.slides.map((item) => (item.id === antes.id ? antes : item)),
              })),
          },
        });
      }

      borraRecado(recibido.token);
      setRecibido(null);
    },
    [recibido, tablero, mutaTablero],
  );

  /**
   * Cambia una diapositiva de sitio.
   *
   * El orden de la tira **es** el orden del PowerPoint y el del PDF: lo que se
   * arrastra aquí es la charla. Se saca del sitio y se mete en el nuevo —no se
   * intercambian las dos—, que es lo que espera quien arrastra: llevar la
   * séptima al principio no manda la primera al final.
   */
  const mueveSlideA = useCallback(
    (desde: number, hasta: number) => {
      if (!tablero) return;

      if (
        desde === hasta ||
        desde < 0 ||
        hasta < 0 ||
        desde >= tablero.slides.length ||
        hasta >= tablero.slides.length
      ) {
        return;
      }

      mutaTablero((actual) => {
        const slides = [...actual.slides];

        const [movida] = slides.splice(desde, 1);

        slides.splice(hasta, 0, movida);

        return { ...actual, slides };
      });

      setPedida(hasta);
    },
    [tablero, mutaTablero],
  );

  const mueveSlide = useCallback(
    (delta: number) => mueveSlideA(activa, activa + delta),
    [mueveSlideA, activa],
  );

  /** Qué diapositiva se está arrastrando en la tira. */
  const arrastrando = useRef<number | null>(null);

  const [encima, setEncima] = useState<number | null>(null);

  /*
  | Lo que hace cada tecla. Se vuelve a escribir en cada render —en un efecto,
  | no al pintar— para leer siempre lo último sin re-suscribirse a `window`.
  */
  useEffect(() => {
    teclado.current = (event: KeyboardEvent) => {
      if (!slide || proyectando != null || editando || cambiando) return;

      /* Con un diálogo abierto, el teclado es suyo: el Dialog no mete el foco dentro y Supr borraba la ficha de detrás. */
      if (document.querySelector('[aria-modal="true"]')) return;

      const blanco = event.target as HTMLElement | null;

      if (
        blanco &&
        (blanco.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(blanco.tagName) ||
          blanco.closest("[role=dialog]"))
      ) {
        return;
      }

      const control = event.ctrlKey || event.metaKey;
      const tecla = event.key;

      if (control && (tecla === "z" || tecla === "Z")) {
        event.preventDefault();

        if (event.shiftKey) rehaz();
        else deshaz();

        return;
      }

      if (control && (tecla === "y" || tecla === "Y")) {
        event.preventDefault();
        rehaz();

        return;
      }

      /* Ctrl+D duplica la diapositiva (el navegador la usaría para marcadores). */
      if (control && (tecla === "d" || tecla === "D")) {
        event.preventDefault();
        duplicaSlide();

        return;
      }

      /* Alt+← → cambia el orden de la diapositiva, como arrastrarla en la tira. */
      if (event.altKey && !control && (tecla === "ArrowLeft" || tecla === "ArrowRight")) {
        event.preventDefault();
        mueveSlide(tecla === "ArrowLeft" ? -1 : 1);

        return;
      }

      if (control || event.altKey) return;

      if (tecla === "?") {
        event.preventDefault();
        setAtajos((antes) => !antes);

        return;
      }

      /* Intro con una ficha elegida: cambiar al que ocupa ese puesto. */
      if (tecla === "Enter" && blanco?.tagName !== "BUTTON" && seleccion) {
        const ficha = slide.fichas.find((item) => item.id === seleccion);

        if (ficha) {
          event.preventDefault();
          setEditando(ficha.puesto && puestoDe(slide, ficha.puesto) ? ficha.puesto : `${CLAVE_SUELTA}${ficha.id}`);
        }

        return;
      }

      /* Sin nada elegido, ← → y RePág/AvPág pasan de diapositiva. */
      /* La ficha elegida tiene que estar en ESTA diapositiva: tras cambiar de diapositiva o deshacer, el id se queda colgado. */
      const fichaEnMano = Boolean(seleccion && slide.fichas.some((ficha) => ficha.id === seleccion));
      const nadaElegido = !fichaEnMano && !rivalEnMano && !trazoEnMano;
      const pasa =
        tecla === "PageUp" || (nadaElegido && tecla === "ArrowLeft")
          ? -1
          : tecla === "PageDown" || (nadaElegido && tecla === "ArrowRight")
            ? 1
            : 0;

      if (pasa && tablero) {
        event.preventDefault();
        setPedida(Math.max(0, Math.min(tablero.slides.length - 1, activa + pasa)));

        return;
      }

      /* Herramientas: V, C, B, L. */
      const herramientaDeTecla = (Object.keys(TECLA_HERRAMIENTA) as Herramienta[]).find(
        (key) => TECLA_HERRAMIENTA[key] === tecla.toUpperCase(),
      );

      if (herramientaDeTecla) {
        event.preventDefault();
        setHerramienta(herramientaDeTecla);
        setTrazoElegido(null);
        setRivalElegido(null);

        return;
      }

      if (tecla === "1" || tecla === "2" || tecla === "3") {
        event.preventDefault();

        const nueva = Number(tecla) as FaseTrazo;

        if (trazoEnMano) cambiaTrazo(trazoEnMano.id, { fase: nueva });
        else setFase(nueva);

        return;
      }

      if (tecla === "p" || tecla === "P") {
        event.preventDefault();
        setProyectando(activa);

        return;
      }

      /* Espacio reproduce; en un botón, el espacio es pulsarlo. */
      if (tecla === " " && blanco?.tagName !== "BUTTON") {
        event.preventDefault();

        if (tiempo != null) paraReproduccion();
        else reproduce();

        return;
      }

      if (tecla === "Escape") {
        if (tiempo != null) paraReproduccion();

        setHerramienta("mover");
        setTrazoElegido(null);
        setRivalElegido(null);
        setSeleccion(null);
        setAtajos(false);

        return;
      }

      if (tecla === "Delete" || tecla === "Backspace") {
        if (rivalEnMano) {
          event.preventDefault();
          quitaRivalDibujado(rivalEnMano.id);
        } else if (trazoEnMano) {
          event.preventDefault();
          borraTrazo(trazoEnMano.id);
        } else if (seleccion && slide.fichas.some((ficha) => ficha.id === seleccion)) {
          event.preventDefault();
          mutaSlide((actual) => quitaFichas(actual, (ficha) => ficha.id === seleccion));
          setSeleccion(null);
        }

        return;
      }

      /* Las flechas afinan la cara elegida: 2 px, o 20 con Mayús. */
      const paso = event.shiftKey ? 20 : 2;
      const delta = {
        ArrowLeft: [-paso, 0],
        ArrowRight: [paso, 0],
        ArrowUp: [0, -paso],
        ArrowDown: [0, paso],
      }[tecla];

      if (delta && rivalEnMano && tiempo == null) {
        event.preventDefault();

        cambiaRivalDibujado(
          rivalEnMano.id,
          {
            x: Math.max(30, Math.min(TABLERO_W - 30, rivalEnMano.x + delta[0])),
            y: Math.max(CABECERA_H + 40, Math.min(TABLERO_H - 10, rivalEnMano.y + delta[1])),
          },
          `tecla:${rivalEnMano.id}`,
        );

        return;
      }

      if (delta && seleccion && tiempo == null) {
        const ficha = slide.fichas.find((item) => item.id === seleccion);

        if (!ficha) return;

        event.preventDefault();

        mueveFicha(
          seleccion,
          Math.max(40, Math.min(TABLERO_W - 40, ficha.x + delta[0])),
          Math.max(CABECERA_H + 120, Math.min(TABLERO_H - 10, ficha.y + delta[1])),
          `tecla:${seleccion}`,
        );
      }
    };
  });

  /* ---------------------------- RENDER ----------------------------- */

  const totales = useMemo(() => {
    if (!tablero) return { total: 0, cubiertos: 0 };

    return tablero.slides.reduce(
      (suma, item) => {
        const { total, cubiertos } = cuentaPuestos(item);

        return { total: suma.total + total, cubiertos: suma.cubiertos + cubiertos };
      },
      { total: 0, cubiertos: 0 },
    );
  }, [tablero]);

  const aprendidos = Object.keys(memoriaAlDia).length;

  /* 27/12/2026 (marketing): «Córner ofensivo contra Europa: faltan 10 puestos por asignar». */
  const titularLamina = (() => {
    if (!partido || !tablero || !slide) return "";
    const visto = tituloVisible(tablero.slides, activa);
    const corte = visto.indexOf(" · ");
    const tipo = (corte > 0 ? visto.slice(0, corte) : visto).toLocaleLowerCase("es-ES");
    const accion = tipo.charAt(0).toLocaleUpperCase("es-ES") + tipo.slice(1);
    const contra = `${accion} contra ${rivalCorto(tablero.rival || partido.opponent)}`;
    const { total, cubiertos } = cuentaPuestos(slide);
    if (!total) return contra;
    const faltan = total - cubiertos;
    if (faltan <= 0) return `${contra}: los ${total} puestos asignados`;
    return `${contra}: ${faltan === 1 ? "falta 1 puesto" : `faltan ${faltan} puestos`} por asignar`;
  })();

  return (
    <main
      /* 01/12/2026 (S23): el cromo de la pantalla (botones, formularios) con la
         letra normal, como el resto de la app; la condensada, sólo en la lámina
         (y en lo que se exporta, que la pone por su cuenta). */
      className="min-h-screen bg-[#0B0F14] text-white"
      style={
        {
          "--fuente-pizarra": barlowCondensed.style.fontFamily,
        } as React.CSSProperties
      }
    >
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader
              area="RMCF Castilla · Balón parado"
              title="Pizarra ABP"
              /* 17/12/2026 (estilo visual común, jueces): un titular corto con la cifra (rival · diapositivas); el párrafo, al ⓘ. */
              lead={
                <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  {/* 27/12/2026 (marketing): una frase con la acción que se ve, el rival y lo que falta, no «Europa · 9 diapositivas». */}
                  {partido ? (
                    <span className="tabular-nums text-white/80">{titularLamina}</span>
                  ) : (
                    <span>Las diapositivas del partido</span>
                  )}
                  <InfoTip etiqueta="Qué es la Pizarra ABP">
                    Las diapositivas del partido: quién va en cada puesto de cada acción, sobre el campo y en el panel. Se copia del partido anterior y se rellena sola con los puestos que ya ha visto.
                    {partido && tablero ? ` Este partido lleva ${tablero.slides.length} ${tablero.slides.length === 1 ? "diapositiva" : "diapositivas"}; la frase de arriba habla de la que está abierta.` : ""}
                  </InfoTip>
                </span>
              }
              aside={
                <SaveState
                  status={status}
                  localOnly={localOnly}
                  savedAt={lastSavedAt}
                  errorDe={Object.keys(store.tableros ?? {}).length === 0 ? "lectura" : "guardado"}
                  onReleer={reload}
                />
              }
            />

            {/* ===================== PARTIDO ===================== */}

            {/* 17/12/2026 (estilo visual común, 2.ª vuelta, fútbol): sin pizarra guardada a la derecha sólo queda «Más»: en la misma fila que el selector también en el móvil. */}
            <div className={`mt-6 grid min-w-0 gap-3 ${guardado ? "lg:grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_auto] items-end"}`}>
              {/* 29/10/2026: el mismo selector que el de la jornada del plan;
                  lo jugado sin pizarra va plegado y hay atajos a la última
                  jugada, la próxima y la siguiente. El rival, en un chip al
                  lado, para no tener que abrir «De quién es esta pizarra». */}
              <div className="min-w-0">
                  <SelectorJornada
                    rotulo="Partido"
                    valor={elegido}
                    onCambia={(id) => {
                      setElegido(id);
                      setPedida(0);
                    }}
                    vacio={partidos.length === 0 || !elegido ? (cargando ? "Cargando calendario…" : "Sin partidos") : undefined}
                    pie={
                      elegido && store.tableros?.[elegido] ? (
                        <p className="mt-1 text-[11px] text-white/50 [overflow-wrap:anywhere]">
                          {marcaDeTablero(store.tableros[elegido]).replace(/^ · /, "").replace(/^con pizarra$/, "Con pizarra, sin versiones guardadas")}
                        </p>
                      ) : null
                    }
                    opciones={[...partidos].sort(porFechaPartido).map((item) => {
                      const numero = item.competition.match(/^Jornada\s+(\d+)/i);

                      return {
                        id: item.id,
                        /* 05/12/2026 (jueces): la opción, corta («J15 · 6 dic · Jaén»);
                           las versiones guardadas, en el pie (se cortaba «6 versior»). */
                        label: etiquetaOpcion(item),
                        corto: numero ? `J${numero[1].padStart(2, "0")}` : "PRE",
                        jugado: esJugado(item),
                        conAlgo: Boolean(store.tableros?.[item.id]),
                        proximo: item.id === proximoId,
                      };
                    })}
                    junto={
                      partido ? (
                        <span className="inline-flex h-9 max-w-[45%] shrink-0 items-center gap-1.5 rounded-full border border-white/10 px-2.5 text-xs font-semibold text-white/75 max-sm:hidden">
                          <EscudoEquipo
                            nombre={tablero?.rival || partido.opponent}
                            escudo={escudoDe(tablero?.rival || partido.opponent)}
                            lado={20}
                          />
                          <span className="truncate">{tablero?.rival || partido.opponent}</span>
                        </span>
                      ) : null
                    }
                  />
              </div>

              <div className="flex flex-wrap items-end gap-2">

                {/*
                  Un único punto de exportación (01/11/2026): el menú «Exportar»
                  lleva todo (.zip), solo documentos, solo vídeos, el PowerPoint
                  y el PDF para imprimir, con lo que tarda y pesa cada uno. Lo
                  que no ha cambiado desde la última vez sale al momento.
                  07/11/2026 (jueces): Exportar va el primero y es la acción
                  principal; «Colocar en todas» sólo lo es con la pizarra vacía.
                */}
                {/* 17/11/2026 (jueces, ronda 19): sin empezar no hay nada que exportar; la acción es la del aviso. */}
                {guardado && tablero && tableroExporta && tableroExporta.slides.length > 0 && (
                  <ExportaTodo
                    tablero={tableroExporta}
                    rellena={rellenaParaExportar}
                    avisos={avisosAlExportar}
                    players={porId}
                    temporada={temporadaCorta(RATINGS_SEASON)}
                    rival={nombreRivalPieza(tablero.rival || partido?.opponent)}
                    escudoRival={escudoDe(tablero.rival || partido?.opponent || "")}
                    jornada={jornadaPieza}
                  />
                )}

                {avisosConvocatoria > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const control = document.getElementById("control-convocatoria");

                      if (control instanceof HTMLDetailsElement) control.open = true;
                      control?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    title="Ver en «Revisión: convocatoria y consignas» quién falta y qué consignas no cuadran con el panel"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-300/10 px-3 text-[12px] font-semibold text-amber-300 transition hover:border-amber-300/70 sm:min-h-[36px]"
                  >
                    <AlertTriangle size={14} />
                    {avisosConvocatoria === 1 ? "1 cosa no cuadra" : `${avisosConvocatoria} cosas no cuadran`}
                  </button>
                )}

                {/* «Tal cual» (13/11/2026, petición del analista): exactamente las
                    pizarras que se ven, fotografiadas de la pantalla, en PDF o PPT. */}
                {guardado && tablero && visibles.length > 0 && (
                  <TalCual
                    total={visibles.length}
                    titulos={visibles.map((i) => tituloVisible(tablero.slides, i))}
                    nombre={`Pizarras ABP tal cual - ${nombreRivalPieza(tablero.rival || partido?.opponent) || "rival"}`}
                    /* -1 si la que está en pantalla está oculta: al acabar se vuelve a ella (revisión 12/12). */
                    actual={visibles.indexOf(activa)}
                    ponPizarra={(i: number) => setPedida(i < 0 ? activa : (visibles[i] ?? 0))}
                    nodo={() => laminaPantalla.current?.querySelector<HTMLElement>(":scope > :not([data-fuera-de-exportar])") ?? laminaPantalla.current}
                    antes={() => setSeleccion(null)}
                  />
                )}

                {/* Un PDF vertical por jugador, para el WhatsApp de antes del partido. */}
                {guardado && tablero && visibles.length > 0 && tableroParaJugadores && (
                  <PizarrasJugadores
                    tablero={tableroParaJugadores}
                    players={porId}
                    temporada={temporadaCorta(RATINGS_SEASON)}
                    rival={nombreRivalPieza(tablero.rival || partido?.opponent)}
                    escudoRival={escudoDe(tablero.rival || partido?.opponent || "")}
                    jornada={jornadaPieza}
                  />
                )}

                {/* Lo menos usado, en un menú: una sola fila de botones a la vista.
                    10/11/2026 (jueces): «Colocar en todas» también va aquí; con la
                    pizarra sin empezar, la acción principal está en el aviso. */}
                <details className="relative" onToggle={(e) => ajustaMenu(e.currentTarget)}>
                  <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-xl border border-white/12 px-3 text-xs font-medium text-white/70 transition hover:border-white/25 hover:text-white marker:hidden max-sm:h-11">
                    Más
                    <ChevronRight size={13} className="rotate-90" />
                  </summary>

                  <div
                    /* 12/12/2026 (el analista: «se sale de mi pantalla en el portátil»): abre hacia la izquierda, filas de menú sin borde. */
                    className="absolute right-0 z-30 mt-1 flex w-64 max-w-[calc(100vw-24px)] flex-col items-stretch gap-0.5 rounded-xl border border-white/10 bg-[#11161C] p-1.5 shadow-2xl max-sm:left-0 max-sm:right-auto [&>button]:w-full [&>button]:justify-start [&>button]:border-transparent [&>button]:text-left [&>button]:text-white/80 [&>button:hover]:bg-white/10"
                    onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
                  >
                    <Button
                      icon={Wand2}
                      onClick={() => coloca(true)}
                      disabled={!tablero || aprendidos === 0}
                      title={
                        aprendidos === 0
                          ? "Todavía no hay puestos aprendidos: coloca a alguien a mano y la app empieza a recordar"
                          : "Rellenar los puestos vacíos de todas las diapositivas"
                      }
                    >
                      Colocar en todas
                    </Button>

                    {anterior && !leyendo && tablero && tieneFichas(tablero.slides) && (
                      <Button
                        icon={Copy}
                        onClick={() => copiaDelAnterior()}
                        title={`Traer las diapositivas de ${matchLabel(anterior)}`}
                      >
                        {guardado ? "Rehacer desde" : "Copiar de"} {matchLabel(anterior)}
                      </Button>
                    )}

                    <Button
                      icon={Save}
                      onClick={guardaVersionAhora}
                      disabled={!tablero || !tieneFichas(tablero.slides)}
                      title="Congelar la pizarra tal y como está en el histórico de la jornada"
                    >
                      Guardar versión
                    </Button>

                    <Button
                      icon={Repeat}
                      onClick={() => setCambiando({ sale: null })}
                      disabled={!tablero || !tieneFichas(tablero.slides)}
                      title="Poner a otro jugador en el sitio de uno del once, en todas las diapositivas"
                    >
                      Cambiar jugador
                    </Button>

                    {/* 12/11/2026 (jueces): era un tercer mando a la vista para casi lo mismo que el selector de partido. */}
                    {partido && (
                      <Button
                        icon={Shield}
                        onClick={() => setCabeceraAbierta((antes) => !antes)}
                        title="El nombre del rival que sale en las láminas y la jornada del plan con la que se cruza"
                      >
                        {cabeceraAbierta ? "Ocultar rival y jornada" : "Rival y jornada de la pizarra"}
                      </Button>
                    )}
                  </div>
                </details>

              </div>
            </div>

            {/* 16/11/2026 (jueces, ronda 18): junto al rival, a un toque, cómo
                ataca y defiende su balón parado, sus goles en vídeo y su plan. */}
            {partido && (tablero?.rival || partido.opponent) && (
              <EnlacesDelRival
                equipo={tablero?.rival || partido.opponent}
                rivalId={jornada?.id ?? (partido.id.startsWith("riv-") ? partido.id.slice(4) : "")}
                /* 27/11/2026 (jueces, ronda 11): también el microciclo de ABP y, si hay córner defensivo, «Quién marca a quién» (la propuesta de marcas de esa lámina). */
                incluye={["abp", "goles", "encaja", "plan", "microciclo"]}
                golesComoChip
                /* 17/12/2026 (estilo visual común, jueces): chips en tinta y borde suave del kit, sin el azul propio. */
                neutro
                /* 14/12/2026 (marketing): tres a la vista (su ABP, sus goles y cómo le marcan); el resto, en «Más». */
                /* 17/12/2026 (estilo visual común, 2.ª vuelta, análisis y marketing): todos en un solo «Ir a», como en las otras pantallas del área. */
                /* 27/12/2026 (jueces, análisis): «EUROPA ·» quedaba colgando y todo escondido en «Ir a (7)»: su balón parado y sus goles en vídeo, a la vista. */
                principales={["abp", "goles"]}
                rotuloMas="Ir a"
                rotulo={`${rivalCorto(tablero?.rival || partido.opponent)} ·`}
                className="mt-3"
                extra={
                  tablero && tablero.slides.some((s) => s.plantilla === "corner-def") ? (
                    <button
                      type="button"
                      className={CLASE_ENLACE_RIVAL_NEUTRO}
                      title="Abre la lámina del córner defensivo, con la propuesta de quién marca a quién"
                      onClick={() => setPedida(tablero.slides.findIndex((s) => s.plantilla === "corner-def"))}
                    >
                      <Users size={13} aria-hidden />
                      Quién marca a quién
                    </button>
                  ) : null
                }
              />
            )}

            {/* El once de la pizarra táctica, a la vista: es el que «Colocar» usa.
                17/11/2026 (jueces, ronda 19): sin empezar, la acción primera es la
                del aviso («Copiar de … y poner el once»), que ya lo pone. */}
            {delOnce.length > 0 && (guardado || leyendo) && (
              <div className="mt-3 flex min-w-0 flex-col gap-2 rounded-2xl border border-[#C8A96B]/25 bg-[#C8A96B]/[0.05] px-3 py-2.5 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:flex-col max-sm:items-start">
                  <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">
                    Once de la pizarra táctica
                  </span>
                  {/* En el móvil, a dos filas y sin cortar caras (30/10/2026). */}
                  <span className="flex min-w-0 flex-wrap -space-x-2 gap-y-1 overflow-hidden">
                    {delOnce.map((id) => {
                      const player = porId.get(id);
                      return player?.foto ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          key={id}
                          src={player.foto}
                          alt=""
                          title={player.apodo || player.nombre}
                          className="h-8 w-8 shrink-0 rounded-full border-2 border-[#0B0F14] object-cover object-top"
                        />
                      ) : (
                        <span
                          key={id}
                          title={player?.apodo || player?.nombre}
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[#0B0F14] bg-white/10 text-[11px] font-bold text-white/80"
                        >
                          {player?.dorsal ?? ""}
                        </span>
                      );
                    })}
                  </span>
                </div>

                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:justify-end">
                  {parejasDelOnce.length > 0 && (
                    <Button
                      icon={Repeat}
                      tone="primary"
                      onClick={poneElOnce}
                      title={parejasDelOnce.map((par) => `${porId.get(par.entra)?.apodo || porId.get(par.entra)?.nombre} por ${porId.get(par.sale)?.apodo || porId.get(par.sale)?.nombre}`).join(" · ")}
                    >
                      Poner el once ({parejasDelOnce.length})
                    </Button>
                  )}
                  {textosFuera
                    .filter((m) => !fueraDelOnce.includes(m.playerId) && !parejasDelOnce.some((par) => par.sale === m.playerId))
                    .map((m) => (
                      <span key={m.playerId} className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-[12px] text-amber-200/90">
                        <span>
                          Los textos de {m.slides.map((i) => tituloVisible(tablero?.slides ?? [], i)).join(", ")} nombran a{" "}
                          <b className="font-semibold">{porId.get(m.playerId)?.apodo || porId.get(m.playerId)?.nombre}</b>, fuera del once:
                        </span>
                        <select
                          aria-label={`Cambiar en los textos a ${porId.get(m.playerId)?.apodo || porId.get(m.playerId)?.nombre}`}
                          value=""
                          onChange={(evento) => evento.target.value && cambiaEnTextos(m.playerId, evento.target.value)}
                          className="h-8 rounded-lg border border-white/15 bg-[#11161C] px-2 text-[12px] text-white"
                        >
                          <option value="">Cambiar por…</option>
                          {delOnce.map((id) => (
                            <option key={id} value={id}>
                              {porId.get(id)?.apodo || porId.get(id)?.nombre || id}
                            </option>
                          ))}
                        </select>
                      </span>
                    ))}
                  {/* Quién está dibujado sin estar en el once se avisa arriba, en la cabecera de «Diapositivas». */}
                  <Link
                    href="/pizarra-tactica"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/12 px-3 text-sm text-white/70 transition hover:border-white/25 hover:text-white"
                  >
                    Cambiar el once
                  </Link>
                </div>
              </div>
            )}

            {partido && cabeceraAbierta && (
              <button
                type="button"
                onClick={() => setCabeceraAbierta((antes) => !antes)}
                aria-expanded={cabeceraAbierta}
                /* 29/10/2026: plegado también en el ordenador; el rival ya va
                   en el chip junto al partido y el bloque empujaba el tablero
                   fuera de la primera vista. */
                className="mt-2 inline-flex min-h-[30px] items-center rounded-lg border border-white/12 px-2.5 text-left text-[13px] font-medium text-white/70 transition hover:border-[#C8A96B]/50 hover:text-white"
              >
                {cabeceraAbierta ? "Ocultar el rival y la jornada de la pizarra" : "Cambiar el rival o la jornada de la pizarra"}
              </button>
            )}

            {partido && (
              <div className={`mt-3 ${cabeceraAbierta ? "" : "hidden"}`}>
                <Panel
                  title="De quién es esta pizarra"
                  subtitle="El nombre que se lee en la diapositiva y la jornada con la que se cruza el resto de la semana"
                  icon={Shield}
                  action={
                    /* El desplegable de partido es un <select> nativo y no
                       puede llevar el escudo: se reconoce aquí a quién se le
                       está montando la pizarra. */
                    <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-white/70">
                      <EscudoEquipo
                        nombre={tablero?.rival || partido.opponent}
                        escudo={escudoDe(tablero?.rival || partido.opponent)}
                        lado={26}
                      />

                      <span className="truncate">
                        {tablero?.rival || partido.opponent}
                      </span>
                    </span>
                  }
                >
                  <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    <div className="min-w-0">
                      <Field
                        label="Rival"
                        value={tablero?.rival ?? ""}
                        onChange={cambiaRival}
                        placeholder={partido.opponent}
                        suggestions={rivalesDeLaHoja}
                        hint="Se escribe como se quiera leer en la sala: es lo que sale en la cabecera de cada diapositiva."
                      />

                      {tablero &&
                        tablero.rival.trim() !== partido.opponent.trim() && (
                          <div className="mt-2">
                            <Button
                              icon={RotateCcw}
                              onClick={() => cambiaRival(partido.opponent)}
                              title="Volver al nombre que trae el calendario"
                            >
                              Usar el del calendario
                            </Button>
                          </div>
                        )}
                    </div>

                    <SelectorJornada
                      rotulo="Jornada del plan de partido"
                      valor={jornada?.id ?? ""}
                      onCambia={ata}
                      vacio={jornadas.length ? "Sin atar a ninguna jornada" : "No se ha podido leer la hoja de rivales"}
                      opciones={[...gruposJornada.jugadas, ...gruposJornada.proximas].map((item) => ({
                        id: item.id,
                        label: `${etiquetaJornada(item)}${item.id === gruposJornada.siguienteId ? " · próxima" : ""}`,
                        corto: item.jornada ? `J${String(item.jornada).padStart(2, "0")}` : item.equipo,
                        jugado: gruposJornada.jugadas.includes(item),
                        proximo: item.id === gruposJornada.siguienteId,
                      }))}
                      pie={
                        <span className="mt-1 block text-[11px] text-white/30">
                          {jornada
                            ? atada
                              ? "Atada a mano: manda sobre el nombre y la fecha."
                              : "Cruzada sola por fecha o por nombre. Eligiéndola aquí queda fijada."
                            : "Sin jornada no hay enlaces al plan ni al informe del rival."}
                        </span>
                      }
                    />
                  </div>

                  {jornada && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/8 pt-3">
                      <Link
                        href={enlacePlanDePartido(jornada)}
                        title="Abrir el plan de partido de esta jornada"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-[#C8A96B]/50 hover:text-white"
                      >
                        <ClipboardList size={13} />
                        Plan de partido
                      </Link>

                      <Link
                        href={enlaceAnalisisRival(jornada)}
                        title="Abrir el informe del rival"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-[#C8A96B]/50 hover:text-white"
                      >
                        <Binoculars size={13} />
                        Análisis rival
                      </Link>

                      <Link
                        href={enlaceAbpRival(jornada.equipo || tablero?.rival || "")}
                        title="Abrir el balón parado del rival"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-[#C8A96B]/50 hover:text-white"
                      >
                        <Link2 size={13} />
                        Su balón parado
                      </Link>

                      <span className="text-[11px] text-white/30">
                        {etiquetaJornada(jornada)}
                      </span>
                    </div>
                  )}

                  {jornada && (jornada.abpOf || jornada.abpDef) && (
                    <div className="mt-3 grid gap-3 border-t border-white/8 pt-3 sm:grid-cols-2">
                      {[
                        { titulo: "Su ABP ofensivo", texto: jornada.abpOf },
                        { titulo: "Su ABP defensivo", texto: jornada.abpDef },
                      ]
                        .filter((item) => item.texto)
                        .map((item) => (
                          <div key={item.titulo} className="min-w-0">
                            <p className="mb-1 text-[11px] uppercase tracking-[0.16em] text-[#C8A96B]">
                              {item.titulo} · plan de partido
                            </p>

                            <p className="whitespace-pre-line text-xs leading-relaxed text-white/55">
                              {item.texto}
                            </p>

                            {slide && (
                              <div className="mt-2">
                                <Button
                                  icon={Plus}
                                  onClick={() => anadeConsignas(item.texto)}
                                  title="Añadir estas líneas a las consignas de la diapositiva"
                                >
                                  A las consignas
                                </Button>
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  )}
                </Panel>
              </div>
            )}

            {!partido ? (
              <div className="mt-8">
                <EmptyState
                  title={cargando ? "Cargando el calendario…" : "No hay partidos"}
                  description="La pizarra se monta sobre un partido del calendario."
                />
              </div>
            ) : (
              <>
                {!guardado && leyendo && (
                  <div className="mt-4">
                    {/* 14/12/2026 (fútbol): el rótulo del selector («J17 · Huesca (fuera)»), sin la «@» de matchLabel. */}
                    <Notice
                      tone={lento ? "warn" : "info"}
                      title={`${lento ? "Tarda en llegar" : "Cargando"} la pizarra de ${(() => {
                        const n = partido.competition.match(/^Jornada\s+(\d+)/i);

                        return `${n ? `J${n[1].padStart(2, "0")} · ` : ""}${rivalCorto(partido.opponent)} (${partido.isHome ? "casa" : "fuera"})`;
                      })()}${lento ? "" : "…"}`}
                    >
                      {lento ? (
                        <span className="flex flex-wrap items-center gap-2">
                          Lo guardado de este partido aún no ha contestado.
                          <Button icon={RefreshCw} onClick={() => reload()}>
                            Reintentar
                          </Button>
                        </span>
                      ) : (
                        "Se está leyendo lo que ya hay guardado de este partido."
                      )}
                    </Notice>
                  </div>
                )}

                {/*
                | 10/11/2026 (jueces): una sola caja y una sola acción principal.
                | Con partido anterior, copiarlo (trae jugadores, flechas y
                | consignas) y después «Poner el once»; sin él, colocar con lo
                | aprendido. Las consignas que trae la plantilla en blanco son
                | las que se dejaron «para las siguientes»: se dice.
                */}
                {/* 12/11/2026 (jueces): una línea y un botón que hace las dos cosas
                    (copiar y poner el once); lo que falta por diapositiva va en la tira. */}
                {!guardado && !leyendo && (
                  <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] px-4 py-2.5 sm:flex-row sm:items-center">
                    {/* 16/11/2026 (jueces): el rótulo en tinta del tema (en blanco no se
                        leía en modo día), sin la «@» y con lo que se copia contado. */}
                    {/*
                    | 17/12/2026 (estilo visual común, 2.ª vuelta, fútbol, análisis y
                    | marketing): una Pastilla de estado que no se contradice con el
                    | lienzo («Plantilla guardada» si la plantilla en blanco ya trae
                    | flechas, rivales o consignas; «Pizarra sin empezar» si no), una
                    | línea corta con la cuenta REAL de lo que se copia y todo lo demás
                    | al ⓘ. El único botón oro, a la derecha.
                    */}
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/80">
                      {/*
                      | 27/12/2026 (análisis y fútbol): una sola frase en vez de tres
                      | rótulos («Plantilla guardada…», «12 diapositivas con jugadores…»,
                      | «Plantilla en blanco»): «Europa sin jugadores todavía: copia las
                      | 12 de la J17», y que al copiar sustituyen a las de la tira.
                      */}
                      {(() => {
                        const plantillaConAlgo = Boolean(
                          tablero?.slides.some((s) => s.fichas.length > 0 || (s.trazos?.length ?? 0) > 0 || (s.rivales?.length ?? 0) > 0 || s.notas.some((n) => n.trim())),
                        );
                        return (
                          <Pastilla color={plantillaConAlgo ? ESTADO.bajo : ESTADO.medio} fuerte titulo={plantillaConAlgo ? "La plantilla en blanco ya trae flechas o consignas guardadas «para las siguientes»; los jugadores de esta jornada aún no están puestos." : "Sin nada guardado para esta jornada."}>
                            {`${rivalCorto(tablero?.rival || partido.opponent)} sin jugadores todavía`}
                          </Pastilla>
                        );
                      })()}
                      {anterior
                        ? (() => {
                            const origen = store.tableros?.[anterior.id];
                            const conFichas = (origen?.slides ?? []).filter((s) => s.fichas.length > 0);
                            const jugadores = new Set(conFichas.flatMap((s) => s.fichas.map((f) => f.playerId).filter(Boolean))).size;
                            const n = anterior.competition.match(/^Jornada\s+(\d+)/i);
                            const corta = n ? `la J${n[1].padStart(2, "0")}` : `${rivalCorto(anterior.opponent)} (${anterior.isHome ? "casa" : "fuera"})`;
                            const de = `${n ? `la J${n[1].padStart(2, "0")} · ` : ""}${anterior.opponent} (${anterior.isHome ? "casa" : "fuera"})`;
                            const enBlanco = tablero?.slides.length ?? 0;

                            return (
                              <>
                                <span className="min-w-0">
                                  {/* Se copian TODAS las de la jornada (copiaTablero), no sólo las que tienen gente. */}
                                  {(() => {
                                    const copiadas = origen?.slides.length ?? 0;
                                    return copiadas
                                      ? `copia ${copiadas === 1 ? "la de" : `las ${copiadas} de`} ${corta}${enBlanco && copiadas !== enBlanco ? ` (sustituyen a estas ${enBlanco})` : ""}`
                                      : `copia la pizarra de ${corta}`;
                                  })()}
                                </span>
                                <InfoTip etiqueta="Qué trae la copia">
                                  <span className="block">
                                    {conFichas.length
                                      ? `${conFichas.length} ${conFichas.length === 1 ? "diapositiva" : "diapositivas"} con ${jugadores} ${jugadores === 1 ? "jugador" : "jugadores"}, sus flechas y sus consignas, de ${de}`
                                      : `Jugadores, flechas y consignas de ${de}`}
                                    {delOnce.length > 0 ? ", con el once de la pizarra táctica ya puesto" : ""}. Se puede deshacer.
                                    {/* 11/12/2026 (jueces): «Trae 10 diapositivas» y debajo se listaban 9: se dice de dónde sale la diferencia. */}
                                    {conFichas.length && enBlanco && conFichas.length !== enBlanco
                                      ? ` La tira de abajo es la plantilla en blanco, con ${enBlanco}; al copiar quedan las de ${corta}.`
                                      : ""}
                                  </span>
                                  {/* 16/11/2026 (jueces, ronda 18): las consignas que se ven ahora son las guardadas «para las siguientes». */}
                                  {tablero?.slides.some((s) => s.notas.some((n) => n.trim())) && (
                                    <span className="mt-1 block">Las flechas y consignas que se ven son las de la plantilla guardada; al copiar llegan las de esa jornada con el once cambiado.</span>
                                  )}
                                  {/* 17/11/2026 (jueces, ronda 20): que se puede volver atrás. */}
                                  <span className="mt-1 block">La copia queda como versión en «Histórico de la jornada»: se puede deshacer con ↶ o volver a otra versión.</span>
                                </InfoTip>
                              </>
                            );
                          })()
                        : <span>Coloca con lo aprendido o pincha un hueco del campo.</span>}
                    </div>
                    {anterior ? (
                      <Button
                        icon={Copy}
                        tone="primary"
                        onClick={() => copiaDelAnterior(delOnce.length > 0)}
                        title={`Traer las diapositivas de ${matchLabel(anterior)}${delOnce.length > 0 ? " y cambiar a los que no están en el once" : ""}`}
                      >
                        {(() => {
                          const n = anterior.competition.match(/^Jornada\s+(\d+)/i);
                          const de = n ? `J${n[1].padStart(2, "0")}` : matchLabel(anterior);
                          /* 27/12/2026 (fútbol): cuántas se copian, dicho en el botón. */
                          const cuantas = store.tableros?.[anterior.id]?.slides.length ?? 0;
                          const lasDe = cuantas > 1 ? `las ${cuantas} de ${de}` : `de ${de}`;

                          return delOnce.length > 0 ? `Copiar ${lasDe} y poner el once` : `Copiar ${lasDe}`;
                        })()}
                      </Button>
                    ) : (
                      <Button icon={Wand2} tone="primary" onClick={() => coloca(true)} disabled={!tablero || aprendidos === 0}>
                        Colocar en todas
                      </Button>
                    )}
                  </div>
                )}

                {/* ================== TIRA DE DIAPOSITIVAS ================= */}

                <div className="mt-6">
                  <Panel
                    title="Diapositivas"
                    subtitle={`${
                      leyendo
                        ? "Cargando lo guardado"
                        : !guardado
                        ? /* 27/12/2026: el aviso de arriba ya dice que se sustituyen al copiar. */
                          "Plantilla en blanco, hasta copiar"
                        : totales.cubiertos >= totales.total
                        ? /* Quién no aparece en alguna diapositiva se dice una sola vez, en «Control de la convocatoria». */
                          /* 07/11/2026 (jueces): «Todos los puestos tienen jugador» convivía con
                             «7 avisos» de la convocatoria; esto sólo comprueba que no hay huecos. */
                          "Ningún puesto vacío"
                        : `${totales.total - totales.cubiertos} ${
                            totales.total - totales.cubiertos === 1 ? "puesto sin jugador" : "puestos sin jugador"
                          }`
                    } · arrastra para cambiar el orden`}
                    icon={LayoutGrid}
                    action={
                      /*
                      | 01/11/2026 (expertos): quien está dibujado sin estar en
                      | el once de la pizarra táctica se avisa aquí, a la vista,
                      | con en cuántas diapositivas sale. Pulsar abre el cambio.
                      */
                      fueraConCuenta.length > 0 ? (
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          {fueraConCuenta.map((uno) => {
                            const nombre = porId.get(uno.playerId)?.apodo || porId.get(uno.playerId)?.nombre || uno.playerId;

                            return (
                              <button
                                key={uno.playerId}
                                type="button"
                                onClick={() => setCambiando({ sale: uno.playerId })}
                                title={`Poner a otro en el sitio de ${nombre} en todas las diapositivas`}
                                className="inline-flex min-h-[30px] min-w-0 items-center gap-1.5 rounded-lg border border-amber-300/40 bg-amber-300/10 px-2.5 text-left text-[13px] text-amber-200 transition hover:border-amber-300/70"
                              >
                                <AlertTriangle size={13} className="shrink-0" />
                                <span className="min-w-0">
                                  <b className="font-semibold">{nombre}</b> no está en el once · aparece en{" "}
                                  {uno.slides === 1 ? "1 diapositiva" : `${uno.slides} diapositivas`}
                                </span>
                                <Repeat size={12} className="shrink-0 opacity-70" />
                              </button>
                            );
                          })}
                        </div>
                      ) : undefined
                    }
                  >
                    {/* 17/12/2026 (estilo visual común, 2.ª vuelta, fútbol y marketing): las diapositivas en una fila que se desliza con fundido (antes, muro de chips en dos filas y, en el móvil, nueve apiladas). */}
                    <FilaConFundido etiqueta="Diapositivas" className="gap-1.5">
                      {tablero?.slides.map((item, indice) => {
                        const { total, cubiertos } = cuentaPuestos(item);
                        const activo = indice === activa;
                        const destino = encima === indice;

                        return (
                          <button
                            key={item.id}
                            type="button"
                            /*
                              El orden se cambia arrastrando, que es como se
                              ordena una charla. Los botones de flecha siguen
                              ahí para el teclado y para quien no arrastre.
                            */
                            draggable
                            onDragStart={(event) => {
                              arrastrando.current = indice;
                              event.dataTransfer.effectAllowed = "move";
                              /* Firefox no arranca el arrastre sin datos. */
                              event.dataTransfer.setData("text/plain", item.id);
                            }}
                            onDragOver={(event) => {
                              if (arrastrando.current === null) return;
                              event.preventDefault();
                              event.dataTransfer.dropEffect = "move";
                              setEncima(indice);
                            }}
                            onDragLeave={() =>
                              setEncima((actual) =>
                                actual === indice ? null : actual,
                              )
                            }
                            onDrop={(event) => {
                              event.preventDefault();

                              if (arrastrando.current !== null) {
                                mueveSlideA(arrastrando.current, indice);
                              }

                              arrastrando.current = null;
                              setEncima(null);
                            }}
                            onDragEnd={() => {
                              arrastrando.current = null;
                              setEncima(null);
                            }}
                            onClick={() => setPedida(indice)}
                            title={`${item.titulo} — arrastra para moverla de sitio`}
                            className={`min-w-0 shrink-0 cursor-grab rounded-xl border px-3 py-2 text-left transition active:cursor-grabbing ${item.oculta ? "border-dashed opacity-55 " : ""}${
                              destino
                                ? "border-[#C8A96B] bg-[#C8A96B]/25 text-white"
                                : activo
                                  ? "border-[#C8A96B] bg-[#C8A96B]/12"
                                  : "border-white/10 text-white/60 hover:border-white/25 hover:text-white"
                            }`}
                          >
                            {/* 01/11/2026 (expertos): el título entero, nunca con «…»:
                                el tipo arriba y el contexto debajo, en oro. */}
                            {(() => {
                              const visto = tituloVisible(tablero.slides, indice);
                              const corte = visto.indexOf(" · ");
                              const tipo = corte > 0 ? visto.slice(0, corte) : visto;
                              const contexto = corte > 0 ? visto.slice(corte + 3) : "";

                              return (
                                <span className="flex items-start gap-1.5">
                                  <GripVertical
                                    size={12}
                                    className="mt-0.5 shrink-0 text-white/25"
                                  />

                                  {/* 27/12/2026 (análisis): una miniatura del campo por diapositiva, no sólo texto. */}
                                  <MiniaturaSlide slide={item} />

                                  <span className="block min-w-0 max-w-[240px]">
                                    <span className="block text-[12px] font-semibold uppercase tracking-wide">
                                      {indice + 1}. {tipo}
                                    </span>

                                    {contexto && (
                                      <span className="block text-[11px] font-medium leading-snug text-[color:var(--rmcf-gold-ink)]">
                                        {contexto}
                                      </span>
                                    )}
                                  </span>
                                </span>
                              );
                            })()}

                            {/* La cifra, sólo si falta alguien: completa no hace falta decir nada. */}
                            {/* 12/11/2026 (jueces): también sin empezar, diapositiva a diapositiva («0/10»). */}
                            {/* 17/11/2026 (ronda 19): sin empezar, nueve «0/10» no decían nada: no sale. */}
                            {item.oculta && (
                              <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-white/55">
                                <EyeOff size={11} /> No se exporta
                              </span>
                            )}
                            {guardado && !item.oculta && (!total || cubiertos < total) && (
                              <span className="block text-[11px] tabular-nums text-amber-300/80">
                                {total ? `${cubiertos}/${total} colocados` : "Libre"}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </FilaConFundido>

                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/8 pt-3">
                      <label className="min-w-0">
                        <span className="sr-only">Añadir diapositiva</span>

                        <select
                          value=""
                          onChange={(event) => {
                            if (event.target.value) anadeSlide(event.target.value);
                          }}
                          className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/70 outline-none transition focus:border-[#C8A96B]/50 max-sm:min-h-[44px]"
                        >
                          <option value="">+ Añadir diapositiva…</option>

                          {PLANTILLAS.map((plantilla) => (
                            <option
                              key={plantilla.key}
                              value={plantilla.key}
                              className="bg-[#11161C]"
                            >
                              {plantilla.titulo}
                            </option>
                          ))}
                        </select>
                      </label>

                      {/*
                      | 17/12/2026 (estilo visual común, 2.ª vuelta, los tres jueces):
                      | a la vista, mover (flechas) y «Colocar en esta»; Duplicar, Ocultar
                      | al exportar, Abrir en el laboratorio y Quitar (con su
                      | confirmación), en un solo «⋯». Nada se quita.
                      */}
                      <Button
                        icon={ChevronLeft}
                        onClick={() => mueveSlide(-1)}
                        disabled={activa === 0}
                        aria-label="Adelantar la diapositiva"
                        title="Adelantar esta diapositiva un puesto (Alt+←)"
                      />

                      <Button
                        icon={ChevronRight}
                        onClick={() => mueveSlide(1)}
                        disabled={
                          !tablero || activa >= tablero.slides.length - 1
                        }
                        aria-label="Retrasar la diapositiva"
                        title="Retrasar esta diapositiva un puesto (Alt+→)"
                      />

                      <Button
                        icon={Wand2}
                        onClick={() => coloca(false)}
                        disabled={aprendidos === 0}
                        title="Rellenar los puestos vacíos de esta diapositiva"
                      >
                        Colocar en esta
                      </Button>

                      <Desplegable
                        etiqueta="Más acciones de esta diapositiva"
                        className="sm:ml-auto"
                        ancho={290}
                        boton={<MoreHorizontal size={16} aria-hidden />}
                      >
                        {(cierra) => {
                          const fila = "flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-white/80 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40";
                          return (
                            <>
                              <button
                                type="button"
                                role="menuitem"
                                className={fila}
                                title="Duplicar esta diapositiva justo detrás (Ctrl+D)"
                                onClick={() => {
                                  duplicaSlide();
                                  cierra();
                                }}
                              >
                                <CopyPlus size={14} aria-hidden /> Duplicar
                              </button>
                              {/* Ocultar sin borrar (12/12/2026): en este partido no se usa, pero se queda. */}
                              <button
                                type="button"
                                role="menuitemcheckbox"
                                className={fila}
                                aria-checked={Boolean(slide?.oculta)}
                                title={slide?.oculta ? "Volver a sacarla en el PDF, el PPT, «Tal cual», el PDF por jugador y el informe" : "No sacarla en las exportaciones de este partido, sin borrarla"}
                                onClick={() => {
                                  cierra();
                                  if (!slide) return;
                                  const id = slide.id;
                                  const ocultar = !slide.oculta;
                                  if (ocultar && visibles.length <= 1) {
                                    toast.info("Tiene que quedar al menos una diapositiva para exportar");
                                    return;
                                  }
                                  mutaTablero((actual) => ({ ...actual, slides: actual.slides.map((s) => (s.id === id ? { ...s, oculta: ocultar || undefined } : s)) }));
                                }}
                              >
                                {slide?.oculta ? <Eye size={14} aria-hidden /> : <EyeOff size={14} aria-hidden />}
                                {slide?.oculta ? "Volver a exportarla" : "Ocultar al exportar"}
                              </button>
                              {admin && (
                                <button
                                  type="button"
                                  role="menuitem"
                                  className={fila}
                                  disabled={!slide}
                                  title="Llévala al laboratorio de ABP: escena 3D, simulación, xG, variantes y comparador. Desde allí vuelve a la pizarra como nueva o sustituyendo ésta."
                                  onClick={() => {
                                    cierra();
                                    abreEnLab();
                                  }}
                                >
                                  <FlaskConical size={14} aria-hidden /> Abrir en el laboratorio
                                </button>
                              )}
                              {/* 16/11/2026 (jueces): con confirmación si la diapositiva tiene algo (el «Deshacer» sigue). */}
                              <button
                                type="button"
                                role="menuitem"
                                className={`${fila} border-t border-white/10`}
                                disabled={!tablero || tablero.slides.length <= 1}
                                onClick={async () => {
                                  cierra();
                                  if (!slide) return;
                                  const conAlgo = slide.fichas.length > 0 || slide.notas.some((n) => n.trim());
                                  if (
                                    conAlgo &&
                                    !(await confirmar({
                                      titulo: `¿Quitar «${slide.titulo}»?`,
                                      texto: `Lleva ${slide.fichas.length} ${slide.fichas.length === 1 ? "ficha" : "fichas"} y sus consignas. Se puede deshacer justo después.`,
                                      aceptar: "Quitar",
                                      peligro: true,
                                    }))
                                  )
                                    return;
                                  quitaSlide();
                                }}
                              >
                                <Trash2 size={14} aria-hidden style={{ color: ESTADO.mal }} /> Quitar diapositiva
                              </button>
                            </>
                          );
                        }}
                      </Desplegable>
                    </div>
                  </Panel>
                </div>

                {/* ====================== TABLERO ===================== */}

                {slide && (
                  /*
                  | 27/12/2026 (marketing, 390 px): en el móvil se abre en modo
                  | lectura —lámina arriba— y las herramientas (Mover, Carrera,
                  | Balón, Fase…) van plegadas bajo «Editar». Desde sm, igual que antes.
                  */
                  <div className="mt-5 flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10">
                    <div className={`max-sm:order-4 ${editarMovil ? "" : "max-sm:hidden"}`}>
                    <BarraDibujo
                      herramienta={herramienta}
                      onHerramienta={(nueva) => {
                        setHerramienta(nueva);
                        setTrazoElegido(null);
                        setRivalElegido(null);
                      }}
                      fase={fase}
                      onFase={setFase}
                      elegido={trazoEnMano}
                      onCambiarElegido={(cambio) =>
                        trazoEnMano && cambiaTrazo(trazoEnMano.id, cambio)
                      }
                      onBorrarElegido={() => trazoEnMano && borraTrazo(trazoEnMano.id)}
                      puedeDeshacer={hayDeshacer.partido === partido?.id && hayDeshacer.atras > 0}
                      puedeRehacer={hayDeshacer.partido === partido?.id && hayDeshacer.adelante > 0}
                      onDeshacer={deshaz}
                      onRehacer={rehaz}
                      fases={fases}
                      reproduciendo={tiempo != null}
                      onReproducir={reproduce}
                      onParar={paraReproduccion}
                      onProyectar={() => setProyectando(activa)}
                      trazos={trazos.length}
                      rival={rivalEnMano}
                      onDorsalRival={(dorsal) =>
                        rivalEnMano &&
                        cambiaRivalDibujado(
                          rivalEnMano.id,
                          { dorsal: dorsal.trim() ? dorsal.toUpperCase() : undefined },
                          `texto:dorsal:${rivalEnMano.id}`,
                        )
                      }
                      onBorrarRival={() => rivalEnMano && quitaRivalDibujado(rivalEnMano.id)}
                      ficha={fichaElegida}
                      onCambiarJugador={() => {
                        const ficha = slide.fichas.find((item) => item.id === seleccion);

                        if (ficha) setEditando(ficha.puesto && puestoDe(slide, ficha.puesto) ? ficha.puesto : `${CLAVE_SUELTA}${ficha.id}`);
                      }}
                      onQuitarFicha={() => {
                        if (!seleccion) return;

                        mutaSlide((actual) => quitaFichas(actual, (item) => item.id === seleccion));
                        setSeleccion(null);
                      }}
                      atajos={atajos}
                      onAtajos={setAtajos}
                    />
                    </div>

                    {/*
                    | Su defensa y el vídeo de la jugada, justo encima del
                    | tablero: son las dos cosas que se hacen con la rutina ya
                    | dibujada, antes de llevarla a la sala.
                    */}
                    {(familiaDePlantilla(slide.plantilla) || fases > 0 || slide.plantilla === "corner-def") && (
                      <div className={`flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2 max-sm:order-4 ${editarMovil ? "" : "max-sm:hidden"}`}>
                        {familiaDePlantilla(slide.plantilla) && (
                          <Button
                            icon={Users}
                            onClick={() => void ponSuDefensa()}
                            disabled={poniendoDefensa}
                            title="Coloca al rival como defiende esta acción según su scouting de ABP, con el dorsal de sus rematadores"
                          >
                            {poniendoDefensa ? "Leyendo su scouting…" : "Poner su defensa"}
                          </Button>
                        )}

                        {slide.plantilla === "corner-def" && (
                          <PropuestaMarcas
                            slide={slide}
                            rival={tablero?.rival || partido?.opponent || ""}
                            players={players}
                            onAplicar={(filas) =>
                              mutaSlide((actual) => {
                                /* Quien ya estaba en esa marca se queda tal cual (con sus carreras). */
                                const cambian = filas.filter((fila) => !actual.fichas.some((f) => f.puesto === fila.puesto && f.playerId === fila.playerId));
                                const huecos = new Set(cambian.map((fila) => fila.puesto));
                                const entran = new Set(cambian.map((fila) => fila.playerId).filter(Boolean));
                                /* Las del hueco las hereda el que entra (fichaEnPuesto); las del que deja otro puesto vuelven a ese sitio. */
                                const sin = quitaFichas(
                                  { ...actual, fichas: actual.fichas.filter((f) => !(f.puesto && huecos.has(f.puesto))) },
                                  (f) => entran.has(f.playerId),
                                );
                                const marcas = { ...(actual.marcas ?? {}) };

                                for (const fila of filas) {
                                  if (fila.dorsal && fila.playerId) marcas[fila.puesto] = fila.dorsal;
                                  else delete marcas[fila.puesto];
                                }

                                return {
                                  ...sin,
                                  fichas: [
                                    ...sin.fichas,
                                    ...cambian.flatMap((fila) => (fila.playerId ? [fichaEnPuesto(actual, fila.playerId, puestoDe(actual, fila.puesto))] : [])),
                                  ],
                                  marcas,
                                };
                              }, "marcas:propuesta")
                            }
                          />
                        )}

                        <VideoJugada
                          slide={slide}
                          titulo={tablero ? tituloVisible(tablero.slides, activa) : slide.titulo}
                          players={porId}
                          temporada={temporadaCorta(RATINGS_SEASON)}
                          rival={nombreRivalPieza(tablero?.rival || partido.opponent)}
                          jornada={tablero?.jornada ? `J${tablero.jornada}` : undefined}
                        />
                      </div>
                    )}

                    {/* 30/12/2026: capas de ayuda (segunda jugada del córner y zona del portero). */}
                    <CapasLamina
                      slide={slide}
                      slides={tablero?.slides ?? []}
                      players={porId}
                      onCambiar={mutaSlide}
                      className={`max-sm:order-4 ${editarMovil ? "" : "max-sm:hidden"}`}
                    />

                    {/* 07/11/2026 (jueces): en el móvil, la acción principal va
                        encima de la lámina y no escondida debajo: en vertical es
                        una miniatura que no se lee. */}
                    <div className="border-b border-white/10 px-3 py-2 sm:hidden max-sm:order-1">
                      <Button tone="primary" icon={Smartphone} onClick={() => setProyectando(activa)}>
                        Ver la lámina en grande (horizontal)
                      </Button>
                    </div>

                    {/* Una sigla con dos significados en la misma diapositiva: se avisa, no se bloquea. */}
                    {/* Un solo aviso, discreto, y el arreglo en un toque (06/11/2026). */}
                    {(() => {
                      const choques = siglasQueChocan(puestosDe(slide));
                      if (!choques.length) return null;
                      const nuevas = siglasSinChoque(puestosDe(slide));
                      return (
                        <p className="flex flex-wrap items-center gap-1.5 border-b border-white/10 bg-amber-300/[0.06] px-3 py-1.5 text-[12px] text-amber-200 max-sm:order-4">
                          <AlertTriangle size={13} className="shrink-0" />
                          {/* 16/11/2026 (jueces): en palabras del cuerpo técnico, no «R = Rechace largo / Zaguero». */}
                          <span>
                            {choques
                              .map((c) => `${c.significados.length === 2 ? "Dos puestos" : `${c.significados.length} puestos`} comparten la sigla ${c.sigla} (${c.significados.join(" y ").toLowerCase()})`)
                              .join(" · ")}
                            : en la sala no se distinguen.
                          </span>
                          {Object.keys(nuevas).length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                cambiaTexto((textos) => ({ ...textos, siglas: { ...(textos.siglas ?? {}), ...nuevas } }))
                              }
                              className="rounded-md border border-current px-2 py-0.5 font-semibold"
                            >
                              Renombrarlos {Object.values(nuevas).join(" y ")}
                            </button>
                          )}
                        </p>
                      );
                    })()}

                    {/* 12/11/2026 (jueces): en el móvil, la miniatura lleva su propio
                        «ampliar» encima, a un toque del pulgar (44 px). */}
                    {resumenDelRival && (
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-white/10 bg-[#8E1B2C]/[0.08] px-3 py-2 text-[13px] text-white/80 max-sm:order-3">
                        <b className="font-semibold">Lo que más hace {rivalCorto(equipoRival)} aquí</b>
                        <span className="tabular-nums text-white/60">
                          {cuentaRival}
                        </span>
                        {partesRival.map((parte) => (
                          <span key={parte} className="tabular-nums">· {parte}</span>
                        ))}
                        <InfoTip etiqueta="De dónde sale">
                          Acciones de {equipoRival} atacando esta jugada, registradas en su scouting de balón parado (el mismo de «Su balón parado» y «Poner su defensa»). Entre paréntesis, cuántas veces sobre las registradas. Sólo se ve en la pantalla: no sale en lo exportado.
                        </InfoTip>
                        <Link
                          href={`/scout-rival-abp?equipo=${encodeURIComponent(equipoRival)}`}
                          className="font-semibold text-[color:var(--rmcf-gold-ink)] underline-offset-2 hover:underline"
                        >
                          Su balón parado →
                        </Link>
                      </p>
                    )}

                    <div className={`relative max-sm:order-2 ${barlowCondensed.className}`} ref={laminaPantalla}>
                    <button
                      type="button"
                      data-fuera-de-exportar="si"
                      onClick={() => setProyectando(activa)}
                      aria-label="Ver la lámina en grande, en horizontal"
                      className="absolute right-2 top-2 z-[60] grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-[#0F2036]/85 text-white shadow-lg sm:hidden"
                    >
                      <Maximize2 size={18} />
                    </button>
                    <TableroSlide
                      slide={slide}
                      titulo={tablero ? tituloVisible(tablero.slides, activa) : undefined}
                      players={porId}
                      temporada={temporadaCorta(RATINGS_SEASON)}
                      rival={nombreRivalPieza(tablero?.rival || partido.opponent)}
                      seleccion={seleccion}
                      onSeleccionar={setSeleccion}
                      onMover={(id, x, y) => mueveFicha(id, x, y, `gesto:${gesto.current}`)}
                      onSoltarSobre={(id, sobre, origen) => intercambiaFichas(id, sobre, origen, `gesto:${gesto.current}`)}
                      onQuitar={(id) => {
                        mutaSlide((actual) => quitaFichas(actual, (ficha) => ficha.id === id));

                        setSeleccion(null);
                      }}
                      onPulsarPuesto={setEditando}
                      herramienta={herramienta}
                      fase={fase}
                      trazoElegido={trazoElegido}
                      onElegirTrazo={setTrazoElegido}
                      onCrearTrazo={creaTrazo}
                      onCambiarTrazo={(id, cambio) =>
                        cambiaTrazo(id, cambio, `gesto:${gesto.current}`)
                      }
                      onPasoNuevo={pasoNuevo}
                      tiempo={tiempo}
                      rivalElegido={rivalElegido}
                      onElegirRival={setRivalElegido}
                      onCrearRival={creaRival}
                      onMoverRival={(id, x, y) =>
                        cambiaRivalDibujado(id, { x, y }, `gesto:${gesto.current}`)
                      }
                      onCambiarTexto={cambiaTextoEnSitio}
                      onMoverCapa={(cual, x, y) =>
                        mutaSlide((actual) => {
                          if (cual === "portero" || cual === "tam-portero") {
                            const zona = actual.zonaPortero;

                            if (!zona) return actual;

                            /* El tirador es la esquina de abajo a la derecha: el centro no se mueve, crece hacia los dos lados. */
                            const nueva =
                              cual === "portero"
                                ? { ...zona, x, y }
                                : { ...zona, w: Math.abs(x - zona.x) * 2, h: Math.abs(y - zona.y) * 2 };

                            return { ...actual, zonaPortero: limitaZonaPortero(nueva) };
                          }

                          const zonas = { ...(actual.segunda?.zonas ?? {}) };

                          zonas[cual] = { ...zonas[cual], x, y };

                          return { ...actual, segunda: { activa: actual.segunda?.activa ?? true, zonas } };
                        }, `gesto:${gesto.current}`)
                      }
                      /* 17/11/2026 (jueces, ronda 20): sin empezar, las consignas nombran a jugadores de otra jornada: se dice en la lámina. */
                      origenConsignas={
                        !guardado && !leyendo && slide.notas.some((n) => n.trim())
                          ? anterior
                            ? `Consignas de otra semana, no proyectar · al copiar llegan las de ${(() => {
                                const n = anterior.competition.match(/^Jornada\s+(\d+)/i);
                                return n ? `la J${n[1].padStart(2, "0")} · ${anterior.opponent}` : anterior.opponent;
                              })()}`
                            : "Consignas de otra semana, no proyectar"
                          : ""
                      }
                    />
                    </div>

                    {/*
                    | En el móvil en vertical la diapositiva es una miniatura: se
                    | ofrece verla a pantalla completa (el proyector intenta girar
                    | a horizontal) y las consignas van debajo como texto normal.
                    */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-white/10 px-3 py-2 sm:hidden max-sm:order-3">
                      <Button
                        icon={editarMovil ? ChevronUp : Pencil}
                        onClick={() => setEditarMovil((v) => !v)}
                        aria-expanded={editarMovil}
                      >
                        {editarMovil ? "Cerrar la edición" : "Editar la lámina"}
                      </Button>
                    </div>

                    <div className="mt-3 space-y-3 sm:hidden max-sm:order-5">

                      {/* 29/10/2026: la miniatura no deja leer los rótulos de las asignaciones; van también en texto. */}
                      {slide.fichas.length > 0 && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">
                            Asignaciones
                          </p>

                          {/* 29/10/2026: agrupadas como en la diapositiva
                              (Equilibrio, Bloqueos, Rechace…), con el rótulo
                              del grupo encima y el puesto escrito entero: las
                              siglas sueltas (BZ, RL, D1) no se entendían. */}
                          {/* 30/10/2026 (expertos): con los rótulos de grupo
                              que lleva la lámina (los reescritos de esta
                              diapositiva, no los de la plantilla) y la misma
                              sigla de la chapa delante del puesto: «C · Corta». */}
                          <div className="space-y-2.5">
                            {[
                              ...gruposDe(slide),
                              ...[...new Set(puestosDe(slide).map((puesto) => puesto.grupo))]
                                .filter((key) => !gruposDe(slide).some((grupo) => grupo.key === key))
                                .map((key) => ({ key, label: key })),
                            ].flatMap((grupo) => {
                              const filas = puestosDeGrupo(slide, grupo.key).flatMap((puesto) => {
                                const ficha = slide.fichas.find((item) => item.puesto === puesto.key);
                                const jugador = ficha ? players.find((item) => item.id === ficha.playerId) : undefined;

                                /* 05/12/2026 (jueces): más compacto y el nombre lleva a su ficha
                                   y a su seguimiento, con el jugador ya elegido (por nombre: los
                                   JUG-XX de la hoja se renumeran). */
                                const nombreJugador = jugador?.nombre || "";

                                return ficha ? [
                                  <li key={puesto.key} className="flex min-w-0 gap-2 text-sm leading-snug text-white/85">
                                    <span className="w-28 shrink-0 text-[12px] text-[color:var(--rmcf-gold-ink)] [overflow-wrap:anywhere]">
                                      <b className="font-bold">{siglaDe(puesto)}</b> · {puesto.label}
                                    </span>
                                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                                      {nombreJugador ? (
                                        <>
                                          <Link
                                            href={hrefJugador("ficha", { nombre: nombreJugador })}
                                            className="font-semibold underline decoration-white/25 underline-offset-2 hover:decoration-[#C8A96B]"
                                          >
                                            {jugador?.apodo || nombreJugador}
                                          </Link>
                                          {" "}
                                          <Link
                                            href={hrefJugador("seguimiento", { nombre: nombreJugador })}
                                            className="text-[11px] text-white/50 underline-offset-2 hover:text-white hover:underline"
                                          >
                                            seguimiento
                                          </Link>
                                        </>
                                      ) : (
                                        <span className="font-semibold">{jugador?.apodo || ficha.playerId}</span>
                                      )}
                                    </span>
                                  </li>,
                                ] : [];
                              });

                              return filas.length ? [
                                <div key={grupo.key}>
                                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/40">{grupo.label}</p>
                                  <ul className="space-y-1">{filas}</ul>
                                </div>,
                              ] : [];
                            })}
                          </div>
                        </div>
                      )}

                      {lineasConsignas(slide.notas).length > 0 && (
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
                          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/45">
                            Consignas{!guardado && !leyendo ? " · de otra semana, no proyectar" : ""}
                          </p>

                          {/* 12/11/2026 (jueces): con la misma letra que en la lámina (A, B, C…), no «1.», «2.». */}
                          {/* 27/12/2026 (fútbol): sin copiar la jornada, atenuadas: nombran a jugadores de otro partido. */}
                          <ul className={`space-y-1.5 ${!guardado && !leyendo ? "opacity-50" : ""}`}>
                            {lineasConsignas(slide.notas).map((linea, indice, todas) =>
                              linea.tipo === "subtitulo" ? (
                                <li
                                  key={`${indice}-${linea.texto}`}
                                  className="pt-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-white/45"
                                >
                                  {linea.texto}
                                </li>
                              ) : (
                                <li key={`${indice}-${linea.texto}`} className="flex gap-2 text-base leading-snug text-white/85">
                                  {/* 16/11/2026 (jueces): la letra en color fijo; con text-white el modo día la volvía tinta sobre el azul marino. */}
                                  <span
                                    className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded bg-[#0F2036] text-[12px] font-bold ring-1 ring-[#C8A96B]/60"
                                    style={{ color: "#F3E3BF" }}
                                  >
                                    {String.fromCharCode(64 + Math.min(26, todas.slice(0, indice + 1).filter((una) => una.tipo === "consigna").length))}
                                  </span>
                                  <span className="min-w-0">{ajustaNombres(linea.texto, players).replace(/^\s*\d+[.)ºª]?\s+/, "")}</span>
                                </li>
                              ),
                            )}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 17/11/2026 (jueces, ronda 20): sin empezar, fichas sueltas y textos van juntos en un «Más». */}
                <MasDeLaPizarra activo={!guardado && !leyendo}>
                {/* ==================== AÑADIR SUELTOS ================ */}

                {slide && (
                  <div className="mt-5">
                    <FichasSueltasPlegables plegado enCampo={slide.fichas.filter((ficha) => !ficha.puesto).length} plantilla={players.length}>
                    <Panel
                      title="Fichas sueltas"
                      subtitle="Alguien que no ocupa un puesto de la plantilla: se coloca a mano donde haga falta"
                      icon={Plus}
                    >
                      <div className="flex flex-wrap gap-1.5">
                        {players.map((player) => (
                          <button
                            key={player.id}
                            type="button"
                            onClick={() =>
                              mutaSlide((actual) => ({
                                ...actual,
                                fichas: [
                                  ...actual.fichas,
                                  fichaNueva(player.id, null, actual.fichas.length),
                                ],
                              }))
                            }
                            title={`Poner a ${player.apodo || player.nombre} en el campo`}
                            className="flex items-center gap-2 rounded-xl border border-white/10 px-2 py-1 text-xs text-white/65 transition hover:border-[#C8A96B]/50 hover:text-white"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={player.foto}
                              alt=""
                              className="h-6 w-6 rounded-md object-cover object-top"
                            />

                            <span className="max-w-[110px] truncate">
                              {player.apodo || player.nombre}
                            </span>
                          </button>
                        ))}
                      </div>
                    </Panel>
                    </FichasSueltasPlegables>
                  </div>
                )}

                {/* Con la pizarra sin empezar, textos, histórico y lo aprendido
                    van plegados: no hay nada que ajustar hasta que haya contenido. */}
                <PlegadoSiVacio vacio={!guardado} aprendidos={aprendidos}>
                {/* ====================== TEXTOS ====================== */}

                {slide && (
                  <details className="group mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3">
                    <summary className="cursor-pointer select-none text-xs font-medium text-white/70">
                      Textos de la diapositiva
                      <span className="ml-2 text-white/40">· título, señal, rutina y consignas</span>
                    </summary>
                    <div className="mt-3">
                    <TextosDeLaSlide
                      slide={slide}
                      jugadores={players}
                      guardadoParaSiguientes={Boolean(
                        store.textos?.[slide.plantilla],
                      )}
                      onTitulo={(titulo) =>
                        mutaSlide((actual) => ({ ...actual, titulo }), "texto:titulo")
                      }
                      onNotas={(notas) =>
                        mutaSlide((actual) => ({ ...actual, notas }), "texto:notas")
                      }
                      onGuion={(clave, texto) =>
                        mutaSlide((actual) => {
                          const guion = { ...actual.guion, [clave]: texto };

                          if (!texto.trim()) delete guion[clave];

                          const { guion: _antes, ...resto } = actual;

                          return Object.keys(guion).length ? { ...resto, guion } : resto;
                        }, `texto:guion:${clave}`)
                      }
                      onTexto={cambiaTexto}
                      onDejarParaLasSiguientes={() =>
                        dejaParaLasSiguientes(slide)
                      }
                      onVolverALaPlantilla={() => vuelveALaPlantilla(slide)}
                    />
                    </div>
                  </details>
                )}

                {/* ================== CONTROL DE GAZAPOS ============== */}

                {tablero && tablero.slides.length > 1 && (
                  <div className="mt-5">
                    <ControlDeGazapos
                      tablero={tablero}
                      players={porId}
                      onCambiar={(playerId) => setCambiando({ sale: playerId })}
                      onUsarPanel={(slideId, cruce) => {
                        const jugador = porId.get(cruce.playerId);
                        const nombres = [
                          cruce.nombre,
                          jugador?.apodo ?? "",
                          jugador?.nombre ?? "",
                          ...(jugador?.nombre ?? "").split(/\s+/).filter((parte) => parte.length >= 4),
                        ].filter(Boolean);

                        mutaTablero((actual) => ({
                          ...actual,
                          slides: actual.slides.map((una) =>
                            una.id === slideId
                              ? { ...una, notas: una.notas.map((nota) => quitaDeConsigna(nota, cruce.consigna, nombres)).filter((nota) => nota.trim()) }
                              : una,
                          ),
                        }));

                        toast.success(`${cruce.nombre} sale de «${cruce.consigna}»: manda el panel (${cruce.panel.toLocaleLowerCase("es-ES")})`);
                      }}
                      onIrA={(slideId) => {
                        const indice = tablero.slides.findIndex((una) => una.id === slideId);

                        if (indice < 0) return;

                        setPedida(indice);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    />
                  </div>
                )}

                {/* 29/10/2026: fuera la caja «Llevárselo a la sala» del final:
                    repetía los mismos botones de exportar de la cabecera. */}

                {/* ==================== HISTORIAL ===================== */}
                {/* 30/10/2026: histórico y aprendizaje, plegados en «Historial»:
                    el campo y las diapositivas mandan en la pantalla. */}

                <details className="group mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3">
                  <summary className="flex min-h-[44px] cursor-pointer select-none flex-wrap items-center gap-2 text-sm font-medium text-white/75">
                    <History size={15} className="text-[#C8A96B]" />
                    Historial
                    {/* En el móvil, sin el resumen (07/11/2026): no tiene acción y alarga la fila. */}
                    <span className="text-xs font-normal text-white/50 max-sm:hidden">
                      {[
                        versiones.length ? `${versiones.length} ${versiones.length === 1 ? "versión" : "versiones"}` : "",
                        versiones.length && !alDia ? "cambios sin congelar" : "",
                        aprendidos ? `${aprendidos} puestos aprendidos` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </summary>

                <div className="mt-3">
                  <Panel
                    title="Histórico de la jornada"
                    subtitle={
                      versiones.length
                        ? `${versiones.length} ${versiones.length === 1 ? "versión guardada" : "versiones guardadas"}${alDia ? " · lo que hay en pantalla ya está guardado" : " · hay cambios sin congelar"}`
                        : undefined
                    }
                    icon={History}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={etiquetaNueva}
                        onChange={(event) => setEtiquetaNueva(event.target.value)}
                        placeholder="Cómo se llama esta versión: «la del sábado», «con Loren fuera»…"
                        className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white outline-none transition placeholder:text-white/25 focus:border-[#C8A96B]/50"
                      />

                      <Button
                        tone="primary"
                        icon={Save}
                        onClick={guardaVersionAhora}
                        disabled={!tablero || !tieneFichas(tablero.slides)}
                      >
                        Guardar versión
                      </Button>
                    </div>

                    <div className="mt-3">
                      {versiones.length === 0 ? (
                        <p className="text-xs leading-relaxed text-white/40">
                          Cada jornada guarda las suyas: la de después de
                          entrenar el martes, la que se cambió el viernes y la
                          que se enseñó en la sala. Se guardan solas al dejar de
                          tocar la pizarra —y a mano con el botón, que además
                          las deja fijas— y se puede volver a cualquiera sin
                          perder la de ahora.
                        </p>
                      ) : (
                        <HistorialVersiones
                          versiones={versiones}
                          enPantalla={versionEnPantalla?.id ?? null}
                          onRestaurar={restaura}
                          onFijar={(version, fijada) =>
                            mutaTablero((actual) => fijaVersion(actual, version.id, fijada), undefined, true)
                          }
                          onRenombrar={(version, etiqueta) =>
                            mutaTablero((actual) => renombraVersion(actual, version.id, etiqueta), undefined, true)
                          }
                          onBorrar={borraVersion}
                        />
                      )}
                    </div>
                  </Panel>
                </div>

                {/* ================== LO QUE HA APRENDIDO ============= */}

                <div className="mt-5">
                  <Panel
                    title="Lo que ha aprendido"
                    subtitle={
                      aprendidos
                        ? `${aprendidos} puestos en los que ya ha visto a alguien: con eso rellena «Colocar en todas»`
                        : "Todavía nada: coloca a alguien y empieza a recordar"
                    }
                  >
                    {aprendidos === 0 ? (
                      <p className="text-xs leading-relaxed text-white/40">
                        Cada vez que pones a un jugador en un puesto queda
                        anotado. Cuando haya historial, «Colocar en todas» rellena
                        las diapositivas por prioridad: el que más veces ha
                        ocupado el puesto va primero y nadie se repite dentro de
                        una misma diapositiva —en las directas, dentro de un
                        mismo sitio: el mismo tirador puede estar en los tres—.
                      </p>
                    ) : (
                      <details className="group">
                        <summary className="cursor-pointer select-none text-xs font-medium text-white/60">
                          Ver a quién recuerda en cada puesto
                        </summary>

                        <div className="mt-3">
                          <MemoriaResumen store={store} porId={porId} />
                        </div>
                      </details>
                    )}
                  </Panel>
                </div>
                </details>
                </PlegadoSiVacio>
                </MasDeLaPizarra>
              </>
            )}
          </div>
        </section>
      </div>

      {slide && puestoEditado && (
        <SelectorJugador
          /* Cambiar de posición reinicia lo marcado: es otra decisión. */
          key={grupoEditado?.key ?? puestoEditado.key}
          puesto={puestoEditado}
          grupo={grupoEditado ?? undefined}
          players={players}
          memoria={
            grupoEditado
              ? memoriaDeGrupo(memoriaAlDia, grupoEditado.puestos)
              : (memoriaAlDia[puestoEditado.key] ?? [])
          }
          ocupadoPor={ocupadoPor}
          actual={
            slide.fichas.find((ficha) =>
              puestoEditado.key.startsWith(CLAVE_SUELTA)
                ? ficha.id === puestoEditado.key.slice(CLAVE_SUELTA.length)
                : ficha.puesto === puestoEditado.key,
            )?.playerId ?? null
          }
          elegidos={
            grupoEditado ? ocupantesDeGrupo(slide, grupoEditado.key) : undefined
          }
          onElegir={(playerId) => asigna(puestoEditado.key, playerId)}
          onGuardarGrupo={(playerIds) =>
            grupoEditado && asignaGrupo(grupoEditado.puestos, playerIds)
          }
          onQuitar={() => vacia(puestoEditado.key)}
          onCerrar={() => setEditando(null)}
        />
      )}

      {tablero && proyectando != null && (
        <div className={`contents ${barlowCondensed.className}`}>
        <ProyectaPizarra
          slides={tablero.slides}
          inicial={proyectando}
          players={porId}
          temporada={temporadaCorta(RATINGS_SEASON)}
          rival={nombreRivalPieza(tablero.rival || partido?.opponent)}
          portero={porteroOnce}
          onCerrar={(indice) => {
            setProyectando(null);
            setPedida(indice);
          }}
        />
        </div>
      )}

      {tablero && cambiando && (
        <CambiaJugador
          tablero={tablero}
          players={players}
          inicial={cambiando.sale}
          delOnce={delOnce}
          onAplicar={aplicaCambio}
          onCerrar={() => setCambiando(null)}
        />
      )}

      {/* Hasta que no están el calendario y el documento no se puede elegir dónde entra. */}
      {recibido && !cargando && !leyendo && (
        <RecibeDelLaboratorio
          recado={recibido.recado}
          partidos={partidos.map((item) => ({ id: item.id, label: etiquetaOpcion(item) }))}
          elegido={elegido}
          onElige={setElegido}
          tablero={tablero}
          onAplica={aplicaRecibido}
          onCerrar={cierraRecibido}
        />
      )}
    </main>
  );
}

/** 17/11/2026 (jueces, ronda 20): con la pizarra sin empezar, lo auxiliar en un solo «Más». */
function MasDeLaPizarra({ activo, children }: { activo: boolean; children: React.ReactNode }) {
  if (!activo) return <>{children}</>;

  return (
    <details className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3">
      <summary className="flex min-h-[44px] cursor-pointer select-none flex-wrap items-center gap-x-2 text-xs font-semibold text-white/75 sm:min-h-0">
        Más
        <span className="font-normal text-white/50">fichas sueltas, textos de cada diapositiva y puestos aprendidos</span>
      </summary>
      {children}
    </details>
  );
}

/** Pliega sus hijos bajo un resumen mientras no haya contenido que ajustar. */
/* 12/11/2026 (jueces): los dos plegables del final no decían qué tenían dentro; ahora llevan la cuenta. */
function FichasSueltasPlegables({
  plegado,
  enCampo = 0,
  plantilla = 0,
  children,
}: {
  plegado: boolean;
  /** Las sueltas que ya hay en esta diapositiva. */
  enCampo?: number;
  /** Los jugadores que se pueden poner. */
  plantilla?: number;
  children: React.ReactNode;
}) {
  if (!plegado) return <>{children}</>;

  return (
    <details className="rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3">
      <summary className="flex min-h-[44px] cursor-pointer select-none flex-wrap items-center gap-x-2 text-xs font-medium text-white/70 sm:min-h-0">
        Poner fichas sueltas
        <span className="font-normal text-white/60">
          {enCampo > 0 ? `${enCampo} en esta diapositiva · ` : ""}
          {/* 27/11/2026 (jueces): «45 jugadores para poner fuera de un puesto» no se entendía. */}
          {plantilla} de la plantilla, para colocar sin puesto en la jugada
        </span>
        {/* 20/11/2026 (jueces, ronda 4): qué hace, en una frase. */}
        <span className="basis-full text-[11px] font-normal text-white/55">
          Para dibujar a alguien que no tiene puesto en la jugada (un rechace, un hombre libre): se pincha y se coloca en el campo.
        </span>
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

function PlegadoSiVacio({ vacio, aprendidos = 0, children }: { vacio: boolean; aprendidos?: number; children: React.ReactNode }) {
  if (!vacio) return <>{children}</>;

  return (
    <details className="mt-5 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3">
      <summary className="flex min-h-[44px] cursor-pointer select-none flex-wrap items-center gap-x-2 text-xs font-medium text-white/70 sm:min-h-0">
        {/* 16/11/2026 (jueces): un verbo y nada de lo que está a cero («0 versiones»). */}
        Editar textos y ver los puestos aprendidos
        <span className="font-normal text-white/50">
          título y consignas de cada diapositiva
          {aprendidos > 0 ? ` · ${aprendidos} ${aprendidos === 1 ? "puesto aprendido" : "puestos aprendidos"}` : ""}
        </span>
      </summary>
      {children}
    </details>
  );
}

/* ------------------------------------------------------------------ */
/*  HISTÓRICO DE LA JORNADA                                            */
/* ------------------------------------------------------------------ */

/**
 * Las versiones de una jornada, de la más reciente a la más vieja.
 *
 * Cada línea dice lo que hace falta para reconocerla sin abrirla: cómo se
 * llama, cuándo se guardó, por qué —a mano o sola—, contra quién y cuántos
 * puestos tenía cubiertos. Las **fijadas** no se caen del histórico cuando
 * entran automáticas nuevas, y por eso se pueden marcar y desmarcar aquí.
 */
function HistorialVersiones({
  versiones,
  enPantalla,
  onRestaurar,
  onFijar,
  onRenombrar,
  onBorrar,
}: {
  versiones: VersionPizarra[];
  /** La versión que es, ahora mismo, la pizarra que se está viendo. */
  enPantalla: string | null;
  onRestaurar: (version: VersionPizarra) => void;
  onFijar: (version: VersionPizarra, fijada: boolean) => void;
  onRenombrar: (version: VersionPizarra, etiqueta: string) => void;
  onBorrar: (version: VersionPizarra) => void;
}) {
  const [renombrando, setRenombrando] = useState<string | null>(null);
  const [borrador, setBorrador] = useState("");

  const confirma = (version: VersionPizarra) => {
    if (borrador.trim() && borrador.trim() !== version.etiqueta) {
      onRenombrar(version, borrador);
    }

    setRenombrando(null);
  };

  /* Las automáticas y las de «antes de restaurar» van en una sola línea; a la
     vista quedan las guardadas a mano, las traídas de otra jornada, las fijadas
     y la que está en pantalla. */
  const destacada = (version: VersionPizarra) =>
    version.fijada ||
    version.id === enPantalla ||
    version.motivo === "mano" ||
    version.motivo === "copia";
  const visibles = versiones.filter(destacada);
  const agrupadas = versiones.filter((version) => !destacada(version));

  const fila = (version: VersionPizarra) => {
        const fichas = version.slides.reduce(
          (total, slide) => total + slide.fichas.length,
          0,
        );

        const esLaDeAhora = version.id === enPantalla;

        return (
          <li
            key={version.id}
            className={`flex min-w-0 flex-wrap items-center gap-2 rounded-xl border px-3 py-2 ${
              esLaDeAhora
                ? "border-[#C8A96B]/40 bg-[#C8A96B]/[0.06]"
                : "border-white/8"
            }`}
          >
            <div className="min-w-0 flex-1">
              {renombrando === version.id ? (
                <input
                  autoFocus
                  value={borrador}
                  onChange={(event) => setBorrador(event.target.value)}
                  onBlur={() => confirma(version)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") confirma(version);
                    if (event.key === "Escape") setRenombrando(null);
                  }}
                  className="w-full rounded-lg border border-[#C8A96B]/50 bg-white/[0.06] px-2 py-1 text-xs text-white outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRenombrando(version.id);
                    setBorrador(version.etiqueta);
                  }}
                  title="Cambiar el nombre de la versión"
                  className="flex min-w-0 items-center gap-1.5 text-left text-xs font-semibold text-white/85 transition hover:text-white"
                >
                  <span className="truncate">{version.etiqueta}</span>

                  <Pencil size={11} className="shrink-0 text-white/25" />
                </button>
              )}

              {/* «92 fichas» no se entendía (30/10/2026): son los puestos ocupados, sumando diapositivas. */}
              <span className="mt-0.5 block truncate text-[11px] text-white/50">
                {MOTIVO_LABEL[version.motivo]} · {etiquetaVersion(version.creada)}
                {version.rival ? ` · ${version.rival}` : ""} · {fichas}{" "}
                {fichas === 1 ? "puesto ocupado" : "puestos ocupados"} en {version.slides.length}{" "}
                {version.slides.length === 1 ? "diapositiva" : "diapositivas"}
                {esLaDeAhora ? " · es lo que hay en pantalla" : ""}
              </span>
            </div>

            <Button
              icon={RotateCcw}
              onClick={() => onRestaurar(version)}
              disabled={esLaDeAhora}
              title={
                esLaDeAhora
                  ? "Ya es la pizarra que está en pantalla"
                  : "Traer esta versión a la pizarra"
              }
            >
              Restaurar
            </Button>

            <Button
              icon={version.fijada ? PinOff : Pin}
              onClick={() => onFijar(version, !version.fijada)}
              title={
                version.fijada
                  ? "Dejar que se caiga del histórico cuando entren versiones nuevas"
                  : "Fijarla: no se caerá del histórico"
              }
            />

            <Button
              tone="danger"
              icon={Trash2}
              onClick={() => onBorrar(version)}
              title="Quitarla del histórico"
            />
          </li>
        );
  };

  return (
    <div>
      {visibles.length > 0 && <ul className="space-y-1.5">{visibles.map(fila)}</ul>}

      {agrupadas.length > 0 && (
        <details className={visibles.length > 0 ? "mt-2" : ""}>
          <summary className="cursor-pointer select-none text-xs font-medium text-white/60">
            {agrupadas.length === 1 ? "1 versión automática" : `${agrupadas.length} versiones automáticas`}
            {agrupadas.some((version) => version.motivo === "previa") ? " y de antes de restaurar" : ""}
          </summary>

          <ul className="mt-2 space-y-1.5">{agrupadas.map(fila)}</ul>
        </details>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  RESUMEN DE LA MEMORIA                                             */
/* ------------------------------------------------------------------ */

/**
 * Qué sabe la app, en cristiano.
 *
 * Se lee agrupado por diapositiva porque un puesto no significa lo mismo en
 * dos acciones distintas: el «RL» de un córner defensivo y el de una falta
 * lateral son dos sitios diferentes del campo.
 */
function MemoriaResumen({
  store,
  porId,
}: {
  store: PizarraStore;
  porId: Map<string, { apodo?: string; nombre: string }>;
}) {
  const memoriaAlDia = useMemo(
    () => normalizaMemoria(store.memoria ?? {}),
    [store.memoria],
  );

  const filas = useMemo(() => {
    const porPlantilla = new Map<
      string,
      { code: string; label: string; nombres: string[] }[]
    >();

    Object.entries(memoriaAlDia).forEach(([key, lista]) => {
      const [plantillaKey] = key.split(":");

      const plantilla = PLANTILLA_BY_KEY.get(plantillaKey);

      if (!plantilla) return;

      const puesto = plantilla.puestos.find((item) => item.key === key);

      if (!puesto) return;

      const nombres = lista
        .slice(0, 3)
        .map((item) => porId.get(item.playerId))
        .filter(Boolean)
        .map((player) => player!.apodo || player!.nombre);

      if (nombres.length === 0) return;

      const actuales = porPlantilla.get(plantilla.titulo) ?? [];

      actuales.push({ code: puesto.code, label: puesto.label, nombres });

      porPlantilla.set(plantilla.titulo, actuales);
    });

    return [...porPlantilla.entries()];
  }, [memoriaAlDia, porId]);

  if (filas.length === 0) {
    return (
      <p className="text-xs text-white/40">
        Hay historial, pero de jugadores que ya no están en la plantilla.
      </p>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {filas.map(([titulo, puestos]) => (
        <div key={titulo} className="min-w-0">
          <p className="mb-1.5 text-[11px] uppercase tracking-[0.16em] text-[#C8A96B]">
            {titulo}
          </p>

          <ul className="space-y-1">
            {puestos.map((puesto) => (
              <li
                key={puesto.code}
                className="flex min-w-0 items-baseline gap-2 text-xs"
              >
                <span
                  className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold text-white/60"
                  title={puesto.label}
                >
                  {puesto.code}
                </span>

                <span className="min-w-0 flex-1 truncate text-white/55">
                  {puesto.nombres.join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  TEXTOS DE LA DIAPOSITIVA                                           */
/* ------------------------------------------------------------------ */

/**
 * Todo lo que se lee en una diapositiva y no es un nombre de jugador.
 *
 * El título, las consignas, los rótulos de las cajas del panel y los de los
 * dibujos del campo salen de la plantilla, que es el pptx que el cuerpo
 * técnico montaba a mano. Sirve para la mayoría de las semanas y no para
 * todas: contra un equipo que ataca al segundo palo, «MARCAS» quiere decir
 * «MARCAS AL SEGUNDO PALO», y hasta ahora eso obligaba a tocar el código.
 *
 * **Escribir cambia sólo esta jornada.** Es lo normal y por eso no hay que
 * elegir nada para hacerlo. Que el cambio valga de aquí en adelante sí es una
 * decisión, y va en un botón aparte: deja estos textos como los que heredarán
 * las jornadas que se monten después, sin tocar las ya cerradas.
 */
function TextosDeLaSlide({
  slide,
  jugadores,
  guardadoParaSiguientes,
  onTitulo,
  onNotas,
  onGuion,
  onTexto,
  onDejarParaLasSiguientes,
  onVolverALaPlantilla,
}: {
  slide: SlidePizarra;
  /** La plantilla, para avisar de quien sale en las consignas sin ficha. */
  jugadores: { id: string; nombre?: string; apodo?: string }[];
  guardadoParaSiguientes: boolean;
  onTitulo: (titulo: string) => void;
  onNotas: (notas: string[]) => void;
  onGuion: (clave: (typeof CASILLAS_GUION)[number]["key"], texto: string) => void;
  onTexto: (fn: (textos: TextosSlide) => TextosSlide) => void;
  onDejarParaLasSiguientes: () => void;
  onVolverALaPlantilla: () => void;
}) {
  /* Los de la plantilla, para enseñarlos de marca de agua en cada casilla. */
  const grupos = gruposDePlantilla(slide);
  const adornos = adornosDePlantilla(slide);
  /* Con la sigla de la plantilla de marca de agua. */
  const puestos = puestosDePlantilla(slide);

  const propios = tieneTextosPropios(slide);

  const campo =
    "w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-[#C8A96B]/50";

  return (
    <Panel
      title="Textos de la diapositiva"
      subtitle="Lo que se lee en el tablero. Se cambia sólo para este partido salvo que lo dejes para las siguientes. También se escribe sobre la propia diapositiva: doble clic (o un toque) en el texto."
      icon={Type}
    >
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-[11px] uppercase tracking-[0.18em] text-white/35">
            Título
          </p>

          <input
            value={slide.titulo}
            onChange={(event) => onTitulo(event.target.value)}
            placeholder={PLANTILLA_BY_KEY.get(slide.plantilla)?.titulo}
            className={campo}
          />
        </div>

        {/*
        | Señal, rutina e intención en casillas fijas: en la sala se leen en ese
        | orden y separan la señal de lo que hay que hacer. Optativas; lo que se
        | escriba sale antes de las consignas libres, cada una con su rótulo.
        */}
        <div>
          <p className="mb-1.5 text-[11px] uppercase tracking-[0.18em] text-white/35">
            Señal, rutina e intención · optativo
          </p>

          {/* Una por fila: en tres columnas la rutina, que es la más larga, se cortaba en el campo. */}
          <div className="grid gap-2">
            {CASILLAS_GUION.map((casilla) => (
              <label key={casilla.key} className="block">
                <span className="mb-1 block text-xs font-semibold text-[#D8B45A]">
                  {casilla.rotulo}
                </span>

                <input
                  value={slide.guion?.[casilla.key] ?? ""}
                  onChange={(event) => onGuion(casilla.key, event.target.value)}
                  placeholder={casilla.ejemplo}
                  maxLength={120}
                  className={campo}
                />
              </label>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[11px] uppercase tracking-[0.18em] text-white/35">
            Consignas · una por línea
          </p>

          <textarea
            value={slide.notas.join("\n")}
            onChange={(event) =>
              onNotas(
                event.target.value.split("\n").map((linea) => linea.trimStart()),
              )
            }
            rows={5}
            placeholder={esPrincipios(slide) ? "Un principio por línea: «Voz de mando: uno ordena la línea»" : "Remate detrás de corta…"}
            className={`${campo} leading-relaxed`}
          />

          {/* En la sala se leen tres consignas cortas, no un párrafo. */}
          {/* Los principios son más y más largos a propósito: sin el aviso de la sala. */}
          {(esPrincipios(slide) ? [] : avisosConsignas(slide.notas)).map((aviso) => (
            <p key={aviso} className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-amber-300/80">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" />
              {aviso}
            </p>
          ))}

          {(() => {
            const sinFicha = consignasSinPuesto(slide, jugadores);

            return sinFicha.length > 0 && slide.fichas.length > 0 ? (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-amber-300/80">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                {sinFicha.join(", ")} {sinFicha.length === 1 ? "sale" : "salen"} en las consignas y no {sinFicha.length === 1 ? "tiene" : "tienen"} puesto en esta diapositiva.
              </p>
            ) : null;
          })()}

          {/*
          | 12/11/2026: los nombres de las consignas que van atados a su
          | ficha. Si se pone a otro jugador en ella, cambian solos (y en lo
          | exportado). En la lámina se ven subrayados en oro.
          */}
          {(() => {
            const presentes = enLaLamina(slide);
            const enlazados = [
              ...new Set(
                [...slide.notas, ...Object.values(slide.guion ?? {}).map(String)]
                  .flatMap((texto) => mencionesDe(texto, presentes, jugadores))
                  .filter((m) => m.estado === "enlazada")
                  .map((m) => {
                    const quien = jugadores.find((j) => j.id === m.playerId);

                    return quien?.apodo || quien?.nombre || m.texto;
                  }),
              ),
            ];

            return enlazados.length > 0 ? (
              <p data-nombres-enlazados className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-[#D8B45A]/85">
                <Link2 size={13} className="mt-0.5 shrink-0" />
                <span>
                  Atados a su ficha: {enlazados.join(", ")}. Si pones a otro jugador en esa ficha, su nombre cambia solo aquí, en la lámina y en lo que se exporta.
                </span>
              </p>
            ) : null;
          })()}

          {juntaConsignas(slide.notas).length !== slide.notas.length && (
            <div className="mt-1.5">
              <Button onClick={() => onNotas(juntaConsignas(slide.notas))}>Juntar en {CONSIGNAS_MAX}</Button>
            </div>
          )}

          <p className="mt-1.5 text-[11px] leading-relaxed text-white/35">
            Una línea que acaba en «:» sale como rótulo de las que van detrás.
          </p>
        </div>

        {grupos.length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] uppercase tracking-[0.18em] text-white/35">
              Cajas del panel
            </p>

            <div className="grid gap-2 sm:grid-cols-2">
              {grupos.map((grupo) => (
                <input
                  key={grupo.key}
                  value={slide.textos?.grupos?.[grupo.key] ?? ""}
                  onChange={(event) =>
                    onTexto((textos) => ({
                      ...textos,
                      grupos: {
                        ...textos.grupos,
                        [grupo.key]: event.target.value,
                      },
                    }))
                  }
                  placeholder={grupo.label}
                  className={campo}
                />
              ))}
            </div>
          </div>
        )}

        {puestos.length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] uppercase tracking-[0.18em] text-white/35">
              Siglas de los puestos · hasta {SIGLA_MAX} letras
            </p>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {puestos.map((puesto) => (
                <label key={puesto.key} className="block min-w-0" title={puesto.label}>
                  <span className="mb-1 block truncate text-[11px] text-white/40">{puesto.label}</span>

                  <input
                    value={slide.textos?.siglas?.[puesto.key] ?? ""}
                    onChange={(event) => {
                      const sigla = limpiaSigla(event.target.value);

                      onTexto((textos) => {
                        const siglas = { ...textos.siglas };

                        if (sigla && sigla !== siglaDe(puesto)) siglas[puesto.key] = sigla;
                        else delete siglas[puesto.key];

                        const { siglas: _antes, ...resto } = textos;

                        return Object.keys(siglas).length ? { ...resto, siglas } : resto;
                      });
                    }}
                    placeholder={siglaDe(puesto)}
                    maxLength={SIGLA_MAX}
                    className={`${campo} uppercase`}
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {adornos.length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] uppercase tracking-[0.18em] text-white/35">
              Rótulos del campo
            </p>

            <div className="space-y-2">
              {adornos.map((adorno, indice) => (
                <div
                  key={`${adorno.tipo}-${indice}`}
                  className={
                    adorno.tipo === "transicion"
                      ? "grid gap-2 sm:grid-cols-2"
                      : ""
                  }
                >
                  <input
                    value={slide.textos?.adornos?.[indice]?.label ?? ""}
                    onChange={(event) =>
                      onTexto((textos) => ({
                        ...textos,
                        adornos: conAdorno(textos.adornos, indice, {
                          label: event.target.value,
                        }),
                      }))
                    }
                    placeholder={adorno.label}
                    className={campo}
                  />

                  {adorno.tipo === "transicion" && (
                    <input
                      value={slide.textos?.adornos?.[indice]?.remate ?? ""}
                      onChange={(event) =>
                        onTexto((textos) => ({
                          ...textos,
                          adornos: conAdorno(textos.adornos, indice, {
                            remate: event.target.value,
                          }),
                        }))
                      }
                      placeholder={adorno.remate}
                      className={campo}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
          <Button
            tone="ghost"
            icon={Save}
            onClick={onDejarParaLasSiguientes}
            title="Las jornadas que montes a partir de ahora nacerán con estos textos"
          >
            Dejarlo para las siguientes
          </Button>

          {(propios || guardadoParaSiguientes) && (
            <Button
              tone="ghost"
              icon={RotateCcw}
              onClick={onVolverALaPlantilla}
              title="Vuelve a los textos de la plantilla, aquí y en las jornadas nuevas"
            >
              Volver a la plantilla
            </Button>
          )}

          <p className="text-[11px] text-white/35">
            {guardadoParaSiguientes
              ? "Estos textos ya son los de siempre para esta diapositiva."
              : propios
                ? "Cambiado sólo en este partido."
                : "Tal y como viene en la plantilla."}
          </p>
        </div>
      </div>
    </Panel>
  );
}

/** Cambia un rótulo del campo sin tocar los demás ni perder los huecos. */
function conAdorno(
  actuales: TextosSlide["adornos"],
  indice: number,
  cambio: { label?: string; remate?: string },
) {
  const lista = [...(actuales ?? [])];

  while (lista.length <= indice) lista.push({});

  lista[indice] = { ...lista[indice], ...cambio };

  return lista;
}

/* ------------------------------------------------------------------ */
/*  CONTROL DE GAZAPOS                                                 */
/* ------------------------------------------------------------------ */

/**
 * Avisa cuando no sale la misma gente en todas las diapositivas del partido.
 *
 * En un partido juegan los mismos once: el que remata el córner es el que
 * marca en el córner de ellos. Si alguien está en cinco diapositivas y falta
 * en dos, o se coló un nombre que hoy no juega, o a dos diapositivas les falta
 * uno. Las dos cosas se descubrían el domingo, con la sala llena.
 *
 * **No corrige nada.** Puede haber una semana en la que de verdad no coincidan
 * —un lesionado que entra en la lista a última hora—, y quien decide es el
 * entrenador; esto sólo lo enseña, con el nombre y en qué diapositivas falta.
 */
/**
 * Los nombres de las consignas de una diapositiva que no tienen puesto en
 * ella: los de la plantilla que no están en el campo y cualquier nombre propio
 * suelto que no es de ninguna ficha («Yáñez», aunque no esté en la plantilla).
 * 29/10/2026: lo usan el editor de textos y «Control de la convocatoria».
 */
function consignasSinPuesto(
  slide: SlidePizarra,
  jugadores: { id: string; nombre?: string; apodo?: string }[],
): string[] {
  const textos = [...slide.notas, ...Object.values(slide.guion ?? {}).map(String)];
  const ids = new Set(slide.fichas.map((ficha) => ficha.playerId));
  const enCampo = jugadores.filter((jugador) => ids.has(jugador.id));
  /* Los que no se ven por la mayúscula (consignas en mayúsculas sostenidas): «Fortu (¿Fortea?)». */
  const dudosos = nombresDudosos(textos, jugadores).map((uno) => (uno.sugerencia ? `${uno.palabra} (¿${uno.sugerencia}?)` : uno.palabra));
  const todos = [...nombresSinFicha(textos, jugadores, ids), ...nombresSueltos(textos, enCampo), ...dudosos];
  const vistos = new Set<string>();

  return todos.filter((nombre) => {
    const clave = nombre.replace(/\s*\(.*$/, "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

    if (!nombre || vistos.has(clave)) return false;
    vistos.add(clave);

    return true;
  });
}

/** Un nombre como patrón que no distingue tildes ni mayúsculas. */
function patronSinTildes(nombre: string) {
  const grupos: Record<string, string> = { a: "[aá]", e: "[eé]", i: "[ií]", o: "[oó]", u: "[uúü]", n: "[nñ]" };

  return nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/[aeioun]/g, (letra) => grupos[letra] ?? letra);
}

/**
 * «USAR EL PANEL» (27/11/2026, jueces ronda 9): saca a un jugador de una
 * consigna («Rematadores: Sergio, Pol y Dani» → «Rematadores: Sergio y Dani»)
 * porque el panel lo tiene en otro grupo. Si la consigna se queda sin nadie,
 * se quita la línea entera (devuelve vacío).
 */
function quitaDeConsigna(nota: string, rotulo: string, nombres: string[]) {
  const partes = /^(\s*([^:]{3,30}):\s*)(.+)$/.exec(nota);

  if (!partes || partes[2].trim() !== rotulo.trim()) return nota;

  let cuerpo = partes[3];

  for (const nombre of nombres) {
    const limpio = nombre.trim();

    if (limpio.length < 3) continue;

    const patron = new RegExp(`(^|[\\s,;/(])${patronSinTildes(limpio)}(?=$|[\\s,;/).])`, "i");

    if (patron.test(cuerpo)) {
      cuerpo = cuerpo.replace(patron, "$1");
      break;
    }
  }

  cuerpo = cuerpo
    .replace(/\s*,\s*(,|\s+y\s)/g, "$1")
    .replace(/,\s*y\s/g, " y ")
    .replace(/\s+y\s*(?=,|$)/g, "")
    .replace(/^\s*(,|y\s)\s*/i, "")
    .replace(/\s*,\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  return cuerpo ? `${partes[1]}${cuerpo}` : "";
}

/** La consigna que da a alguien un papel («Rematadores: … Sergio») distinto del de su ficha (20/11/2026). */
function cruzadosDe(slide: SlidePizarra, jugadores: { id: string; nombre?: string; apodo?: string }[]): PapelCruzado[] {
  if (!slide.fichas.length || !slide.notas.length) return [];

  const grupoDePuesto = new Map(puestosDe(slide).map((puesto) => [puesto.key, puesto.grupo]));
  const grupoDe = new Map<string, string>();

  for (const ficha of slide.fichas) {
    const grupo = ficha.puesto ? grupoDePuesto.get(ficha.puesto) : undefined;

    if (grupo && !grupoDe.has(ficha.playerId)) grupoDe.set(ficha.playerId, grupo);
  }

  return papelesCruzados(slide.notas, gruposDe(slide), grupoDe, jugadores);
}

function ControlDeGazapos({
  tablero,
  players,
  onCambiar,
  onIrA,
  onUsarPanel,
}: {
  tablero: TableroPizarra;
  players: Map<string, Player>;
  /** Abre el cambio de jugador con éste como el que sale. */
  onCambiar: (playerId: string) => void;
  /** Saca al jugador de la consigna que contradice el panel (27/11/2026). */
  onUsarPanel?: (slideId: string, cruce: PapelCruzado) => void;
  /** Lleva a una diapositiva del tablero. */
  onIrA: (slideId: string) => void;
}) {
  const revision = useMemo(() => revisaTablero(tablero), [tablero]);
  /* 29/10/2026: los nombres de las consignas sin puesto también se dicen
     aquí, a la vista en el resumen; antes sólo salían dentro del desplegable
     cerrado de «Textos de la diapositiva». */
  const consignas = useMemo(() => {
    const lista = [...players.entries()].map(([id, player]) => ({ id, nombre: player.nombre, apodo: player.apodo }));

    /* Agrupado por diapositiva con el mismo título y mismos nombres
       (30/10/2026, expertos): tres «CÓRNER OFENSIVO» con el mismo aviso salían
       como tres líneas iguales. Ahora una sola, «×3», con un salto a cada una. */
    const grupos = new Map<string, { titulo: string; nombres: string[]; slides: SlidePizarra[] }>();

    for (const slide of tablero.slides) {
      if (slide.fichas.length === 0) continue;

      const nombres = consignasSinPuesto(slide, lista);

      if (!nombres.length) continue;

      const clave = `${slide.titulo}|${[...nombres].sort().join(",")}`;
      const grupo = grupos.get(clave);

      if (grupo) grupo.slides.push(slide);
      else grupos.set(clave, { titulo: slide.titulo, nombres, slides: [slide] });
    }

    return [...grupos.values()];
  }, [tablero, players]);

  /* 20/11/2026 (jueces, ronda 5): la consigna que da a alguien un papel
     («Rematadores: … Sergio») distinto del que tiene en el panel. */
  const cruzadosPorSlide = useMemo(() => {
    const lista = [...players.entries()].map(([id, player]) => ({ id, nombre: player.nombre, apodo: player.apodo }));
    const salida = new Map<string, PapelCruzado[]>();

    for (const slide of tablero.slides) {
      const cruzados = cruzadosDe(slide, lista);

      if (cruzados.length) salida.set(slide.id, cruzados);
    }

    return salida;
  }, [tablero, players]);

  const limpio = revision.gazapos.length === 0 && revision.slidesConGente > 1 && consignas.length === 0 && cruzadosPorSlide.size === 0;

  /* Sin dos diapositivas con gente no hay nada que cotejar: no se pinta. */
  if (revision.slidesConGente < 2 && consignas.length === 0 && cruzadosPorSlide.size === 0) return null;

  /* Plegado por defecto para acortar la página; si hay avisos, el rótulo los
     dice con el número y los nombres, para que no pasen inadvertidos. */
  const nombres = revision.gazapos
    .map((gazapo) => {
      const player = players.get(gazapo.playerId);

      return player?.apodo || player?.nombre || "";
    })
    .filter(Boolean);

  const avisos = revision.gazapos.length + consignas.length + [...cruzadosPorSlide.values()].reduce((n, uno) => n + uno.length, 0);

  /* Los avisos de cada diapositiva, en el orden del tablero (30/10/2026). */
  const porDiapositiva = tablero.slides
    .map((slide, i) => {
      const faltan = revision.gazapos
        .filter((gazapo) => gazapo.falta.some((una) => una.id === slide.id))
        .map((gazapo) => {
          const player = players.get(gazapo.playerId);

          return { playerId: gazapo.playerId, nombre: player?.apodo || player?.nombre || gazapo.playerId };
        });
      const sinPuesto = consignas.find((grupo) => grupo.slides.some((una) => una.id === slide.id))?.nombres ?? [];
      const cruzados = cruzadosPorSlide.get(slide.id) ?? [];

      return {
        id: slide.id,
        numero: i + 1,
        titulo: tituloVisible(tablero.slides, i),
        faltan,
        sinPuesto,
        cruzados,
        avisos: faltan.length + sinPuesto.length + cruzados.length,
      };
    })
    .filter((uno) => uno.avisos > 0);
  const avisosEnDiapositivas = porDiapositiva.reduce((n, uno) => n + uno.avisos, 0) || avisos;
  const primera = porDiapositiva[0];
  const dondePrimera = primera
    ? `la diapositiva ${primera.numero}${primera.titulo ? ` (${primera.titulo.toLocaleLowerCase("es-ES")})` : ""}${avisosEnDiapositivas > 1 ? "…" : ""}`
    : "";
  const primerAviso = primera
    ? primera.faltan.length
      ? `${primera.faltan[0].nombre} no sale en ${dondePrimera}`
      : primera.sinPuesto.length
        ? `${primera.sinPuesto[0]} sin puesto en ${dondePrimera}`
        : primera.cruzados.length
          ? `${primera.cruzados[0].nombre}: otro papel en las consignas de ${dondePrimera}`
          : ""
    : "";

  return (
    /* 20/11/2026 (jueces, ronda 4): con avisos, abierto: «6 avisos» y sólo se veía uno. */
    /* 05/12/2026 (jueces): cerrado por defecto, que empujaba la pizarra; el chip de arriba lo abre. */
    <details id="control-convocatoria" className="group scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3">
      {/* Un chip con el número de avisos, no un párrafo naranja de cuatro
          líneas (30/10/2026, expertos): la lista sale al desplegar. */}
      <summary className="flex min-h-[32px] cursor-pointer select-none flex-wrap items-center gap-2 text-xs font-medium text-white/70">
        {/* 05/12/2026 (jueces): avisa de quién falta y de consignas que no cuadran con el panel, no sólo de la convocatoria. */}
        Revisión: convocatoria y consignas
        {limpio ? (
          <span className="rounded-full border border-emerald-300/30 bg-emerald-300/10 px-2 py-0.5 text-[11px] text-emerald-300">cuadra</span>
        ) : avisos > 0 ? (
          <span className="rounded-full border border-amber-300/40 bg-amber-300/10 px-2 py-0.5 text-[11px] font-semibold text-amber-300" title={nombres.join(", ")}>
            {avisosEnDiapositivas === 1 ? "1 aviso" : `${avisosEnDiapositivas} avisos`}
            {porDiapositiva.length > 1 ? ` en ${porDiapositiva.length} diapositivas` : ""}
          </span>
        ) : null}
        {/* El primero, a la vista en la misma línea (07/11/2026, jueces): «7 avisos» sin decir cuáles no servía. */}
        {!limpio && primerAviso ? <span className="min-w-0 font-normal text-white/55">{primerAviso}</span> : null}
      </summary>
    <Panel
      className="mt-3"
      /* 27/11/2026 (jueces): el mismo título salía dos veces (rótulo y panel). */
      title="Desglose por diapositiva"
      subtitle={
        revision.slidesConGente < 2
          ? "Hace falta gente en al menos dos diapositivas para poder cotejarlas"
          : `${revision.total} jugadores repartidos por ${revision.slidesConGente} diapositivas`
      }
      icon={limpio ? CheckCircle2 : AlertTriangle}
    >
      {revision.slidesConGente < 2 ? (
        <p className="text-xs leading-relaxed text-white/40">
          Cuando haya al menos dos diapositivas montadas se comprueba aquí que
          en todas salga la misma gente.
        </p>
      ) : revision.gazapos.length === 0 ? (
        <p className="text-xs leading-relaxed text-emerald-300/80">
          Cuadra: nadie falta donde cabe, con {revision.total} jugadores repartidos por las{" "}
          {revision.slidesConGente} diapositivas montadas.
        </p>
      ) : (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-amber-300/80">
            {revision.gazapos.length === 1
              ? "Hay un jugador que no está en todas las diapositivas."
              : `Hay ${revision.gazapos.length} jugadores que no están en todas las diapositivas.`}{" "}
            Revísalo antes de exportar.
          </p>

        </div>
      )}

      {/* 30/10/2026: los avisos, agrupados por diapositiva, cada una con su
          salto para arreglarla: quién falta (con «Cambiar») y qué nombres de
          las consignas no tienen puesto en el campo. */}
      {porDiapositiva.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {porDiapositiva.map((uno) => (
            <li key={uno.id} className="rounded-xl border border-amber-300/20 bg-amber-300/[0.05] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <AlertTriangle size={13} className="shrink-0 text-amber-300/80" />
                <span className="font-semibold text-amber-200/90">
                  {uno.numero}. {uno.titulo}
                </span>
                <span className="text-white/50">
                  {uno.avisos === 1 ? "1 aviso" : `${uno.avisos} avisos`}
                </span>
                <button
                  type="button"
                  onClick={() => onIrA(uno.id)}
                  title="Ir a esta diapositiva para arreglarla"
                  className="ml-auto min-h-[32px] rounded-lg border border-white/12 px-2.5 text-[11px] text-white/75 transition hover:border-[#C8A96B]/50 hover:text-white"
                >
                  Ir a arreglarla
                </button>
              </div>

              {uno.faltan.length > 0 && (
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-white/70">
                  <span className="text-white/50">Falta:</span>
                  {uno.faltan.map((falta) => (
                    <span key={falta.playerId} className="inline-flex items-center gap-1">
                      <span className="font-semibold text-white/85">{falta.nombre}</span>
                      <button
                        type="button"
                        onClick={() => onCambiar(falta.playerId)}
                        title="Poner a otro en su sitio en todas las diapositivas"
                        className="inline-flex items-center gap-0.5 rounded border border-white/12 px-1.5 text-[10px] text-white/60 transition hover:border-[#C8A96B]/50 hover:text-white"
                      >
                        <Repeat size={10} /> Cambiar
                      </button>
                    </span>
                  ))}
                </p>
              )}

              {uno.sinPuesto.length > 0 && (
                <p className="mt-1 text-white/70">
                  <span className="text-white/50">En las consignas sin puesto en el campo: </span>
                  <span className="font-semibold text-white/85">{uno.sinPuesto.join(", ")}</span>
                </p>
              )}

              {uno.cruzados.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-white/70">
                  {uno.cruzados.map((cruce) => (
                    <li key={cruce.playerId} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0">
                        <span className="font-semibold text-white/85">{cruce.nombre}</span>
                        <span className="text-white/55">
                          : las consignas lo ponen en «{cruce.consigna}» y el panel, en «{cruce.panel.toLocaleLowerCase("es-ES")}»
                        </span>
                      </span>
                      {/* 27/11/2026 (jueces): el arreglo en un toque; manda el panel (Ctrl+Z lo deshace). */}
                      {onUsarPanel ? (
                        <button
                          type="button"
                          onClick={() => onUsarPanel(uno.id, cruce)}
                          title={`Quitar a ${cruce.nombre} de «${cruce.consigna}» y dejarlo donde dice el panel`}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-2 text-[11px] font-semibold text-white/85 transition hover:bg-[#C8A96B]/20"
                        >
                          <CheckCircle2 size={11} aria-hidden /> Usar el panel
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* 05/12/2026 (jueces): «10 jugadores» repetido nueve veces. Si todas
          llevan los mismos, se dice una vez. */}
      {revision.porSlide.length > 1 && revision.porSlide.every((slide) => slide.cuantos === revision.porSlide[0].cuantos) ? (
        <p className="mt-3 border-t border-white/10 pt-3 text-[11px] leading-snug text-white/45 [overflow-wrap:anywhere]">
          <span className="tabular-nums text-white/60">
            {revision.porSlide[0].cuantos} {revision.porSlide[0].cuantos === 1 ? "jugador" : "jugadores"} en cada una
          </span>
          : {revision.porSlide.map((slide) => slide.titulo).join(" · ")}
        </p>
      ) : (
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-white/10 pt-3">
        {revision.porSlide.map((slide) => (
          <span key={slide.id} className="text-[11px] text-white/35">
            {slide.titulo}{" "}
            {/* 27/11/2026 (jueces): «CÓRNER OFENSIVO 10» no decía qué era el 10. */}
            <span className="tabular-nums text-white/55">· {slide.cuantos} {slide.cuantos === 1 ? "jugador" : "jugadores"}</span>
          </span>
        ))}
      </div>
      )}
    </Panel>
    </details>
  );
}

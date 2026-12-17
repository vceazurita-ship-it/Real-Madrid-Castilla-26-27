"use client";
import { traeJson } from "@/lib/hojaCsv";
import { EsqueletoPantalla } from "@/components/ui/estados";

/**
 * ABP del rival: qué hace y qué concede a balón parado.
 *
 * La página trabaja con dos orígenes y siempre dice cuál está enseñando:
 *
 * - El **scouting propio**, que se registra aquí mismo y se guarda en
 *   `app_documents`. Es la única vía para un rival de liga al que todavía no
 *   hemos jugado, y la única que trae sacador y rematador.
 * - Lo **deducido** de nuestras cuatro hojas de ABP, que sólo cubre los
 *   partidos contra el Castilla —hoy, únicamente la pretemporada—.
 *
 * Ver `lib/abp/rival.ts` y `lib/abp/rivalScout.ts`.
 */

import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import {
  ChevronDown,
  Clapperboard,
  CornerDownRight,
  Flag,
  FolderInput,
  Images,
  NotebookPen,
  LayoutDashboard,
  MoreHorizontal,
  PenLine,
  Ruler,
  Shapes,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { PanelProyeccion } from "@/components/proyeccion/PanelProyeccion";
import { Topbar } from "@/components/ui/topbar";
import {
  AbpHeader,
  EmptyState,
  FilterDrawer,
  Meter,
  Notice,
  Panel,
  Select,
  SourceBadge,
  StatCard,
  StatRow,
  TeamPicker,
} from "@/components/abp/ui";
import {
  AnalisisSeccion,
  type LectorAnalisis,
} from "@/components/abp/AnalisisSeccion";
import { RivalPatterns } from "@/components/abp/RivalPatterns";
import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { ConmutadorVista, useVistaAnalisis } from "@/components/ui/VistaVisual";
import { COLOR_DESENLACE, VisualAbp } from "@/components/abp/VisualAbp";
import { Explicativo } from "@/components/ui/textos-analisis";
import { InfoTip, Segmentos } from "@/components/ui/kit";
import type { PatternCatalog } from "@/components/abp/PatternCombo";
import { AbpWyscoutRival } from "@/components/abp/AbpWyscoutRival";
import { ComoMarcaCorner } from "@/components/abp/ComoMarcaCorner";
import { PenaltisLanzadores } from "@/components/abp/PenaltisLanzadores";
import { VolumenAciertoCorner } from "@/components/abp/VolumenAciertoCorner";
import { useAlturasBesoccer } from "@/hooks/useAlturasBesoccer";
import { RivalScoutEditor } from "@/components/abp/RivalScoutEditor";
import { AnalisisRival } from "@/components/rivals/analisis/AnalisisRival";
import { ApuntesAbp } from "@/components/abp/apuntes/ApuntesAbp";
import { CodingAbpRival } from "@/components/abp/coding/CodingAbpRival";
import { EscudoEquipo } from "@/components/rivals/EscudoEquipo";
import { AccesosDelRival } from "@/components/rivals/AccesosDelRival";
import { useEscudos } from "@/hooks/useEscudos";
import { useOrdenRivales } from "@/hooks/useOrdenRivales";
import { useLento } from "@/hooks/useLento";
import { AvisoLento } from "@/components/rivals/AvisoLento";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { useAdmin } from "@/hooks/useAdmin";
import { AbpFamily, FAMILY_LABEL, teamKey } from "@/lib/abp/model";
import {
  COMPETICION_LABEL,
  competicionesPresentes,
  parseJornada,
} from "@/lib/abp/partido";
import type { ClaveMetrica } from "@/lib/abp/analisis";
import { RIVAL_SCOUT_COLUMNS } from "@/lib/abp/sheets";
import {
  AbpEvent,
  AbpSide,
  RivalPlayerAerial,
  bandaByZone,
  buildAerialThreats,
  loadRivalAbp,
  rankPeople,
  statsByFamily,
} from "@/lib/abp/rival";
import {
  EMPTY_SCOUT_STORE,
  RivalScoutAction,
  RivalScoutStore,
  SCOUT_DOC_KEY,
  SCOUT_DOC_KIND,
  actionsOf,
  actionsToEvents,
  addPattern,
  groupPatterns,
  patternCatalog,
  patternUsage,
  removePattern,
  renamePattern,
  scoutKey,
} from "@/lib/abp/rivalScout";

const SIDES: { key: AbpSide; label: string }[] = [
  { key: "ofensivo", label: "Su ataque" },
  { key: "defensivo", label: "Su defensa" },
];

/* El orden en que el cuerpo técnico repasa el balón parado. */
const FAMILY_ORDER: AbpFamily[] = [
  "corner",
  "falta-lateral",
  "falta-directa",
  "penalti",
  "banda",
  "saque-medio",
  "saque-meta",
];

type Grupo = "liga" | "pretemporada";

/*
| Las vistas (14/10/2026): antes era un scroll de once paneles y el registro
| editable quedaba al fondo. Ahora cada pregunta en su pestaña (?vista=).
*/
/* 12/11/2026: «proyeccion», la proyección de la jornada con Opta (components/proyeccion). */
const VISTAS = ["resumen", "proyeccion", "coding", "apuntes", "laminas", "patrones", "banda", "quien", "registrar"] as const;
type Vista = (typeof VISTAS)[number];

const GRUPOS: { key: Grupo; label: string }[] = [
  { key: "liga", label: "Liga" },
  { key: "pretemporada", label: "Pretemporada" },
];

type Origen = "todo" | "scout" | "derivado";

const ORIGENES: { key: Origen; label: string }[] = [
  { key: "todo", label: "Todo" },
  { key: "scout", label: "Scouting propio" },
  { key: "derivado", label: "Deducido" },
];

const TODOS = "Todas";

/** Última selección, para volver al rival de la semana sin buscarlo. */
const LAST_TEAM_KEY = "rmcf-abp-rival:equipo";

const pct = (value: number) => `${value.toFixed(0)}%`;

/*
| TENDENCIA CON MENOS DE 15 ACCIONES (16/11/2026, análisis): un porcentaje de
| peligro sobre 6 córners no es una fortaleza ni una carencia. Se pinta sin el
| color de alarma y con «tendencia» al lado.
*/
const POCAS_ACCIONES = 15;

/*
| CUATRO PESTAÑAS DE LECTURA Y UN «MÁS» (16/11/2026, marketing): la tira
| mezclaba lo que lee el cuerpo técnico con el trabajo del analista (apuntes,
| coding, recoger, registrar). Lo segundo va a un menú; no se quita nada.
*/
function MenuMas<K extends string>({
  opciones,
  valor,
  onCambia,
}: {
  opciones: { clave: K; label: string; icono: ComponentType<{ size?: number; className?: string }> }[];
  valor: K;
  onCambia: (k: K) => void;
}) {
  const activa = opciones.find((o) => o.clave === valor);

  if (opciones.length === 0) return null;

  return (
    <details className="relative shrink-0 self-center [&_summary::-webkit-details-marker]:hidden">
      <summary
        className={`flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-semibold ${
          activa ? "bg-[#C8A96B]/15 text-white" : "text-white/55 hover:text-white/80"
        }`}
      >
        <MoreHorizontal size={15} className={activa ? "text-[#C8A96B]" : ""} />
        {/* Dice qué contiene (16/11/2026, segunda vuelta): «Más» a secas no lo decía. */}
        {activa ? (
          <span>{activa.label}</span>
        ) : (
          <>
            <span className="sm:hidden">Trabajo</span>
            <span className="hidden sm:inline">Trabajo del analista</span>
          </>
        )}
        <ChevronDown size={13} />
      </summary>
      <div className="absolute right-0 z-30 mt-1 w-60 rounded-xl border border-white/10 bg-[#11161C] p-1 shadow-xl">
        <p className="px-2.5 pb-1 pt-1.5 text-[11px] uppercase tracking-[0.16em] text-white/45">Trabajo del analista</p>
        {opciones.map(({ clave, label, icono: Icono }) => (
          <button
            key={clave}
            type="button"
            onClick={(e) => {
              (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open");
              onCambia(clave);
            }}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm ${
              clave === valor ? "bg-white/[0.06] font-semibold text-white" : "text-white/70 hover:bg-white/[0.04] hover:text-white"
            }`}
          >
            <Icono size={14} className="text-[#C8A96B]" /> {label}
          </button>
        ))}
      </div>
    </details>
  );
}

export default function ScoutRivalAbpPage() {
  const [derived, setDerived] = useState<AbpEvent[]>([]);
  const [equiposHoja, setEquiposHoja] = useState<string[]>([]);
  /* Móvil (29/10/2026): con un equipo elegido la lista de 19 se pliega y deja
     el elegido con «Cambiar equipo»; en escritorio no cambia nada. */
  const [cambiandoEquipo, setCambiandoEquipo] = useState(false);
  const [squad, setSquad] = useState<unknown>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /* «Reintentar»: vuelve a pedir las plantillas saltándose la copia del aparato. */
  const [intento, setIntento] = useState(0);

  const reintenta = useCallback(() => {
    setLoading(true);
    setError(null);
    setIntento((n) => n + 1);
  }, []);

  const lento = useLento(loading);
  /* «Recoger la carpeta» es tarea del analista: el atajo, sólo con su sesión (16/11/2026, fútbol). */
  const { admin } = useAdmin();

  const [grupo, setGrupo] = useState<Grupo>("liga");
  const [vistaElegida, setVista] = usePestanaUrl<Vista>("vista", VISTAS, "resumen");
  /* VISUAL / DETALLE en «¿Cuánto peligro tiene?» (16/11/2026, petición del analista): «Visual» abre con las láminas de components/abp/VisualAbp.tsx; «Detalle» es el resumen de siempre. */
  const [vistaResumen, setVistaResumen] = useVistaAnalisis("scout-rival-abp");
  /* La sesión ya no esconde pestañas aquí (12/11/2026). */

  /* Las láminas sólo existen en Liga: en Pretemporada se vuelve al resumen en vez de enseñar una pestaña vacía. */
  /* 12/11/2026 (el analista): coding, láminas y registrar, a la vista de todos (antes sólo con sesión de administrador). */
  const vistaPrevia: Vista =
    (vistaElegida === "laminas" || vistaElegida === "proyeccion") && grupo !== "liga"
      ? "resumen"
      : vistaElegida;
  const [side, setSide] = useState<AbpSide>("ofensivo");
  const [origen, setOrigen] = useState<Origen>("todo");
  const [jornada, setJornada] = useState(TODOS);

  /*
   * Liga o pretemporada, leído de la propia celda JORNADA.
   *
   * El conmutador de arriba decide **qué equipos se ofrecen** —y para eso mira
   * la plantilla de la liga, porque hace falta poder elegir a un rival al que
   * todavía no hemos jugado—. Éste decide **qué acciones se cuentan**, que es
   * otra cosa: contra el Ferrol se puede haber jugado un amistoso en julio y
   * la vuelta en abril, y sumarlas no dice nada de cómo saca ahora.
   */
  const [competicion, setCompeticion] = useState<string>(TODOS);
  const [familia, setFamilia] = useState(TODOS);

  /*
   * El rival elegido a mano, sólo para esta visita.
   *
   * Antes se recordaba en `localStorage` y la pantalla abría con el último
   * que se miró: el lunes, eso es el rival del partido ya jugado. Ahora abre
   * con el del próximo partido (10/10/2026), que es lo que se viene a ver.
   */
  const [equipoElegido, setEquipoElegido] = useState<string | null>(null);

  /* Los escudos de los clubes, para el selector y para la cabecera. */
  const escudoDe = useEscudos();

  /* El orden del calendario y el rival de la semana: la regla de `/rivals`. */
  const { ordena, proximoDe, jornadaDe, listo } = useOrdenRivales();

  /* --------------------------- scouting ---------------------------- */

  const scout = useRemoteDoc<RivalScoutStore>({
    key: SCOUT_DOC_KEY,
    kind: SCOUT_DOC_KIND,
    fallback: EMPTY_SCOUT_STORE,
  });

  const { setValue: setScout } = scout;

  /** Elegir rival a mano; se recuerda para volver al de la semana. */
  const pickTeam = useCallback((nombre: string) => {
    setEquipoElegido(nombre);
    setCambiandoEquipo(false);

    try {
      window.localStorage.setItem(LAST_TEAM_KEY, nombre);
    } catch {
      /* modo privado o cuota llena: la selección sólo dura la sesión */
    }

    /* La barra dice qué rival se mira (26/10/2026): recargar o copiar el
       enlace abre el mismo, como en el plan de partido. */
    const url = new URL(window.location.href);

    if (url.searchParams.get("equipo") !== nombre) {
      url.searchParams.set("equipo", nombre);
      window.history.replaceState(window.history.state, "", url);
    }
  }, []);

  /* ----------------------------- carga ----------------------------- */

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        /*
        | 19/11/2026: el ABP se pinta en cuanto llega. Las plantillas (Apps
        | Script, 30-70 s en frío) ya no dejan la pantalla entera en
        | «Cargando»: mientras no llegan, los equipos salen de las hojas de ABP.
        */
        const plantillas = traeJson("/api/rivals?action=rivalesPlantillas", { forzar: intento > 0 });
        const dataset = await loadRivalAbp();

        if (cancelled) return;

        setDerived(dataset.events);
        setEquiposHoja(dataset.equipos);
        setLoading(false);

        const squadResponse = await plantillas.catch(() => null);

        if (cancelled) return;

        if (squadResponse) setSquad(squadResponse);

        /*
        | Enlace directo desde otra página:
        | /scout-rival-abp?equipo=<NOMBRE>.
        |
        | Lo usa la pizarra de balón parado para abrir el ABP del rival de la
        | semana sin obligar a buscarlo. Se resuelve aquí, con las dos listas
        | recién llegadas, porque el nombre puede venir escrito como lo escribe
        | la hoja de rivales o como lo escribe la de plantillas. Si el equipo es
        | de pretemporada hay que cambiar de grupo: si no, la selección
        | derivada lo descarta y se queda en el primero de liga.
        */
        const pedido = new URLSearchParams(window.location.search).get(
          "equipo",
        );

        if (!pedido) return;

        const deLiga = Array.isArray(squadResponse)
          ? squadResponse
              .map((row) =>
                row && typeof row === "object"
                  ? String(
                      (row as Record<string, unknown>).NOMBRE_EQUIPO ?? "",
                    ).trim()
                  : "",
              )
              .filter(Boolean)
          : [];

        const encontrado =
          deLiga.find((nombre) => teamKey(nombre) === teamKey(pedido)) ??
          dataset.equipos.find((nombre) => teamKey(nombre) === teamKey(pedido));

        if (encontrado) {
          if (!deLiga.some((nombre) => teamKey(nombre) === teamKey(encontrado))) {
            setGrupo("pretemporada");
          }

          /* `pickTeam` deja `?equipo=` en la barra con el nombre de la hoja. */
          pickTeam(encontrado);
        }
      } catch (caught) {
        if (cancelled) return;

        console.error("[scout-rival-abp]", caught);
        setError("No se pudieron cargar las hojas de ABP.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [pickTeam, intento]);

  /* ---------------------------- equipos ---------------------------- */

  /* Los rivales de liga salen de la hoja de plantillas, no de las hojas de
     ABP: si dependiera de ellas, un rival al que aún no hemos jugado no se
     podría ni seleccionar, que es justo lo que hay que poder hacer. */
  const equiposLiga = useMemo(() => {
    /* Sin plantillas todavía: los equipos de las hojas de ABP, para no enseñar la pantalla vacía. */
    if (!Array.isArray(squad)) return ordena([...new Set(equiposHoja)], (nombre) => nombre);

    const nombres = new Set<string>();

    squad.forEach((row) => {
      if (!row || typeof row !== "object") return;

      const nombre = String(
        (row as Record<string, unknown>).NOMBRE_EQUIPO ?? "",
      ).trim();

      if (nombre) nombres.add(nombre);
    });

    /* Por calendario: el rival de la semana el primero. */
    return ordena([...nombres], (nombre) => nombre);
  }, [squad, ordena, equiposHoja]);

  const clavesLiga = useMemo(
    () => new Set(equiposLiga.map(teamKey)),
    [equiposLiga],
  );

  /* Lo que aparece en las hojas de ABP y no es rival de liga es pretemporada:
     Albacete, Ferrol, Ponferradina… No son de la competición y no deben
     mezclarse con el análisis de la jornada. */
  const equiposPretemporada = useMemo(
    () =>
      equiposHoja
        .filter((nombre) => !clavesLiga.has(teamKey(nombre)))
        .sort((a, b) => a.localeCompare(b, "es")),
    [equiposHoja, clavesLiga],
  );

  const equiposVisibles = grupo === "liga" ? equiposLiga : equiposPretemporada;

  /* Cuántas acciones propias tiene cada equipo, para marcarlo en el selector. */
  const registradas = useMemo(() => {
    const counts = new Map<string, number>();

    Object.entries(scout.value?.teams ?? {}).forEach(([key, actions]) => {
      if (actions?.length) counts.set(key, actions.length);
    });

    return counts;
  }, [scout.value]);

  /* Rival efectivo: el elegido si sigue en la lista visible; si no, el del
     próximo partido; y si el calendario no lo dice, el primero. Derivarlo
     evita tener que reajustarlo cada vez que cambia la lista. */
  const equipo = useMemo(() => {
    if (equipoElegido && equiposVisibles.includes(equipoElegido)) {
      return equipoElegido;
    }

    /* Hasta saber el calendario no se elige ninguno: abría con el primero por alfabeto y luego saltaba. */
    if (!listo) return "";

    return proximoDe(equiposVisibles) || (equiposVisibles[0] ?? "");
  }, [equipoElegido, equiposVisibles, proximoDe, listo]);

  /* Al cambiar de grupo no hace falta reelegir equipo: como `equipo` es
     derivado, cae solo en el primero del grupo nuevo y recupera el anterior
     al volver. */

  /** Sustituye las acciones del rival seleccionado dentro del almacén. */
  const updateActions = useCallback(
    (next: RivalScoutAction[]) => {
      if (!equipo) return;

      setScout((current) => ({
        ...current,
        teams: { ...(current?.teams ?? {}), [scoutKey(equipo)]: next },
      }));
    },
    [equipo, setScout],
  );

  /* --------------------------- selección --------------------------- */

  const acciones = useMemo(
    () => actionsOf(scout.value, equipo),
    [scout.value, equipo],
  );

  const eventosScout = useMemo(
    () => actionsToEvents(equipo, acciones),
    [equipo, acciones],
  );

  const eventosDerivados = useMemo(
    () =>
      equipo
        ? derived.filter((event) => teamKey(event.equipo) === teamKey(equipo))
        : [],
    [derived, equipo],
  );

  const hayScout = eventosScout.length > 0;
  const hayDerivado = eventosDerivados.length > 0;
  const dobleOrigen = hayScout && hayDerivado;

  /* Con un solo origen no hay nada que elegir: el conmutador sólo aparece
     cuando de verdad conviven las dos fuentes. */
  const origenActivo: Origen = dobleOrigen ? origen : "todo";

  const delEquipo = useMemo(() => {
    if (origenActivo === "scout") return eventosScout;
    if (origenActivo === "derivado") return eventosDerivados;

    return [...eventosScout, ...eventosDerivados];
  }, [origenActivo, eventosScout, eventosDerivados]);

  /* Sin acciones no hay patrones, banda ni lanzadores que mirar: se vuelve al resumen. */
  const vista: Vista =
    delEquipo.length === 0 &&
    (vistaPrevia === "patrones" || vistaPrevia === "banda" || vistaPrevia === "quien")
      ? "resumen"
      : vistaPrevia;

  const jornadas = useMemo(
    () => [
      TODOS,
      ...[...new Set(delEquipo.map((event) => event.jornada).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, "es", { numeric: true }),
      ),
    ],
    [delEquipo],
  );

  /* Sólo se ofrece lo que hay: un filtro que deja la pantalla vacía sobra. */
  const competiciones = useMemo(
    () => [
      TODOS,
      ...competicionesPresentes(
        delEquipo.map((event) => event.contexto.jornada),
      ).map((key) => COMPETICION_LABEL[key]),
    ],
    [delEquipo],
  );

  const competicionActiva = competiciones.includes(competicion)
    ? competicion
    : TODOS;

  const familiasPresentes = useMemo(
    () => [
      TODOS,
      ...FAMILY_ORDER.filter((family) =>
        delEquipo.some((event) => event.family === family),
      ).map((family) => FAMILY_LABEL[family]),
    ],
    [delEquipo],
  );

  /* Un filtro que no existe en el rival recién elegido dejaría la página en
     blanco sin explicar por qué. En vez de reajustar el estado, se ignora:
     vale «Todas» hasta que se vuelva a elegir algo que sí está. */
  const jornadaActiva = jornadas.includes(jornada) ? jornada : TODOS;

  const familiaActiva = familiasPresentes.includes(familia) ? familia : TODOS;

  const filtered = useMemo(
    () =>
      delEquipo.filter((event) => {
        if (event.side !== side) return false;
        if (
          competicionActiva !== TODOS &&
          COMPETICION_LABEL[event.contexto.jornada.competicion] !==
            competicionActiva
        ) {
          return false;
        }
        if (jornadaActiva !== TODOS && event.jornada !== jornadaActiva) {
          return false;
        }
        if (
          familiaActiva !== TODOS &&
          FAMILY_LABEL[event.family] !== familiaActiva
        ) {
          return false;
        }
        return true;
      }),
    [delEquipo, side, competicionActiva, jornadaActiva, familiaActiva],
  );

  const activeFilters =
    (competicionActiva !== TODOS ? 1 : 0) +
    (jornadaActiva !== TODOS ? 1 : 0) +
    (familiaActiva !== TODOS ? 1 : 0);

  /* --------------------------- agregados --------------------------- */

  /* Los patrones se sacan de las acciones y no de los eventos: el patrón es
     un campo del registro propio, y lo deducido de nuestras hojas no lo tiene.
     Se filtran igual que los eventos para que el panel hable siempre de lo
     mismo que las tablas de al lado. */
  const accionesFiltradas = useMemo(
    () =>
      acciones.filter((action) => {
        if (action.condicion !== side) return false;
        if (
          competicionActiva !== TODOS &&
          COMPETICION_LABEL[parseJornada(action.jornada).competicion] !==
            competicionActiva
        ) {
          return false;
        }
        if (jornadaActiva !== TODOS && action.jornada !== jornadaActiva) {
          return false;
        }
        if (
          familiaActiva !== TODOS &&
          FAMILY_LABEL[action.family] !== familiaActiva
        ) {
          return false;
        }
        return true;
      }),
    [acciones, side, competicionActiva, jornadaActiva, familiaActiva],
  );

  const patrones = useMemo(
    () => groupPatterns(accionesFiltradas),
    [accionesFiltradas],
  );

  /*
   * El vocabulario de patrones se comparte entre todos los rivales y lo
   * mantiene el cuerpo técnico: se añade, se renombra y se quita desde el
   * propio combo del registro. Vive en el mismo documento que las acciones,
   * así que renombrar puede arrastrar el texto de las ya registradas y el
   * panel de patrones no parte el grupo en dos.
   */
  const catalogoPatrones = useMemo(
    () => patternCatalog(scout.value),
    [scout.value],
  );

  const usosPatrones = useMemo(
    () => patternUsage(scout.value, catalogoPatrones),
    [scout.value, catalogoPatrones],
  );

  const catalogo = useMemo<PatternCatalog>(
    () => ({
      lista: catalogoPatrones,
      usos: usosPatrones,
      onAdd: (patron) =>
        setScout((current) => addPattern(current ?? EMPTY_SCOUT_STORE, patron)),
      onRename: (from, to) =>
        setScout((current) =>
          renamePattern(current ?? EMPTY_SCOUT_STORE, from, to),
        ),
      onRemove: (patron) =>
        setScout((current) =>
          removePattern(current ?? EMPTY_SCOUT_STORE, patron),
        ),
    }),
    [catalogoPatrones, usosPatrones, setScout],
  );

  const familyStats = useMemo(() => statsByFamily(filtered), [filtered]);

  const statsPorFamilia = useMemo(
    () => new Map(familyStats.map((stat) => [stat.family, stat])),
    [familyStats],
  );

  const zonas = useMemo(() => bandaByZone(filtered), [filtered]);

  const sacadores = useMemo(() => rankPeople(filtered, "sacador"), [filtered]);
  const rematadores = useMemo(
    () => rankPeople(filtered, "rematador"),
    [filtered],
  );

  /* Las estaturas de BeSoccer mandan sobre la hoja; si difieren se ven las dos (11/11/2026). */
  const alturasListas = useAlturasBesoccer();

  const aereos: RivalPlayerAerial[] = useMemo(
    () => buildAerialThreats(squad, delEquipo, equipo),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- alturasListas: recalcular cuando llegan las de BeSoccer
    [squad, delEquipo, equipo, alturasListas],
  );

  const nombresPlantilla = useMemo(
    () => aereos.map((player) => player.nombre),
    [aereos],
  );

  const alturaMedia = useMemo(() => {
    const valores = aereos
      .map((player) => player.altura)
      .filter((value): value is number => value != null);

    if (!valores.length) return null;

    return Math.round(
      valores.reduce((total, value) => total + value, 0) / valores.length,
    );
  }, [aereos]);

  const totales = useMemo(() => {
    const remates = filtered.filter((event) => event.remate).length;
    const peligro = filtered.filter((event) => event.peligro).length;

    return {
      acciones: filtered.length,
      remates,
      goles: filtered.filter(
        (event) => event.peligro && event.result.rank === 5,
      ).length,
      xg: filtered.reduce((total, event) => total + event.xg, 0),
      peligroPct: filtered.length ? (peligro / filtered.length) * 100 : 0,
    };
  }, [filtered]);

  const etiquetados = useMemo(
    () => ({
      rematan: aereos.filter((player) => player.remataAbp),
      sacan: aereos.filter((player) => player.sacaAbp),
    }),
    [aereos],
  );

  /* Hay algo que enseñar en cada lista (las etiquetas de plantilla sólo valen en su ataque). */
  const hayLanzadores = sacadores.length > 0 || (side === "ofensivo" && etiquetados.sacan.length > 0);
  const hayRematadores = rematadores.length > 0 || (side === "ofensivo" && etiquetados.rematan.length > 0);

  /* --------------------------- lectura ----------------------------- */

  /*
  | El global contra el que se compara cada sección.
  |
  | Es todo lo del equipo **de este mismo lado**, no todo lo del equipo: cruzar
  | lo que ataca con lo que defiende daría una diferencia que no significa
  | nada. Lo que sí queda dentro son las jornadas y los tipos de acción que el
  | filtro deja fuera, que es justo lo que se quiere comparar.
  */
  const delLado = useMemo(
    () => delEquipo.filter((event) => event.side === side),
    [delEquipo, side],
  );

  const lector = useMemo<LectorAnalisis<AbpEvent>>(
    () => ({
      jornada: (event) => event.contexto.jornada,
      peligro: (event) => event.peligro,
      /* El mismo gol que cuentan los totales de arriba: suyo y de rango 5. */
      gol: (event) => event.peligro && event.result.rank === 5,
      remate: (event) => event.remate,
      xg: (event) => event.xg,
    }),
    [],
  );

  /*
  | Desde dónde se juzga lo que sale.
  |
  | Cuando se mira su ataque, más peligro es peor noticia —para nosotros— y por
  | eso va en rojo; cuando se mira su defensa, el peligro es el que se les
  | genera y sube en verde. El sujeto de la página es el rival, pero quien lee
  | es el Castilla.
  */
  const sentidoAnalisis = side === "ofensivo" ? "defensivo" : "ofensivo";

  const pie = (
    opciones: {
      metrica?: ClaveMetrica;
      dimension?: string;
      categoria?: (fila: AbpEvent) => string;
      destacado?: boolean;
    } = {},
  ) => (
    <AnalisisSeccion
      filas={filtered}
      todas={delLado}
      lector={lector}
      sentido={sentidoAnalisis}
      unidad="acciones"
      {...opciones}
    />
  );

  /* ----------------------------- render ---------------------------- */

  const sinEquipos =
    !loading &&
    !error &&
    equiposLiga.length === 0 &&
    equiposPretemporada.length === 0;

  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />

      <main className="min-w-0 flex-1">
        <Topbar />

        <div className="mx-auto min-w-0 max-w-[1500px] px-4 py-6 sm:px-6 md:py-8 lg:px-10">
          <AbpHeader
            area="RMCF Castilla · Rival"
            title={vista === "coding" ? (equipo ? `Coding del ABP · ${equipo}` : "Coding del ABP") : equipo ? `ABP · ${equipo}` : "Su balón parado"}
            crest={
              equipo ? (
                <EscudoEquipo
                  nombre={equipo}
                  escudo={escudoDe(equipo)}
                  lado={40}
                  segunModo
                />
              ) : undefined
            }
            /* 27/11/2026 (ronda 9): los saques de banda sólo se prometen si hay filas de banda suyas. */
            lead={vista === "coding" ? "Criba los clips de la jornada, etiquétalos y pásalos a apuntes." : delEquipo.some((e) => e.family === "banda") ? "Córners, faltas, penaltis y saques de banda del rival: lanzadores, rematadores y amenaza aérea." : "Córners, faltas y penaltis del rival: lanzadores, rematadores y amenaza aérea."}
            aside={
              equipo && (hayScout || hayDerivado) ? (
                <SourceBadge tone={hayScout ? "scout" : "derivado"}>
                  {hayScout ? "Scouting propio" : "Deducido"}
                </SourceBadge>
              ) : undefined
            }
          />

          {/* El resto del rival a un toque, con él puesto; los goles en vídeo, a balón parado (16/11/2026, ronda 18, área rival). */}
          {equipo && <AccesosDelRival equipo={equipo} aqui="/scout-rival-abp" tipoVideo="abp" className="mt-3" />}

          {loading ? (
            <div className="mt-8 space-y-4">
              {lento && <AvisoLento onReintentar={reintenta} />}
              <EsqueletoPantalla titulo="los datos de ABP del rival" />
            </div>
          ) : error ? (
            <div className="mt-8">
              <Notice tone="warn" title={error}>
                <Explicativo>Revisa que las hojas sigan publicadas en Google Sheets.</Explicativo>
                <button type="button" onClick={reintenta} className="mt-2 font-semibold underline">
                  Reintentar
                </button>
              </Notice>
            </div>
          ) : sinEquipos ? (
            <div className="mt-8">
              <EmptyState
                title="No hay rivales cargados"
                description="Todavía no hay equipos para elegir."
              />
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {/* ---------------- selección de rival ---------------- */}

              {/*
              | 17/12/2026 (estilo visual común, jueces): Liga/Pretemporada y Su
              | ataque/Su defensa en una sola fila de Segmentos; lo que dice cada uno,
              | al ⓘ. Debajo, el equipo.
              */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Segmentos
                    etiqueta="Competición"
                    valor={grupo}
                    onCambia={setGrupo}
                    opciones={GRUPOS.map((o) => ({ k: o.key, t: o.label }))}
                  />
                  <InfoTip etiqueta="Qué cuenta Liga y Pretemporada">
                    {/* Dicho en una línea (07/11/2026); 16/11/2026 (marketing): dos poblaciones distintas, cada una en su lado. */}
                    {grupo === "liga"
                      ? "Sus partidos de liga en Primera Federación (Wyscout, frente a los 20 equipos del grupo); los amistosos van aparte, en Pretemporada."
                      : "Amistosos de pretemporada contra el Castilla, de nuestras hojas: no se suman a las cifras de liga."}
                  </InfoTip>

                  {/* En el coding no pinta nada: allí manda la carpeta (29/10/2026). */}
                  <span className={`flex flex-wrap items-center gap-2 ${vista === "coding" ? "hidden" : ""}`}>
                    <Segmentos
                      etiqueta="Lado del balón parado"
                      valor={side}
                      onCambia={setSide}
                      opciones={SIDES.map((o) => ({ k: o.key, t: o.label, n: delEquipo.length > 0 && o.key === side ? filtered.length : undefined }))}
                    />
                    {dobleOrigen && (
                      <Segmentos
                        etiqueta="Origen del dato"
                        valor={origenActivo}
                        onCambia={setOrigen}
                        pequeño
                        opciones={ORIGENES.map((o) => ({ k: o.key, t: o.label }))}
                      />
                    )}
                    {/* Qué cambia al tocarlo (27/11/2026, ronda 9). */}
                    <InfoTip etiqueta="Qué cambia Su ataque y Su defensa">
                      {side === "ofensivo"
                        ? "Su ataque: su balón parado a favor, cuánto genera, quién lo lanza y quién remata."
                        : "Su defensa: lo que concede a balón parado y qué hacemos con nuestro córner."}
                      {delEquipo.length > 0 && ` El número del botón: ${filtered.length} acciones registradas, ${side === "ofensivo" ? "lo que genera el rival" : "lo que le generan al rival"}.`}
                    </InfoTip>
                  </span>
                </div>

                {equiposVisibles.length === 0 ? (
                  <EmptyState title="No hay equipos en esta lista" />
                ) : (
                  <>
                    {equipo && !cambiandoEquipo && (
                      <button
                        type="button"
                        onClick={() => setCambiandoEquipo(true)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-left sm:max-w-md"
                      >
                        <span className="min-w-0 truncate text-sm font-semibold text-white">{equipo}</span>
                        <span className="flex shrink-0 items-center gap-1 text-[12px] text-white/60">
                          Cambiar equipo <ChevronDown size={14} />
                        </span>
                      </button>
                    )}

                    {/* Plegada también en escritorio (30/10/2026): diecinueve chips
                        ocupaban media pantalla antes del primer dato. */}
                    <div className={equipo && !cambiandoEquipo ? "hidden" : undefined}>
                      <TeamPicker
                        teams={equiposVisibles}
                        value={equipo}
                        onChange={pickTeam}
                        countOf={(nombre) => registradas.get(scoutKey(nombre)) ?? 0}
                        escudoDe={escudoDe}
                        jornadaDe={jornadaDe}
                        proximo={proximoDe(equiposVisibles)}
                      />
                    </div>
                  </>
                )}
              </div>

              <Pestanas<Vista>
                etiqueta="Vistas del balón parado del rival"
                valor={vista}
                onCambia={setVista}
                final={
                  <MenuMas<Vista>
                    valor={vista}
                    onCambia={setVista}
                    opciones={[
                      { clave: "apuntes", label: "Apuntes y vídeo", icono: NotebookPen },
                      { clave: "coding", label: "Coding de clips", icono: Clapperboard },
                      ...(grupo === "liga" ? [{ clave: "laminas" as const, label: "Recoger y láminas", icono: Images }] : []),
                      { clave: "registrar", label: "Registrar", icono: PenLine },
                    ]}
                  />
                }
                /*
                | 07/11/2026 (jueces): primero lo que lee el cuerpo técnico; el
                | trabajo del analista (coding, recoger la carpeta, registrar)
                | sólo con la sesión de administrador, al final.
                */
                opciones={[
                  { clave: "resumen", label: "¿Cuánto peligro tiene?", corto: "Peligro", icono: LayoutDashboard },
                  /* La proyección es de un partido de liga: con Opta y el calendario. */
                  ...(grupo === "liga" && equipo ? [{ clave: "proyeccion" as const, label: "Proyección de la jornada", corto: "Proyección", icono: TrendingUp }] : []),
                  /* Sin acciones, las tres vistas que viven de ellas no salen. */
                  ...(delEquipo.length > 0
                    ? [
                        { clave: "quien" as const, label: "¿Quién lo lanza y remata?", corto: "Quién", icono: Users },
                        { clave: "patrones" as const, label: "¿Qué repite?", corto: "Repite", icono: Shapes },
                        { clave: "banda" as const, label: "Saques de banda", corto: "Banda", icono: Flag },
                      ]
                    : []),
                ]}
              />

              {/*
              | Recoger la carpeta (15/10/2026): con las pestañas quedó escondido
              | dentro de «Láminas» y no se encontraba; en Área del Rival está a la
              | vista. Desde cualquier otra vista de Liga, un botón lleva a él.
              | 07/11/2026: sólo para el administrador; es tarea del analista.
              */}
              {admin && equipo && grupo === "liga" && vista !== "laminas" && vista !== "coding" && (
                /* 17/12/2026 (estilo visual común, marketing): de botón oro con frase a botón discreto; la frase, en su título. */
                <button
                  type="button"
                  onClick={() => setVista("laminas")}
                  title="Recoger la carpeta de la jornada (PDF de ABP y de centros, vídeos)"
                  className="flex min-h-[32px] items-center gap-1.5 self-start rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-xs font-semibold text-white/70 hover:bg-white/[0.07] hover:text-white"
                >
                  <FolderInput size={14} /> Recoger carpeta
                </button>
              )}

              {/* ----------- apuntes con su vídeo (16/10/2026) ----------- */}

              {/* ----------- coding de los clips de la jornada (28/10/2026) ----------- */}

              {vista === "coding" && (
                <CodingAbpRival
                  equipo={equipo || null}
                  jornadaPartido={equipo ? (jornadaDe(equipo)?.etiqueta ?? null) : null}
                  onRecoger={equipo && grupo === "liga" ? () => setVista("laminas") : undefined}
                  onApuntes={equipo ? () => setVista("apuntes") : undefined}
                />
              )}

              {vista === "proyeccion" && equipo && grupo === "liga" && <PanelProyeccion tipo="abp" equipo={equipo} />}

              {vista === "apuntes" && equipo && <ApuntesAbp key={`${equipo}|${jornadaDe(equipo)?.etiqueta ?? ""}`} equipo={equipo} jornadaPartido={jornadaDe(equipo)?.etiqueta ?? null} />}

              {/* ----------- análisis visual de la jornada ----------- */}

              {vista === "laminas" && equipo && grupo === "liga" && (
                <AnalisisRival
                  ambito="abp"
                  equipo={equipo}
                  plantilla={squad}
                  escudo={escudoDe(equipo) ?? undefined}
                />
              )}

              {delEquipo.length > 0 && vista !== "laminas" && vista !== "apuntes" && vista !== "registrar" && vista !== "proyeccion" && (
                <FilterDrawer
                  activeCount={activeFilters}
                  summary={`${jornadas.length - 1} ${jornadas.length === 2 ? "jornada" : "jornadas"} con datos`}
                >
                  {competiciones.length > 2 && (
                    <Select
                      label="Competición"
                      value={competicionActiva}
                      options={competiciones}
                      onChange={setCompeticion}
                    />
                  )}

                  <Select
                    label="Jornada"
                    value={jornadaActiva}
                    options={jornadas}
                    onChange={setJornada}
                  />

                  <Select
                    label="Tipo de acción"
                    value={familiaActiva}
                    options={familiasPresentes}
                    onChange={setFamilia}
                  />
                </FilterDrawer>
              )}

              {/* ------------------- aviso de origen ---------------- */}

              {!hayScout && hayDerivado && vista !== "laminas" && vista !== "apuntes" && vista !== "proyeccion" && (
                <Explicativo>
                <Notice
                  tone="warn"
                  title="Datos deducidos de los partidos contra el Castilla"
                >
                  De este equipo no hay scouting propio, así que lo que se ve
                  sale de nuestras propias hojas: su ataque es lo que
                  registramos defendiendo y su defensa lo que registramos
                  atacando. Cubre sólo los partidos frente a nosotros y no trae
                  nombres de lanzador ni de rematador. Regístralos abajo y esta
                  página pasa a leer de ahí.
                </Notice>
                </Explicativo>
              )}

              {/* Volumen o acierto en el córner (29/11/2026, idea de X): su córner frente a la liga (Opta), con o sin acciones registradas. */}
              {vista === "resumen" && grupo === "liga" && side === "ofensivo" && equipo && (
                <VolumenAciertoCorner equipo={equipo} id="x-idea-2126815799595696343-1" />
              )}

              {/*
                Cómo marca de córner (23/11/2026): primer toque, rechace o en corto, de Opta.
                ARRIBA (10/12/2026, los tres jueces): dónde caen sus córners y quién gana el
                rechace es lo más útil de la pantalla; antes iba al final, bajo las tablas.
              */}
              {vista === "resumen" && equipo && grupo === "liga" && <ComoMarcaCorner equipo={equipo} nombres={nombresPlantilla} />}

              {/* ---------------------- totales --------------------- */}

              {vista === "laminas" || vista === "apuntes" || vista === "coding" || vista === "registrar" || vista === "proyeccion" ? null : delEquipo.length === 0 ? (
                /* Sin acciones registradas: lo que ya se sabe de él (Wyscout,
                   goles y etiquetas), en la vista de resumen. */
                vista === "resumen" && equipo && grupo === "liga" ? (
                  <AbpWyscoutRival equipo={equipo} plantilla={aereos} acciones={acciones} lado={side} onCambiaLado={setSide} />
                ) : vista === "resumen" && equipo ? (
                  /* 27/11/2026 (ronda 9): en Pretemporada sin acciones, un estado con salida y no un hueco. */
                  <EmptyState
                    title={`De ${equipo} no hay amistosos de pretemporada registrados`}
                    description="Lo de liga está en «Liga», con Wyscout y sus goles a balón parado."
                    action={
                      <button type="button" onClick={() => setGrupo("liga")} className="font-semibold text-[var(--rmcf-gold-ink,#C8A96B)] underline">
                        Ver su balón parado de liga
                      </button>
                    }
                  />
                ) : null
              ) : (
                <>
                  {vista === "resumen" && (
                    <div className="flex justify-end">
                      <ConmutadorVista vista={vistaResumen} onCambia={setVistaResumen} />
                    </div>
                  )}

                  {vista === "resumen" && vistaResumen === "visual" && (
                    <VisualAbp
                      filas={filtered.map((event) => ({
                        jornada: parseJornada(event.jornada),
                        cat: event.peligro && event.result.rank === 5 ? "gol" : event.peligro ? "ocasion" : event.remate ? "remate" : "sin",
                        exito: event.peligro,
                        tipo: FAMILY_LABEL[event.family],
                      }))}
                      categorias={[
                        { clave: "gol", rotulo: "Gol", color: side === "ofensivo" ? COLOR_DESENLACE.peor : COLOR_DESENLACE.oro },
                        { clave: "ocasion", rotulo: "Ocasión", color: side === "ofensivo" ? COLOR_DESENLACE.peorSuave : COLOR_DESENLACE.mejor },
                        { clave: "remate", rotulo: "Remate sin ocasión", color: COLOR_DESENLACE.remate },
                        { clave: "sin", rotulo: "Sin remate", color: COLOR_DESENLACE.nada },
                      ]}
                      unidad={{ uno: "acción", varios: "acciones", genero: "f" }}
                      exito={
                        side === "ofensivo"
                          ? { uno: "acaba en gol u ocasión suya", varios: "acaban en gol u ocasión suya", mejorAlto: false }
                          : { uno: "acaba en gol u ocasión de su rival", varios: "acaban en gol u ocasión de su rival", mejorAlto: true }
                      }
                      fuente={`${side === "ofensivo" ? "Su ataque" : "Su defensa"} · ${origenActivo === "derivado" ? "deducido de nuestros partidos contra él" : origenActivo === "scout" ? "scouting propio" : "scouting propio y nuestras hojas"}`}
                      liga={grupo === "liga" && equipo ? <AbpWyscoutRival equipo={equipo} plantilla={aereos} acciones={acciones} lado={side} onCambiaLado={setSide} /> : null}
                      ligaPregunta="¿Y en la liga, según Wyscout?"
                    />
                  )}

                  {vista === "resumen" && vistaResumen === "detalle" && (
                  <>
                  <StatRow>
                    <StatCard
                      label="Acciones"
                      value={totales.acciones}
                      hint={side === "ofensivo" ? "Ejecutadas" : "Defendidas"}
                    />
                    <StatCard
                      label="Remates"
                      value={totales.remates}
                      hint={
                        totales.acciones
                          ? `${pct((totales.remates / totales.acciones) * 100)} de las acciones`
                          : undefined
                      }
                    />
                    <StatCard
                      label="xG"
                      value={totales.xg.toFixed(2)}
                      hint="Acumulado"
                    />
                    <StatCard
                      label="Goles"
                      value={totales.goles}
                      accent={
                        totales.goles > 0 ? "var(--rmcf-rate-low)" : undefined
                      }
                    />
                    <StatCard
                      label="Peligro"
                      value={pct(totales.peligroPct)}
                      hint={
                        totales.acciones < POCAS_ACCIONES
                          ? `Tendencia: sólo ${totales.acciones} ${totales.acciones === 1 ? "acción" : "acciones"}`
                          : "Acaba en gol u ocasión"
                      }
                      accent="var(--rmcf-gold-ink)"
                    />
                  </StatRow>

                  <div className="mt-5">
                    {pie({
                      destacado: true,
                      dimension: "tipo de acción",
                      categoria: (event) => FAMILY_LABEL[event.family],
                    })}
                  </div>

                  </>
                  )}

                  {/* --------------------- patrones -------------------- */}

                  {vista === "patrones" && origenActivo !== "derivado" && (
                    <RivalPatterns
                      patrones={patrones}
                      side={side}
                      equipo={equipo}
                      total={accionesFiltradas.length}
                    />
                  )}

                  {/* ------------- amenaza por tipo de ABP -------------- */}

                  {vista === "resumen" && vistaResumen === "detalle" && (

                  <Panel
                    title="Amenaza por tipo de balón parado"
                    subtitle="Volumen, remate y cuántas acaban en gol u ocasión"
                    icon={Target}
                    bodyClassName="p-0"
                  >
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[640px] border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-white/10 text-left text-xs uppercase tracking-[0.16em] text-white/40">
                            <th className="px-4 py-2.5 font-medium sm:px-5">
                              Acción
                            </th>
                            <th className="px-4 py-2.5 font-medium">Acciones</th>
                            <th className="px-4 py-2.5 font-medium">Remates</th>
                            <th className="px-4 py-2.5 font-medium">xG</th>
                            <th className="px-4 py-2.5 font-medium">Goles</th>
                            <th className="w-[180px] px-4 py-2.5 font-medium sm:px-5">
                              Peligro
                            </th>
                          </tr>
                        </thead>

                        <tbody>
                          {FAMILY_ORDER.map((family) => {
                            const stat = statsPorFamilia.get(family);
                            const sinDatos = !stat || stat.acciones === 0;

                            return (
                              <tr
                                key={family}
                                className="border-b border-white/[0.06] last:border-0"
                              >
                                <td className="px-4 py-3 font-medium text-white/85 sm:px-5">
                                  {FAMILY_LABEL[family]}
                                </td>

                                {sinDatos ? (
                                  <td
                                    colSpan={5}
                                    className="px-4 py-3 text-[12px] text-white/30"
                                  >
                                    Sin registros
                                  </td>
                                ) : (
                                  <>
                                    <td className="px-4 py-3 tabular-nums text-white/70">
                                      {stat.acciones}
                                    </td>
                                    <td className="px-4 py-3 tabular-nums text-white/70">
                                      {stat.remates}
                                    </td>
                                    <td className="px-4 py-3 tabular-nums text-white/70">
                                      {stat.xg.toFixed(2)}
                                    </td>
                                    <td className="px-4 py-3 tabular-nums text-white/70">
                                      {stat.goles}
                                    </td>
                                    <td className="px-4 py-3 sm:px-5">
                                      {/* La barra mide el propio porcentaje, no
                                          el volumen: si midiera volumen, el
                                          saque de banda saldría el más largo
                                          con 0 % de peligro y se leería al
                                          revés. */}
                                      <span className="flex items-center gap-2.5">
                                        <Meter
                                          value={stat.peligroPct}
                                          max={100}
                                          color={
                                            stat.peligroPct >= 25 && stat.acciones >= POCAS_ACCIONES
                                              ? "var(--rmcf-rate-low)"
                                              : "var(--rmcf-gold-ink)"
                                          }
                                          label={`${pct(stat.peligroPct)} de peligro`}
                                        />
                                        <span className="w-10 shrink-0 text-right text-[11px] tabular-nums text-white/55">
                                          {pct(stat.peligroPct)}
                                        </span>
                                        {stat.acciones < POCAS_ACCIONES && (
                                          <span className="shrink-0 text-[11px] italic text-white/50">tendencia</span>
                                        )}
                                      </span>
                                    </td>
                                  </>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </Panel>

                  )}

                  {/*
                  | Lo de liga según Wyscout, aparte (16/11/2026, marketing): con
                  | acciones registradas también sale, en su bloque y con su
                  | población (sus partidos de liga frente a los 20 del grupo).
                  */}
                  {vista === "resumen" && vistaResumen === "detalle" && grupo === "liga" && equipo && (
                    <AbpWyscoutRival equipo={equipo} plantilla={aereos} acciones={acciones} lado={side} onCambiaLado={setSide} />
                  )}

                  {/* --------------- saque de banda por zona ------------ */}

                  {vista === "banda" && (

                  <Panel
                    title="Saque de banda por zona"
                    subtitle="Zona 1 tercio propio · Zona 2 medio · Zona 3 último tercio"
                    icon={CornerDownRight}
                    analisis={pie({
                      dimension: "zona de saque",
                      categoria: (event) =>
                        event.zonaSaque ? `Zona ${event.zonaSaque}` : "",
                    })}
                  >
                    {zonas.every((zone) => zone.acciones === 0) ? (
                      <EmptyState title="Sin saques de banda registrados para esta selección" />
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-3">
                        {zonas.map((zone) => (
                          <div
                            key={zone.zona}
                            className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3.5"
                          >
                            <p className="text-xs uppercase tracking-[0.18em] text-white/40">
                              Zona {zone.zona}
                            </p>

                            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-white">
                              {zone.acciones}
                            </p>

                            <p className="mt-0.5 text-[11px] text-white/35">
                              {pct(zone.peligroPct)} acaba en peligro
                            </p>

                            <div className="mt-2.5">
                              <Meter
                                value={zone.acciones}
                                max={Math.max(
                                  1,
                                  ...zonas.map((z) => z.acciones),
                                )}
                                label={`${zone.acciones} saques`}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </Panel>

                  )}

                  {/* ------------- lanzadores y rematadores ------------- */}

                  {/*
                  | En «Su defensa» quien saca y remata es el que les ataca —en
                  | lo deducido, nosotros—, no el rival (19/10/2026): los títulos
                  | lo dicen y no se tira de las etiquetas de SU plantilla, que
                  | colaban a sus lanzadores en una lista que no es suya.
                  */}
                  {/*
                  | Lo que no tiene dato no se nombra (07/11/2026): el panel sin
                  | nadie no sale, y si no hay ni lanzadores ni rematadores queda
                  | una sola línea que dice cómo rellenarlo, no dos cajas vacías.
                  */}
                  {vista === "quien" && !hayLanzadores && !hayRematadores && (
                    <EmptyState
                      title="Sin lanzadores ni rematadores identificados"
                      description="Anota el sacador y el rematador al registrar cada acción, o etiqueta a sus lanzadores y rematadores de ABP en la ficha de plantilla."
                    />
                  )}

                  {vista === "quien" && (hayLanzadores || hayRematadores) && (
                  <div className={`grid gap-5 ${hayLanzadores && hayRematadores ? "xl:grid-cols-2" : ""}`}>
                    {hayLanzadores && (
                    <Panel
                      title={side === "ofensivo" ? "Lanzadores" : "Quién les lanza"}
                      subtitle={side === "ofensivo" ? "Quién ejecuta su balón parado" : "Los lanzadores de los equipos que les atacan"}
                      icon={Flag}
                      analisis={pie({
                        metrica: "xg",
                        dimension: "lanzador",
                        categoria: (event) => event.sacador,
                      })}
                    >
                      {sacadores.length > 0 ? (
                        <PeopleList people={sacadores} />
                      ) : (
                        <TaggedList
                          players={etiquetados.sacan}
                          note="Del scouting de plantilla, no de las acciones registradas."
                        />
                      )}
                    </Panel>
                    )}

                    {hayRematadores && (
                    <Panel
                      title={side === "ofensivo" ? "Rematadores" : "Quién les remata"}
                      subtitle={side === "ofensivo" ? "Quién ataca el balón" : "Los rematadores de los equipos que les atacan"}
                      icon={Users}
                      analisis={pie({
                        dimension: "rematador",
                        categoria: (event) => event.rematador,
                      })}
                    >
                      {rematadores.length > 0 ? (
                        <PeopleList people={rematadores} />
                      ) : (
                        <TaggedList
                          players={etiquetados.rematan}
                          note="Del scouting de plantilla, no de las acciones registradas."
                        />
                      )}
                    </Panel>
                    )}
                  </div>
                  )}
                </>
              )}


              {/* -------------------- estaturas --------------------- */}

              {vista === "quien" && (
              <Panel
                title="Amenaza aérea"
                subtitle={
                  alturaMedia
                    ? `Altura media de la plantilla: ${alturaMedia} cm`
                    : "Estatura de la plantilla rival"
                }
                icon={Ruler}
              >
                {aereos.length === 0 ? (
                  <EmptyState
                    title={`No hay plantilla cargada para ${equipo}`}
                    description="Todavía no hay plantilla de este equipo."
                  />
                ) : (
                  <AerialList players={aereos} />
                )}
              </Panel>
              )}

              {/* Sus lanzadores de penalti, para nuestro portero (15/11/2026, Opta). */}
              {vista === "quien" && equipo && side === "ofensivo" && <PenaltisLanzadores equipo={equipo} />}

              {/* ------------------ registro editable --------------- */}

              {vista === "registrar" && equipo && (
                <RivalScoutEditor
                  equipo={equipo}
                  actions={acciones}
                  onChange={updateActions}
                  status={scout.status}
                  localOnly={scout.localOnly}
                  savedAt={scout.lastSavedAt}
                  squadNames={nombresPlantilla}
                  patrones={catalogo}
                />
              )}

              {/* --------------- contrato de la hoja ---------------- */}

              {vista === "registrar" && (
                <Explicativo>
                  <ScoutSheetContract />
                </Explicativo>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  SUBCOMPONENTES                                                     */
/* ------------------------------------------------------------------ */

function PeopleList({
  people,
}: {
  people: { nombre: string; acciones: number; remates: number; peligro: number; xg: number }[];
}) {
  const max = Math.max(1, ...people.map((person) => person.acciones));

  return (
    <ul className="space-y-2.5">
      {people.slice(0, 8).map((person) => (
        <li key={person.nombre} className="flex items-center gap-3">
          <span className="w-28 shrink-0 truncate text-sm text-white/85 sm:w-36">
            {person.nombre}
          </span>

          <Meter value={person.acciones} max={max} />

          {/* «pel.» no lo entendía nadie: acciones y cuántas con peligro. */}
          <span
            className="w-28 shrink-0 text-right text-[11px] tabular-nums text-white/45"
            title={`${person.acciones} ${person.acciones === 1 ? "acción" : "acciones"}, ${person.peligro} acaban en gol u ocasión`}
          >
            {person.acciones} · {person.peligro} con peligro
          </span>
        </li>
      ))}
    </ul>
  );
}

function TaggedList({
  players,
  note,
}: {
  players: RivalPlayerAerial[];
  note: string;
}) {
  return (
    <div>
      <ul className="flex flex-wrap gap-2">
        {players.map((player) => (
          <li
            key={player.id}
            className="flex items-center gap-2 rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-1.5 text-xs"
          >
            {player.dorsal && (
              <span className="tabular-nums text-[#C8A96B]">{player.dorsal}</span>
            )}
            <span className="text-white/85">{player.nombre}</span>
            {player.altura && (
              <span className="tabular-nums text-white/45">
                {player.altura} cm{player.alturaHoja ? ` (hoja ${player.alturaHoja})` : ""}
              </span>
            )}
          </li>
        ))}
      </ul>

      <p className="mt-3 text-[11px] text-white/35">{note}</p>
    </div>
  );
}

function AerialList({ players }: { players: RivalPlayerAerial[] }) {
  const conAltura = players.filter((player) => player.altura != null);
  const max = Math.max(1, ...conAltura.map((player) => player.altura ?? 0));
  const min = Math.min(...conAltura.map((player) => player.altura ?? 0), max);

  return (
    <ul className="space-y-2">
      {players.slice(0, 12).map((player) => {
        const altura = player.altura;

        /* La barra compara dentro de la propia plantilla: con un origen en
           cero, 175 y 195 cm se verían casi iguales. */
        const ratio =
          altura != null && max > min ? ((altura - min) / (max - min)) * 100 : 0;

        return (
          <li key={player.id} className="flex items-center gap-3">
            <span className="w-6 shrink-0 text-right text-[11px] tabular-nums text-white/35">
              {player.dorsal}
            </span>

            <span className="w-28 shrink-0 truncate text-sm text-white/85 sm:w-40">
              {player.nombre}
            </span>

            <span className="hidden w-24 shrink-0 truncate text-[11px] text-white/35 sm:block">
              {player.posicion}
            </span>

            <span className="flex h-1.5 w-full min-w-[48px] overflow-hidden rounded-full bg-white/[0.08]">
              <span
                className="h-full rounded-full bg-[#C8A96B] transition-[width] duration-500"
                style={{ width: `${Math.max(4, ratio)}%` }}
              />
            </span>

            <span className="w-14 shrink-0 text-right text-[11px] tabular-nums text-white/55">
              {altura != null ? `${altura} cm${player.alturaHoja ? ` · hoja ${player.alturaHoja}` : ""}` : "—"}
            </span>

            {player.remataAbp && (
              <span className="hidden shrink-0 rounded-full border border-[#C8A96B]/40 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-[#C8A96B] sm:inline">
                Remata
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Contrato de columnas, plegado.
 *
 * Ya no hace falta para usar la página —el registro se hace aquí—, pero sigue
 * siendo la referencia de qué significa cada campo y qué cabeceras lleva el CSV
 * que exporta el editor.
 */
function ScoutSheetContract() {
  const [open, setOpen] = useState(false);

  return (
    <Panel
      title="Qué significa cada campo"
      subtitle="Mismas columnas que el CSV que exporta el registro"
      action={
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 px-3 py-1.5 text-xs font-medium text-white/70 transition hover:border-white/25 hover:text-white"
        >
          {open ? "Ocultar" : "Ver"}
          <ChevronDown
            size={13}
            className={`transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      }
      bodyClassName={open ? "p-0" : "hidden"}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <tbody>
            {RIVAL_SCOUT_COLUMNS.map((column) => (
              <tr
                key={column.name}
                className="border-b border-white/[0.06] last:border-0"
              >
                <td className="w-44 px-4 py-2 font-mono text-[12px] text-[#C8A96B] sm:px-5">
                  {column.name}
                </td>
                <td className="px-4 py-2 text-[12px] text-white/50">
                  {column.hint}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

"use client";

/**
 * Microciclo de balón parado: qué se trabaja cada día y si eso llega al partido.
 *
 * La pantalla junta dos cosas que hasta ahora vivían separadas:
 *
 * 1. **La semana**, de lunes a domingo, con cada trabajo de ABP —lado, aspecto,
 *    momento de la sesión, campo o vídeo, con qué roles, cuánto tiempo y qué
 *    desgaste deja—. Es lo que se planifica el domingo por la noche.
 *
 * 2. **El cruce con la competición**: las cuatro hojas de ABP dicen qué ocurre
 *    de verdad en los partidos, y comparándolo con lo entrenado sale lo único
 *    que interesa de verdad —qué está urgido de trabajo y si lo trabajado se
 *    nota—.
 *
 * El desgaste no se inventa: cuando una tarea ya está en la hoja de registro,
 * se importa con sus cargas medidas (`lib/abp/registro.ts`). Lo que se planifica
 * a futuro se estima con la misma cuenta que usa esa hoja, y se dice que es una
 * estimación.
 *
 * Las cuentas viven fuera: `lib/abp/microciclo.ts` (vocabulario y cargas),
 * `lib/abp/competicion.ts` (lo que pasó en los partidos) y
 * `lib/abp/transferencia.ts` (urgencia y transferencia).
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  Brain,
  ClipboardCopy,
  Dumbbell,
  Flame,
  Mail,
  Share2,
  Plus,
  Download,
  Sparkles,
  Target,
  TriangleAlert,
  CalendarRange as PestanaCalendarRange,
  PieChart as PestanaPieChart,
  Trophy as PestanaTrophy,
  MoreHorizontal,
  Pencil,
  ChevronDown,
} from "lucide-react";
import { Bloque, Desplegable, ESTADO, Pastilla, Segmentos } from "@/components/ui/kit";

import { BocetoDialog } from "@/components/abp/microciclo/BocetoDialog";
import { InformeMicroDialog, type DatosDelMicro, type ResultadoIncrustado } from "@/components/abp/InformeMicroDialog";
import { objetivoDeLaSemana } from "@/lib/abp/informe-micro";
import { nombreCorto } from "@/lib/abp/informe-graficos";
import {
  VIDEO_JUGADORES_KEY,
  eligeVideoJugadores,
  normalizaVideosJugadores,
  type DocVideoJugadores,
} from "@/lib/abp/video-jugadores";

import { toast } from "sonner";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { EsqueletoPantalla } from "@/components/ui/estados";
import {
  AbpHeader,
  Button,
  EmptyState,
  Meter,
  Notice,
  Panel,
  SaveState,
  StatCard,
} from "@/components/abp/ui";
import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { useTextosExplicativos } from "@/components/ui/textos-analisis";
import { SemanaGrid, type DatoTrabajo } from "@/components/abp/microciclo/SemanaGrid";
import { TrabajoDialog } from "@/components/abp/microciclo/TrabajoDialog";
import {
  ImportarRegistro,
  type Importacion,
} from "@/components/abp/microciclo/ImportarRegistro";
import { CruceTabla } from "@/components/abp/microciclo/CruceTabla";
import { CopiarMicro } from "@/components/abp/microciclo/CopiarMicro";
import { ExportarPlanificacion } from "@/components/abp/microciclo/ExportarPlanificacion";
import { planificacion } from "@/lib/abp/planificacion-semana";
import { copiaPlan, type MdPorDia, type ModoCopia } from "@/lib/abp/copia-micro";
import { useEscudos } from "@/hooks/useEscudos";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { chipInk } from "@/lib/theme";
import {
  DIAS,
  EMPTY_MICRO_STORE,
  LADOS,
  LADO_COLOR,
  ASPECTOS,
  LADO_LABEL,
  MOMENTOS,
  ROLES,
  claveAspecto,
  claveMicro,
  diasCompletos,
  diasDeLaSemana,
  duplicaTrabajo,
  etiquetaTrabajo,
  fmtMin,
  minutosPorAspecto,
  nuevoTrabajo,
  planVacio,
  totalesDe,
  trabajosDelPlan,
  type AbpLado,
  type DiaKey,
  type MicroPlan,
  type MicroStore,
  type TipoDia,
  type Trabajo,
  type PlanDia,
  aspectoLabelLado,
} from "@/lib/abp/microciclo";
import {
  buscaPartido,
  loadCompeticion,
  type CompeticionDataset,
} from "@/lib/abp/competicion";
import {
  aspectosDeTarea,
  esTareaAbp,
  ladoDeTarea,
  loadRegistro,
  type RegistroDataset,
} from "@/lib/abp/registro";
import {
  buscaPartidoDelMicro,
  esSinPartido,
  etiquetaDia,
  fechaHoja,
  ventanaDelMicro,
} from "@/lib/abp/ventana";
import {
  conVentana,
  lecturaDelPartido,
  revisaSemana,
  type DiaSabido,
  type PuntoRevision,
} from "@/lib/abp/semana-revision";
import {
  buscaJornada,
  cargaJornadas,
  enlaceAbpRival,
  enlacePlanDePartido,
  type JornadaRival,
} from "@/lib/abp/jornada";
import { PartidoDeLaSemana } from "@/components/abp/microciclo/PartidoDeLaSemana";
import { LecturaDelPartido, RevisionSemana } from "@/components/abp/microciclo/RevisionSemana";
import {
  alrededorDe,
  soloDia,
  type PartidoCastilla,
} from "@/lib/castilla/calendario";
import { cargaCalendarioONulo } from "@/hooks/useCalendario";
import {
  colorUrgencia,
  construyeCruce,
  construyeTrabajoPrevio,
  etiquetaUrgencia,
  formulaUrgencia,
  ordenaPorUrgencia,
} from "@/lib/abp/transferencia";

/* ------------------------------------------------------------------ */
/*  AYUDAS                                                             */
/* ------------------------------------------------------------------ */

type MicroOpcion = {
  clave: string;
  temporada: string;
  micro: number;
  rival: string;
  /** Está en la hoja de registro de tareas. */
  enRegistro: boolean;
  /** Tiene plan de ABP guardado. */
  planificado: boolean;
};

/* Sin tildes y en minúscula, para casar el rival del calendario con el del micro. */
const llaveRival = (nombre: string) => nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/* «REAL MADRID C» → «Real Madrid C»: el rival de la hoja va en mayúsculas. */
function nombreMicro(rival: string) {
  if (rival !== rival.toLocaleUpperCase("es-ES")) return rival;

  return rival
    .toLocaleLowerCase("es-ES")
    .replace(/(^|[\s.(-])(\p{L})/gu, (_, antes: string, letra: string) => antes + letra.toLocaleUpperCase("es-ES"))
    .replace(/\b(Cf|Fc|Cd|Ud|Sd|Ad|Ue|Rcd|Ca|Rc|Sad)\b/g, (sigla) => sigla.toUpperCase())
    .replace(/\b(De|Del|La|Las|Los|Y)\b/g, (p, _a, desplaza: number) => (desplaza === 0 ? p : p.toLowerCase()));
}

const acota = (valor: number) => Math.max(0, Math.min(10, Math.round(valor)));

/** Identifica una tarea de la hoja para no importarla dos veces. */
function idTarea(micro: number, dia: string, tarea: string) {
  return `${micro}-${dia}-${tarea}`;
}

/** Barra con rótulo y valor: el reparto de minutos se lee de un vistazo. */
function Reparto({
  filas,
  total,
}: {
  filas: { label: string; valor: number; color: string }[];
  total: number;
}) {
  const maximo = Math.max(1, ...filas.map((fila) => fila.valor));

  return (
    <div className="space-y-2">
      {filas.map((fila) => (
        <div key={fila.label} className="flex items-center gap-2.5">
          <span className="w-[132px] shrink-0 truncate text-[11px] text-white/50">
            {fila.label}
          </span>

          <Meter
            value={fila.valor}
            max={maximo}
            color={fila.color}
            label={fila.label}
          />

          <span className="w-[74px] shrink-0 text-right text-[11px] tabular-nums text-white/60">
            {fila.valor ? fmtMin(fila.valor) : "—"}
            {total > 0 && fila.valor > 0 && (
              <span className="ml-1 text-white/40">
                {Math.round((fila.valor / total) * 100)}%
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  PÁGINA                                                             */
/* ------------------------------------------------------------------ */

/*
| INCRUSTADA (03/10/2026).
|
| El informe del partido, en Microciclos, abre esta pantalla en un marco oculto
| con `?incrustado=<temporada>|<micro>&modo=previa|post` para llevarse el
| informe de balón parado entero sin calcularlo dos veces. En ese modo la
| pantalla **sólo lee**: no rellena el plan con las tareas del registro ni
| guarda nada, y entrega el informe por `postMessage` a quien la abrió.
|
| Se lee de la barra de direcciones con `useSyncExternalStore`, como en la
| pizarra táctica: `useSearchParams` obligaría a envolver la página en un
| `Suspense`, y con la instantánea de servidor vacía no hay desajuste al hidratar.
*/
const parametro = (nombre: string) => () => new URLSearchParams(window.location.search).get(nombre) ?? "";

const parametroIncrustado = parametro("incrustado");

const parametroModo = parametro("modo");

function sinParametro() {
  return "";
}

function seSabraAlLlegar(avisa: () => void) {
  const aviso = setTimeout(avisa, 0);

  return () => clearTimeout(aviso);
}

/** «2026 - 2027» y «2026-2027» son la misma temporada. */
const mismaTemporada = (una: string, otra: string) => una.replace(/\s+/g, "") === otra.replace(/\s+/g, "");

/** Entrega el resultado a quien abrió la pantalla en el marco. */
function entrega(resultado: ResultadoIncrustado) {
  if (window.parent === window) return;

  window.parent.postMessage({ tipo: "abp-informe", ...resultado }, window.location.origin);
}

export default function AbpMicrocicloPage() {
  /*
  | Tres vistas (14/10/2026): la semana (cifras y plan, donde se trabaja), el
  | reparto (lado, momento, rol) y el cruce con la competición.
  */
  const [vista, setVista] = usePestanaUrl<"semana" | "reparto" | "competicion">("vista", ["semana", "reparto", "competicion"], "semana");
  const explicativos = useTextosExplicativos();

  const pedidoIncrustado = useSyncExternalStore(seSabraAlLlegar, parametroIncrustado, sinParametro);

  const modoIncrustado = useSyncExternalStore(seSabraAlLlegar, parametroModo, sinParametro) === "post" ? "post" : "previa";

  /* El escudo del club, que la hoja no trae: ver `hooks/useEscudos`. */
  const escudoDe = useEscudos();

  const {
    value: store,
    setValue: setStore,
    status,
    localOnly,
    lastSavedAt,
  } = useRemoteDoc<MicroStore>({
    key: "abp-microciclo",
    kind: "abp-microciclo",
    fallback: EMPTY_MICRO_STORE,
  });

  const [registro, setRegistro] = useState<RegistroDataset | null>(null);
  const [competicion, setCompeticion] = useState<CompeticionDataset | null>(
    null,
  );
  const [cargando, setCargando] = useState(true);
  const [errorRegistro, setErrorRegistro] = useState(false);

  /* Nuestro calendario, para saber qué día es MD-1 de cada microciclo. Lo baja
     de BeSoccer el ordenador del club (scripts/castilla-calendario.cjs). */
  const [calendario, setCalendario] = useState<PartidoCastilla[]>([]);
  /* Leído de verdad, aunque venga vacío: un calendario vacío no es uno sin leer. */
  const [calendarioLeido, setCalendarioLeido] = useState(false);

  const [hoy, setHoy] = useState("");

  /*
  | Las jornadas de la hoja RIVALES (21/10/2026): con su `ID` se abren la
  | pizarra de ABP y el plan de ese partido. Va aparte de la carga principal
  | porque puede tardar, y la semana no tiene por qué esperarla.
  */
  const [jornadas, setJornadas] = useState<JornadaRival[]>([]);

  useEffect(() => {
    const control = new AbortController();

    cargaJornadas(control.signal)
      .then((lista) => setJornadas(lista))
      .catch(() => undefined);

    return () => control.abort();
  }, []);

  /* --------------------------- CARGA DE HOJAS --------------------------- */

  useEffect(() => {
    let cancelado = false;

    /*
    | Cada lectura se pone en cuanto llega (04/11/2026). Con las tres en un
    | `Promise.all`, una hoja de Google que se quedaba colgada dejaba la
    | pantalla sin calendario, sin registro y sin el cruce aunque los otros dos
    | ya hubieran llegado, y el informe del J10 salió diciendo «nuestras hojas
    | 0» y que no había fechas. Ahora cada una entra sola y `cargando` sólo
    | espera a que las tres hayan contestado (bien o mal).
    */
    const cargar = async () => {
      /* Hoy, para «faltan 4 días»: se toma aquí y no en el render, que tiene
         que ser puro. La fecha de Madrid, no la UTC. */
      setHoy(new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" }).format(new Date()));

      await Promise.allSettled([
        loadRegistro()
          .catch(() => null)
          .then((datosRegistro) => {
            if (cancelado) return;

            setRegistro(datosRegistro);
            setErrorRegistro(datosRegistro === null);
          }),
        loadCompeticion().then((datosCompeticion) => {
          if (!cancelado) setCompeticion(datosCompeticion);
        }),
        /* El calendario compartido: `null` si falla. */
        cargaCalendarioONulo().then((partidos) => {
          if (cancelado || partidos === null) return;

          setCalendario(partidos);
          setCalendarioLeido(true);
        }),
      ]);

      if (!cancelado) setCargando(false);
    };

    void cargar();

    return () => {
      cancelado = true;
    };
  }, []);

  /* ---------------------------- MICROCICLOS ---------------------------- */

  const micros = useMemo<MicroOpcion[]>(() => {
    const mapa = new Map<string, MicroOpcion>();

    registro?.micros.forEach((micro) => {
      const clave = claveMicro(micro.temporada, micro.micro);

      mapa.set(clave, {
        clave,
        temporada: micro.temporada,
        micro: micro.micro,
        rival: micro.rival,
        enRegistro: true,
        planificado: false,
      });
    });

    Object.entries(store.micros ?? {}).forEach(([clave, plan]) => {
      const existente = mapa.get(clave);

      if (existente) {
        existente.planificado = true;

        /* El rival del plan manda: puede haberse corregido a mano. */
        if (plan.rival) existente.rival = plan.rival;

        return;
      }

      mapa.set(clave, {
        clave,
        temporada: plan.temporada,
        micro: plan.micro,
        rival: plan.rival,
        enRegistro: false,
        planificado: true,
      });
    });

    return [...mapa.values()].sort(
      (a, b) =>
        a.temporada.localeCompare(b.temporada, "es") || a.micro - b.micro,
    );
  }, [registro, store.micros]);

  /*
  | La jornada de liga de cada microciclo, para el desplegable.
  |
  | Sale de NUESTRO calendario cruzando rival y fecha de las tareas de la hoja:
  | contra un mismo rival se juega dos veces y por el nombre solo salía la
  | jornada equivocada (el Atlético Madrileño B de la J6 se leía como
  | «pretemporada 01», el del amistoso de julio). Si el partido más cercano
  | queda a más de diez días de las tareas, no es de esa semana y no se pone.
  */
  const jornadaDeMicro = useMemo(() => {
    const mapa = new Map<string, number>();

    /* Sin la hoja aún (el Apps Script tarda), ningún micro tiene fechas y todos
       se leían como el próximo partido contra ese rival: «Micro 19 (J25) ·
       FC CARTAGENA» en vez de la J10. Mejor sin jornada hasta que llegue. */
    if (!registro) return mapa;

    micros.forEach((micro) => {
      if (!micro.rival || esSinPartido(micro.rival)) return;

      const fechas = (registro?.tareas ?? [])
        .filter((tarea) => tarea.micro === micro.micro && tarea.temporada === micro.temporada)
        .map((tarea) => fechaHoja(tarea.fecha))
        .filter(Boolean)
        .sort();

      const ultima = fechas[fechas.length - 1] ?? "";
      const partido = buscaPartidoDelMicro(micro.rival, ultima, calendario);

      if (!partido || !partido.jornada) return;

      if (ultima) {
        const lejos = Math.abs(
          Date.parse(`${partido.cuando.slice(0, 10)}T12:00:00Z`) -
            Date.parse(`${ultima}T12:00:00Z`),
        );

        if (lejos > 10 * 86_400_000) return;
      }

      mapa.set(micro.clave, partido.jornada);
    });

    return mapa;
  }, [micros, registro, calendario]);

  const [seleccion, setSeleccion] = useState<string | null>(null);

  /* El microciclo más reciente es el que se está preparando: es el que se
     abre solo. Se calcula en vez de fijarse en un efecto para que no haya un
     instante con la pantalla en el micro que no es. */
  /* Incrustada, el micro lo dice la dirección: «<temporada>|<micro>». */
  const microIncrustado = useMemo(() => {
    if (!pedidoIncrustado) return undefined;

    const corte = pedidoIncrustado.lastIndexOf("|");

    const temporada = pedidoIncrustado.slice(0, corte);
    const numero = Number(pedidoIncrustado.slice(corte + 1));

    return micros.find((micro) => micro.micro === numero && mismaTemporada(micro.temporada, temporada));
  }, [pedidoIncrustado, micros]);

  /* Por defecto, el micro del PRÓXIMO partido del calendario (06/11/2026): abría
     el último de la lista, que podía ser ya el de la jornada siguiente. */
  const [abiertaEn] = useState(() => new Date().toISOString());
  /*
  | 27/11/2026 (jueces, ronda 9): el próximo es el de la portada (`alrededorDe`:
  | hora de Madrid con 2,5 h de gracia) y, además, SIN resultado. Antes bastaba
  | «fecha de hoy en adelante»; y si el micro de ese rival aún no existía se
  | abría el último de la lista, el del partido ya perdido. Ahora se dice
  | arriba y se crea con un toque (`proximoSinMicro`).
  */
  const proximoPartidoCal = useMemo(() => {
    const ahora = Date.parse(abiertaEn);
    if (!calendario.length || !Number.isFinite(ahora)) return null;
    const { todos, proximo } = alrededorDe(calendario, ahora);
    const corte = ahora - 2.5 * 3_600_000;
    return todos.find((uno) => Date.parse(uno.cuando) > corte && !uno.jugado) ?? proximo;
  }, [calendario, abiertaEn]);
  const delProximo = useMemo(() => {
    if (!proximoPartidoCal) return "";
    const rival = llaveRival(proximoPartidoCal.rival);
    const llave = rival.split(/\s+/).filter((w) => w.length > 3)[0] ?? rival;
    /* Con jornada conocida, la misma: contra un rival se juega dos veces y el micro de la ida no vale para la vuelta. */
    const delRival = micros.filter((m) => llaveRival(m.rival).includes(llave));
    const mismaJornada = delRival.filter((m) => {
      const j = jornadaDeMicro.get(m.clave);
      return j === undefined || j === proximoPartidoCal.jornada;
    });
    return mismaJornada[mismaJornada.length - 1]?.clave ?? "";
  }, [proximoPartidoCal, micros, jornadaDeMicro]);

  /* El próximo partido aún no tiene micro: arriba, «Crear micro N · rival con el boceto». */
  const proximoSinMicro = proximoPartidoCal && !delProximo && micros.length > 0 ? proximoPartidoCal : null;

  const claveActiva = pedidoIncrustado
    ? (microIncrustado?.clave ?? "")
    : seleccion && micros.some((micro) => micro.clave === seleccion)
      ? seleccion
      : delProximo || (micros[micros.length - 1]?.clave ?? "");

  const microActivo = micros.find((micro) => micro.clave === claveActiva);

  /* El desplegable: el micro abierto y sus vecinos; «Ver todos» los enseña enteros. */
  const [todosLosMicros, setTodosLosMicros] = useState(false);
  const microsDelSelector = useMemo(() => {
    const indiceProximo = micros.findIndex((micro) => micro.clave === delProximo);
    const indiceActivo = Math.max(0, micros.findIndex((micro) => micro.clave === claveActiva));
    const conMarca = micros.map((micro, indice) => ({
      micro,
      cerrado: micro.planificado && indiceProximo >= 0 && indice < indiceProximo,
    }));

    if (todosLosMicros || micros.length <= 8) return conMarca;

    return conMarca.slice(Math.max(0, indiceActivo - 3), indiceActivo + 3);
  }, [micros, delProximo, claveActiva, todosLosMicros]);

  const plan = useMemo<MicroPlan>(() => {
    const guardado = store.micros?.[claveActiva];

    if (guardado) return { ...guardado, dias: diasCompletos(guardado) };

    return planVacio(
      microActivo?.temporada ?? "",
      microActivo?.micro ?? 0,
      microActivo?.rival ?? "",
    );
  }, [store.micros, claveActiva, microActivo]);

  /* --------------------------- TAREAS DE LA HOJA ------------------------ */

  const tareasAbpDelMicro = useMemo(() => {
    if (!registro || !microActivo) return [];

    return registro.tareas.filter(
      (tarea) =>
        tarea.micro === microActivo.micro &&
        tarea.temporada === microActivo.temporada &&
        esTareaAbp(tarea),
    );
  }, [registro, microActivo]);

  /**
   * TODAS las tareas de la hoja de este microciclo, no sólo las de ABP.
   *
   * Son las que dicen **qué días se entrena**: el microciclo del Sant Andreu va
   * de domingo a miércoles, y eso no se puede deducir del calendario.
   */
  const tareasDelMicro = useMemo(() => {
    if (!registro || !microActivo) return [];

    return registro.tareas.filter(
      (tarea) =>
        tarea.micro === microActivo.micro &&
        tarea.temporada === microActivo.temporada,
    );
  }, [registro, microActivo]);

  /** Los días de este microciclo, en su orden, con su fecha y su partido. */
  const ventana = useMemo(
    () =>
      ventanaDelMicro({
        tareas: tareasDelMicro,
        rival: microActivo?.rival ?? "",
        partidos: calendario,
        /* Para un microciclo que todavía no está escrito en la hoja: con esto
           los días salen del calendario en vez de un lunes-a-domingo vacío. */
        diasEntrenados: plan.diasEntrenados,
      }),
    [tareasDelMicro, microActivo, calendario, plan.diasEntrenados],
  );

  /* Sin letras repetidas: dos columnas con la misma inicial editarían el mismo
     día, y dnd-kit no sabría en cuál se suelta. La ventana lo avisa. */
  const ordenDias = useMemo(
    () => [...new Set(ventana.dias.map((dia) => dia.clave))],
    [ventana],
  );

  const etiquetasDia = useMemo(() => {
    const mapa: Partial<Record<DiaKey, string>> = {};

    /* "domingo 20" no cabe en la cabecera: sólo el número. */
    for (const dia of ventana.dias) mapa[dia.clave] = dia.fecha.slice(8, 10);

    return mapa;
  }, [ventana]);

  /*
  | LO QUE LA HOJA YA SABE DE LOS DÍAS (21/10/2026).
  |
  | Qué día se juega, cuál se descansa y qué MD es cada uno lo dice la hoja de
  | registro (o el calendario). Mientras nadie los marque a mano, se pintan
  | encima del plan: todo día nace «entreno», y la semana sin tocar enseñaba el
  | domingo de partido como sesión y contaba siete días de trabajo. Al editar,
  | lo pintado se guarda con lo demás (`mutaPlan`).
  */
  const sabidos = useMemo<DiaSabido[]>(
    () => ventana.dias.map((dia) => ({ clave: dia.clave, tipo: dia.tipo, rotulo: dia.rotulo })),
    [ventana],
  );

  const planVisto = useMemo(() => conVentana(plan, sabidos), [plan, sabidos]);


  /* ------------------------------ EDICIÓN ------------------------------ */

  const mutaPlan = useCallback(
    (fn: (plan: MicroPlan) => MicroPlan) => {
      if (!claveActiva) return;

      setStore((actual) => {
        const micros = actual.micros ?? {};

        const base =
          micros[claveActiva] ??
          planVacio(
            microActivo?.temporada ?? "",
            microActivo?.micro ?? 0,
            microActivo?.rival ?? "",
          );

        /* Los documentos viejos pueden traer días a medias. Y lo que la hoja
           sabe de los días se guarda con el primer cambio: lo que se ve es lo
           que queda. */
        const completo: MicroPlan = conVentana({ ...base, dias: diasCompletos(base) }, sabidos);

        return {
          ...actual,
          micros: { ...micros, [claveActiva]: fn(completo) },
        };
      });
    },
    [claveActiva, microActivo, setStore, sabidos],
  );

  const cambiaTipo = useCallback(
    (dia: DiaKey, tipo: TipoDia) =>
      mutaPlan((actual) => ({
        ...actual,
        dias: { ...actual.dias, [dia]: { ...actual.dias[dia], tipo } },
      })),
    [mutaPlan],
  );

  const cambiaMd = useCallback(
    (dia: DiaKey, md: string) =>
      mutaPlan((actual) => ({
        ...actual,
        dias: { ...actual.dias, [dia]: { ...actual.dias[dia], md } },
      })),
    [mutaPlan],
  );

  /**
   * Cuántos días se entrenó, dicho a mano.
   *
   * Vacío vuelve a lo deducido del plan. Existe porque el tipo de los días no
   * se puede creer mientras nadie lo toque: todo día nace «entreno», así que
   * una semana sin marcar declaraba siete entrenamientos y el objetivo de
   * minutos salía al máximo en todas.
   */
  const cambiaDiasEntrenados = useCallback(
    (texto: string) =>
      mutaPlan((actual) => {
        const numero = Number.parseInt(texto, 10);

        const limpio =
          Number.isFinite(numero) && numero > 0
            ? Math.min(7, numero)
            : undefined;

        return { ...actual, diasEntrenados: limpio };
      }),
    [mutaPlan],
  );

  const cambiaRival = useCallback(
    (rival: string) => mutaPlan((actual) => ({ ...actual, rival })),
    [mutaPlan],
  );

  /** Guarda un trabajo, moviéndolo de día si hace falta. */
  const guardaTrabajo = useCallback(
    (trabajo: Trabajo, destino: DiaKey, origen: DiaKey | null) =>
      mutaPlan((actual) => {
        const dias = { ...actual.dias };

        if (origen) {
          dias[origen] = {
            ...dias[origen],
            trabajos: dias[origen].trabajos.filter(
              (item) => item.id !== trabajo.id,
            ),
          };
        }

        dias[destino] = {
          ...dias[destino],
          trabajos: [...dias[destino].trabajos, trabajo],
        };

        return { ...actual, dias };
      }),
    [mutaPlan],
  );

  const borraTrabajo = useCallback(
    (dia: DiaKey, id: string) =>
      mutaPlan((actual) => ({
        ...actual,
        dias: {
          ...actual.dias,
          [dia]: {
            ...actual.dias[dia],
            trabajos: actual.dias[dia].trabajos.filter(
              (item) => item.id !== id,
            ),
          },
        },
      })),
    [mutaPlan],
  );

  /**
   * Mueve un bloque de sitio: de un día a otro o dentro del mismo.
   *
   * `antesDe` es el bloque delante del cual cae; `null` lo pone al final del
   * día. Se quita primero y se calcula el índice después, para que reordenar
   * dentro de un día no se descuadre por el hueco que deja el propio bloque.
   */
  const mueveTrabajo = useCallback(
    (origen: DiaKey, id: string, destino: DiaKey, antesDe: string | null) =>
      mutaPlan((actual) => {
        const trabajo = actual.dias[origen].trabajos.find(
          (item) => item.id === id,
        );

        if (!trabajo) return actual;

        const dias = { ...actual.dias };

        dias[origen] = {
          ...dias[origen],
          trabajos: dias[origen].trabajos.filter((item) => item.id !== id),
        };

        const lista = [...dias[destino].trabajos];

        const indice = antesDe
          ? lista.findIndex((item) => item.id === antesDe)
          : -1;

        if (indice < 0) lista.push(trabajo);
        else lista.splice(indice, 0, trabajo);

        dias[destino] = { ...dias[destino], trabajos: lista };

        return { ...actual, dias };
      }),
    [mutaPlan],
  );

  /** Copia el bloque justo detrás del original, en el mismo día. */
  const duplicaEnDia = useCallback(
    (dia: DiaKey, trabajo: Trabajo) =>
      mutaPlan((actual) => {
        const lista = [...actual.dias[dia].trabajos];
        const indice = lista.findIndex((item) => item.id === trabajo.id);

        const copia = duplicaTrabajo(trabajo);

        if (indice < 0) lista.push(copia);
        else lista.splice(indice + 1, 0, copia);

        return {
          ...actual,
          dias: { ...actual.dias, [dia]: { ...actual.dias[dia], trabajos: lista } },
        };
      }),
    [mutaPlan],
  );

  /**
   * Quita un bloque desde la propia ficha, con deshacer.
   *
   * Quitar es un solo toque en una columna estrecha, así que se falla; y el
   * plan se autoguarda, de modo que no hay «cancelar» al que volver. El
   * deshacer lo devuelve a su sitio exacto, no al final del día.
   */
  const quitaDesdeLaSemana = useCallback(
    (dia: DiaKey, trabajo: Trabajo) => {
      const posicion = (
        plan.dias[dia]?.trabajos ?? []
      ).findIndex((item) => item.id === trabajo.id);

      borraTrabajo(dia, trabajo.id);

      toast(`Quitado: ${etiquetaTrabajo(trabajo, true)}`, {
        action: {
          label: "Deshacer",
          onClick: () =>
            mutaPlan((actual) => {
              const lista = [...actual.dias[dia].trabajos];

              lista.splice(
                posicion < 0 ? lista.length : Math.min(posicion, lista.length),
                0,
                trabajo,
              );

              return {
                ...actual,
                dias: {
                  ...actual.dias,
                  [dia]: { ...actual.dias[dia], trabajos: lista },
                },
              };
            }),
        },
      });
    },
    [borraTrabajo, mutaPlan, plan],
  );

  /* ------------------------------ DIÁLOGOS ----------------------------- */

  const [editor, setEditor] = useState<{
    trabajo: Trabajo;
    dia: DiaKey;
    /** `null` cuando todavía no está en ningún día. */
    origen: DiaKey | null;
  } | null>(null);

  const [importando, setImportando] = useState(false);
  /* En el móvil, las acciones de menos uso van detrás de «Más» (30/10/2026). */
  const [masAcciones, setMasAcciones] = useState(false);

  /* El boceto de la semana: lo propone la app y se aplica al plan a mano. */
  const [bocetoAbierto, setBocetoAbierto] = useState(false);

  /* El informe de la semana: se mira aquí y se manda por correo desde la
     cuenta del club. Lo arma `lib/abp/informe-micro.ts`. */
  const [informeAbierto, setInformeAbierto] = useState(false);

  const yaImportadas = useMemo(
    () =>
      new Set(
        trabajosDelPlan(plan)
          .map(({ trabajo }) => trabajo.tareaId)
          .filter((id): id is string => Boolean(id)),
      ),
    [plan],
  );

  const importa = useCallback(
    (seleccionadas: Importacion[]) => {
      mutaPlan((actual) => {
        const dias = { ...actual.dias };

        seleccionadas.forEach(({ tarea, lado, aspecto, lados, aspectos }) => {
          const dia = (tarea.dia || "L") as DiaKey;

          const trabajo = nuevoTrabajo({
            /* La hoja anota un lado por tarea; aquí se pueden marcar los dos
               abriendo el bloque. El relleno automático ya trae los dos
               cuando la hoja menciona of y def. */
            lados: lados?.length ? lados : [lado],
            aspectos: aspectos?.length ? aspectos : [aspecto],
            /* La hoja no anota el momento de la sesión; intra es lo habitual
               y se corrige de un toque. */
            momento: "intra",
            medio: /video|v[ií]deo|sala/i.test(
              `${tarea.tipoTarea} ${tarea.contenidoSecundario}`,
            )
              ? "video"
              : "campo",
            minutos: Math.round(tarea.tiempo) || 0,
            intensidad: acota(tarea.intensidad),
            exigCognitiva: acota(tarea.exigCog),
            cargaRegistrada: tarea.carga || null,
            cargaCogRegistrada: tarea.cargaCog || null,
            origen: "registro",
            tareaId: idTarea(tarea.micro, tarea.dia, tarea.tarea),
            notas: tarea.contenidoSecundario || tarea.tarea,
          });

          dias[dia] = {
            ...dias[dia],
            md: dias[dia].md || tarea.md,
            trabajos: [...dias[dia].trabajos, trabajo],
          };
        });

        /* Lo importado a mano también cuenta como tratado: el relleno
           automático no lo vuelve a meter. */
        const tratadas = new Set(actual.deRegistro ?? []);

        for (const { tarea } of seleccionadas) tratadas.add(idTarea(tarea.micro, tarea.dia, tarea.tarea));

        return { ...actual, dias, deRegistro: [...tratadas] };
      });

      setImportando(false);
    },
    [mutaPlan],
  );

  /*
  | EL MICROCICLO DE ABP SE RELLENA SOLO CON LO QUE DICE EL MICROCICLO
  | (02/10/2026).
  |
  | Al abrir un micro, las tareas de balón parado que tiene en la hoja de
  | registro y que todavía no están en la semana entran solas: su día, su
  | lado (los dos si la hoja dice «of y def»), sus aspectos, sus minutos y
  | sus cargas medidas. Encima de eso se edita como siempre.
  |
  | Cada tarea se trata UNA vez (`deRegistro`): si se borra de la semana, no
  | vuelve. Las que no dicen qué aspecto trabajan («ABP global») no se
  | inventan: se avisa y quedan para «Importar del registro».
  */
  const rellenadas = useRef(new Set<string>());

  useEffect(() => {
    /* Incrustada sólo se lee: nada de rellenar el plan al abrir. */
    if (pedidoIncrustado) return;

    if (status === "loading" || !registro || !microActivo || !claveActiva) return;

    const tratadas = new Set([...(plan.deRegistro ?? []), ...yaImportadas]);

    const nuevas = tareasAbpDelMicro.filter((tarea) => {
      const id = idTarea(tarea.micro, tarea.dia, tarea.tarea);

      return !tratadas.has(id) && !rellenadas.current.has(`${claveActiva}|${id}`);
    });

    if (!nuevas.length) return;

    for (const tarea of nuevas) rellenadas.current.add(`${claveActiva}|${idTarea(tarea.micro, tarea.dia, tarea.tarea)}`);

    const entran: Importacion[] = [];

    let sinAspecto = 0;

    for (const tarea of nuevas) {
      const aspectos = aspectosDeTarea(tarea);

      if (!aspectos.length) {
        sinAspecto += 1;

        continue;
      }

      const lado = ladoDeTarea(tarea);

      entran.push({
        tarea,
        lado: lado ?? "ofensivo",
        aspecto: aspectos[0],
        lados: lado ? [lado] : ["ofensivo", "defensivo"],
        aspectos,
      });
    }

    importa(entran);

    /* Las que no se pudieron leer también quedan tratadas: no se insiste. */
    if (sinAspecto) {
      mutaPlan((actual) => ({
        ...actual,
        deRegistro: [
          ...new Set([
            ...(actual.deRegistro ?? []),
            ...nuevas.map((tarea) => idTarea(tarea.micro, tarea.dia, tarea.tarea)),
          ]),
        ],
      }));
    }

    if (entran.length || sinAspecto) {
      toast.success(`Microciclo ${microActivo.micro}: ${entran.length === 1 ? "1 tarea de ABP del registro puesta" : `${entran.length} tareas de ABP del registro puestas`} en la semana`, {
        description:
          (sinAspecto ? `${sinAspecto} no dicen qué aspecto trabajan: están en «Importar del registro». ` : "") +
          "Edítalo encima como quieras: lo que quites no vuelve.",
        /* 14/12/2026 (marketing): arriba tapaba las pestañas del ABP y del microciclo; abajo y se va solo. */
        position: "bottom-center",
        duration: 3500,
      });
    }
  }, [pedidoIncrustado, status, registro, microActivo, claveActiva, plan.deRegistro, yaImportadas, tareasAbpDelMicro, importa, mutaPlan]);

  /* ------------------------------ BOCETO ------------------------------- */

  /**
   * Aplicar lo propuesto.
   *
   * Llega la semana entera ya montada (`lib/abp/boceto.ts`): los días con su
   * tipo y su MD, y las tareas con su marca. Se escribe de una vez —un solo
   * guardado— y se apunta el rival del próximo partido si el microciclo no
   * tenía ninguno, que es lo que ata el plan con la competición.
   */
  const aplicaBoceto = useCallback(
    (dias: Record<DiaKey, PlanDia>, rival: string, diasEntrenados: number) => {
      /* Volver a proponer sustituye los bloques del boceto anterior, también
         los retocados a mano: con «Deshacer», como al copiar otro micro
         (19/10/2026). Vuelve a ESTA semana aunque se cambie de micro. */
      const destino = claveActiva;
      const antes = destino ? store.micros?.[destino] : undefined;

      mutaPlan((actual) => ({
        ...actual,
        rival: actual.rival || rival,
        dias,
        diasEntrenados,
      }));

      setBocetoAbierto(false);

      toast.success("Boceto aplicado", {
        description: "Está en la semana como cualquier otra tarea: muévelo, recórtalo y ciérralo.",
        action: destino
          ? {
              label: "Deshacer",
              onClick: () =>
                setStore((actual) => {
                  const lista = { ...(actual.micros ?? {}) };

                  if (antes) lista[destino] = antes;
                  else delete lista[destino];

                  return { ...actual, micros: lista };
                }),
            }
          : undefined,
      });
    },
    [mutaPlan, claveActiva, store.micros, setStore],
  );

  /* ----------------------- COPIAR OTRO MICROCICLO ---------------------- */

  const [copiando, setCopiando] = useState(false);

  /* Sólo la planificación, para mandarla por correo o WhatsApp (28/10/2026). */
  const [exportando, setExportando] = useState(false);

  /** El MD de cada día de una ventana, por su letra. */
  const mdDeVentana = useCallback((dias: { clave: DiaKey; rotulo: string; md: number | null }[]) => {
    const mapa: MdPorDia = {};

    for (const dia of dias) {
      mapa[dia.clave] = dia.rotulo || (dia.md === null ? "" : dia.md === 0 ? "MD" : `MD-${dia.md}`);
    }

    return mapa;
  }, []);

  /* Las semanas de las que se puede copiar: las que tienen algún bloque. */
  const opcionesCopia = useMemo(
    () =>
      micros
        .filter((uno) => uno.clave !== claveActiva)
        .map((uno) => ({
          clave: uno.clave,
          etiqueta: `Micro ${uno.micro} · ${store.micros?.[uno.clave]?.rival || uno.rival || "sin rival"}`,
          trabajos: trabajosDelPlan(store.micros?.[uno.clave]).length,
        }))
        .filter((uno) => uno.trabajos > 0)
        .reverse(),
    [micros, claveActiva, store.micros],
  );

  /** La copia de otra semana sobre ésta, sin aplicarla todavía. */
  const copiaDe = useCallback(
    (clave: string, modo: ModoCopia) => {
      const origen = store.micros?.[clave];
      const suyo = micros.find((uno) => uno.clave === clave);

      if (!origen || !suyo) return null;

      /* Los días del otro micro salen de su propia ventana: su MD-1 no tiene
         por qué caer en la misma letra que el de ésta. */
      const ventanaOrigen = ventanaDelMicro({
        tareas: (registro?.tareas ?? []).filter(
          (tarea) => tarea.micro === suyo.micro && tarea.temporada === suyo.temporada,
        ),
        rival: suyo.rival,
        partidos: calendario,
        diasEntrenados: origen.diasEntrenados,
      });

      return copiaPlan(origen, planVisto, {
        modo,
        mdOrigen: mdDeVentana(ventanaOrigen.dias),
        mdDestino: mdDeVentana(ventana.dias),
        diasDestino: ordenDias,
      });
    },
    [store.micros, micros, registro, calendario, planVisto, mdDeVentana, ventana, ordenDias],
  );

  const aplicaCopia = useCallback(
    (clave: string, modo: ModoCopia) => {
      const hecho = copiaDe(clave, modo);

      if (!hecho || !claveActiva) return;

      /* El deshacer vuelve a ESTA semana aunque entretanto se haya cambiado de micro. */
      const destino = claveActiva;
      const antes = store.micros?.[destino];

      mutaPlan(() => hecho.plan);

      setCopiando(false);

      const nombre = opcionesCopia.find((uno) => uno.clave === clave)?.etiqueta ?? "el otro micro";

      toast.success(`Copiado de ${nombre}`, {
        description:
          `${hecho.puestas === 1 ? "1 bloque atado" : `${hecho.puestas} bloques atados`} por MD.` +
          (hecho.sinPareja > 0 ? ` ${hecho.sinPareja} sin su MD en esta semana se han quedado fuera.` : "") +
          " Repasa minutos y aspectos.",
        action: {
          label: "Deshacer",
          onClick: () =>
            setStore((actual) => {
              const lista = { ...(actual.micros ?? {}) };

              if (antes) lista[destino] = antes;
              else delete lista[destino];

              return { ...actual, micros: lista };
            }),
        },
      });
    },
    [copiaDe, claveActiva, store.micros, mutaPlan, opcionesCopia, setStore],
  );

  /* ------------------------------ TOTALES ------------------------------ */

  const entradas = useMemo(() => trabajosDelPlan(plan), [plan]);
  const totales = useMemo(() => totalesDe(entradas), [entradas]);
  /* 27/12/2026 (jueces): las tareas puestas sin minutos y sus días («jueves y viernes»). */
  const sinTiempoSemana = entradas.filter(({ trabajo }) => !(trabajo.minutos > 0));
  const sinTiempoDias = [...new Set(sinTiempoSemana.map(({ dia }) => dia))];
  const diasSinTiempo = (() => {
    const nombres = sinTiempoDias.map((dia) => DIAS.find((item) => item.key === dia)?.label.toLowerCase() ?? dia);

    return nombres.length <= 1 ? (nombres[0] ?? "") : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
  })();

  /* Con qué comparar las cargas: la media de los demás micros guardados que
     las llevan puestas. Una cifra suelta no lleva a ninguna decisión. */
  const mediaCargas = useMemo(() => {
    const otras = Object.entries(store.micros ?? {})
      /* Sólo micros con rival: la semana introductoria o sin partido no es comparable. */
      .filter(([clave, otro]) => clave !== claveActiva && Boolean(otro.rival))
      .map(([, otro]) => totalesDe(trabajosDelPlan(otro)));

    const media = (campo: "carga" | "cargaCog" | "minutos") => {
      const con = otras.filter((una) => una[campo] > 0);

      return con.length
        ? { valor: Math.round(con.reduce((suma, una) => suma + una[campo], 0) / con.length), n: con.length }
        : null;
    };

    /* 20/11/2026 (jueces, ronda 4): también los minutos, para leer los de esta semana contra los micros anteriores. */
    return { carga: media("carga"), cargaCog: media("cargaCog"), minutos: media("minutos") };
  }, [store.micros, claveActiva]);

  /* Los días que cuentan para el objetivo, y de dónde sale ese número. */
  const semana = useMemo(() => diasDeLaSemana(planVisto), [planVisto]);

  /*
  | 11/12/2026 (jueces): «60′ en 4 días: dentro de 60-67′» contaba los 15′ de
  | una tarea puesta en el día de partido, que la propia revisión pide quitar.
  | El objetivo es de días de sesión: los minutos de los días que no son de
  | entreno van aparte y se dicen en la misma línea.
  */
  const minutosFueraDeSesion = useMemo(() => {
    const dias = diasCompletos(planVisto);
    return entradas.filter(({ dia }) => dias[dia] && dias[dia].tipo !== "entreno").reduce((suma, { trabajo }) => suma + (trabajo.minutos || 0), 0);
  }, [entradas, planVisto]);

  const objetivoSemana = useMemo(
    () => objetivoDeLaSemana(totales.minutos - minutosFueraDeSesion, semana.dias, semana.origen),
    [totales.minutos, minutosFueraDeSesion, semana],
  );

  const minutosMicro = useMemo(() => minutosPorAspecto(entradas), [entradas]);

  const minutosTemporada = useMemo(() => {
    const mapa = new Map<string, number>();

    Object.values(store.micros ?? {}).forEach((otro) => {
      trabajosDelPlan(otro).forEach(({ trabajo }) => {
        /* Los minutos se reparten entre los aspectos y los lados de la
           tarea, igual que en el microciclo activo. */
        const { aspectos, lados } = trabajo;

        const parte = (trabajo.minutos || 0) / (aspectos.length * lados.length);

        aspectos.forEach((aspecto) => {
          lados.forEach((lado) => {
            const clave = claveAspecto(aspecto, lado);

            mapa.set(clave, (mapa.get(clave) ?? 0) + parte);
          });
        });
      });
    });

    return mapa;
  }, [store.micros]);

  const partidos = useMemo(() => competicion?.partidos ?? [], [competicion]);

  /*
  | De dónde salen las cifras del cruce (21/10/2026). «15 partidos» con 8
  | jornadas jugadas no se entendía: son todos los partidos de nuestras hojas
  | de ABP, también los de pretemporada y copa, y las acciones son las del
  | Castilla (atacando, las nuestras; defendiendo, las del rival contra
  | nosotros).
  */
  const baseDelCruce = useMemo(() => {
    const cuenta = (tipo: string) => partidos.filter((uno) => uno.competicion === tipo).length;
    const liga = cuenta("liga");
    const copa = cuenta("copa");
    const amistosos = cuenta("amistoso");
    const trozos = [
      liga ? `${liga} de liga` : "",
      copa ? `${copa} de copa` : "",
      amistosos ? `${amistosos} de pretemporada` : "",
    ].filter(Boolean);

    if (!partidos.length) return "Minutos de todos los microciclos planificados";

    return `Acciones del Castilla en ${partidos.length} ${partidos.length === 1 ? "partido" : "partidos"} de nuestras hojas de ABP (${trozos.join(", ")}): atacando, las nuestras; defendiendo, las del rival. Minutos de todos los microciclos planificados.`;
  }, [partidos]);

  const trabajoPrevio = useMemo(
    () =>
      construyeTrabajoPrevio(
        Object.values(store.micros ?? {}).map((otro) => ({
          rival: otro.rival,
          minutos: minutosPorAspecto(trabajosDelPlan(otro)),
        })),
        partidos,
      ),
    [store.micros, partidos],
  );

  const filas = useMemo(
    () =>
      construyeCruce({
        events: competicion?.events ?? [],
        partidos,
        minutosMicro,
        minutosTemporada,
        trabajoPrevio,
      }),
    [competicion, partidos, minutosMicro, minutosTemporada, trabajoPrevio],
  );

  const partidoDelMicro = useMemo(
    () => (plan.rival ? buscaPartido(plan.rival, partidos) : null),
    [plan.rival, partidos],
  );

  /* ------------------------------ LA SEMANA ---------------------------- */

  /*
  | Cómo se pintan los bloques.
  |
  | «Completa» de salida: la semana se comparte por pantallazo con gente que
  | no entra en la app, y con la ficha recortada no se podía saber qué se iba
  | a trabajar. «Compacta» es la de antes, para cuando lo que se está haciendo
  | es mover bloques de un día a otro y hacen falta más días a la vista.
  */
  /* «Según el día» de salida (21/10/2026): completa, salvo los días con tres
     o más tareas, que van compactos para no hacer columnas larguísimas. */
  const [vistaSemana, setVistaSemana] = useState<"auto" | "completa" | "compacta">(
    "auto",
  );

  /* ------------------------------- CRUCE ------------------------------- */

  const [filtroLado, setFiltroLado] = useState<"todos" | AbpLado>("todos");
  const [orden, setOrden] = useState<"urgencia" | "minutos" | "catalogo">(
    "urgencia",
  );

  const filasVisibles = useMemo(() => {
    const filtradas =
      filtroLado === "todos"
        ? filas
        : filas.filter((fila) => fila.lado === filtroLado);

    if (orden === "catalogo") return filtradas;

    /*
    | Por urgencia o por minutos, sólo lo que tiene algo que decir: lo que
    | ninguna hoja registra o no ha pasado ni se ha trabajado nunca se queda
    | en «Catálogo» (21/10/2026). Eran ocho filas de ceros al pie de la tabla.
    */
    const conAlgo = filtradas.filter(
      (fila) => fila.urgencia != null && (fila.stats.acciones > 0 || fila.minutosTemporada > 0),
    );

    return [...conAlgo].sort((a, b) => {
      if (orden === "minutos") {
        return b.minutosTemporada - a.minutosTemporada;
      }

      return (b.urgencia ?? -1) - (a.urgencia ?? -1);
    });
  }, [filas, filtroLado, orden]);

  const prioridades = useMemo(
    () => ordenaPorUrgencia(filas).slice(0, 5),
    [filas],
  );

  /* Acciones de banda que la hoja dejó sin zona: no caben en ninguna fila. */
  const bandaSinZona = competicion
    ? competicion.bandaSinZona.ofensivo + competicion.bandaSinZona.defensivo
    : 0;

  /* ------------------------ PARTIDO Y REVISIÓN ------------------------- */

  /*
  | Dónde cae una tarea nueva que se pide desde fuera de la rejilla (una
  | urgencia, la revisión): el primer día de sesión del microciclo. Antes era
  | siempre el lunes, que en un microciclo de domingo a miércoles no existe.
  */
  const primerDiaSesion = useMemo<DiaKey>(
    () => ordenDias.find((clave) => planVisto.dias[clave]?.tipo === "entreno") ?? ordenDias[0] ?? "L",
    [ordenDias, planVisto],
  );

  const planificaAspecto = useCallback(
    (aspecto: Trabajo["aspectos"][number], lado: AbpLado) =>
      setEditor({
        trabajo: nuevoTrabajo({ aspectos: [aspecto], lados: [lado] }),
        dia: primerDiaSesion,
        origen: null,
      }),
    [primerDiaSesion],
  );

  /*
  | 14/12/2026 (jueces, tercera vuelta, fútbol): desde la conclusión de ABP a
  | favor o en contra se llega con «?aspecto=…&lado=…» y la tarea se abre ya
  | creada en la semana (la misma función que «Crear tarea» de la revisión).
  | Se lee de la barra una sola vez, con la hoja cargada, y se quita de la
  | dirección para que recargar no la vuelva a abrir. No guarda nada: guarda el
  | editor, como siempre.
  */
  const tareaPedidaHecha = useRef(false);
  useEffect(() => {
    if (tareaPedidaHecha.current || pedidoIncrustado || cargando || status === "loading") return;
    const params = new URLSearchParams(window.location.search);
    const aspecto = params.get("aspecto") ?? "";
    const lado = params.get("lado") ?? "";
    if (!aspecto && !lado) return;
    /* Fuera del cuerpo del efecto (regla de React): en la siguiente vuelta. */
    const aviso = window.setTimeout(() => {
      tareaPedidaHecha.current = true;
      const url = new URL(window.location.href);
      for (const p of ["aspecto", "lado", "rival"]) url.searchParams.delete(p);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      const aspectoValido = ASPECTOS.find((a) => a.key === aspecto)?.key;
      const ladoValido: AbpLado | null = lado === "ofensivo" || lado === "defensivo" ? lado : null;
      if (aspectoValido && ladoValido) planificaAspecto(aspectoValido, ladoValido);
    }, 0);
    return () => window.clearTimeout(aviso);
  }, [pedidoIncrustado, cargando, status, planificaAspecto]);

  /* La jornada de la hoja RIVALES de este partido: la llave de la pizarra. */
  const jornadaRival = useMemo(
    () =>
      buscaJornada(jornadas, {
        fecha: ventana.partido ? soloDia(ventana.partido.cuando) : undefined,
        rival: ventana.partido?.rival || plan.rival,
      }),
    [jornadas, ventana.partido, plan.rival],
  );

  const enlaces = useMemo(
    () => ({
      pizarra: jornadaRival?.id ? `/abp-pizarra?rival=${encodeURIComponent(jornadaRival.id)}` : "/abp-pizarra",
      abpRival: enlaceAbpRival(ventana.partido?.rival || plan.rival),
      plan: jornadaRival ? enlacePlanDePartido(jornadaRival) : null,
    }),
    [jornadaRival, ventana.partido, plan.rival],
  );

  /*
  | 20/11/2026 (jueces, ronda 4): cada ficha dice qué carencia ataca y con qué
  | dato de la temporada (las mismas acciones que /setpieces, /setpieces_def y
  | las de banda). De sus aspectos y lados, el más urgente con 3 acciones o más.
  */
  /*
  | 05/12/2026 (jueces): «córner directo en contra 9 de 84» superaba a los 76
  | córners de /setpieces_def, que por defecto va sin pretemporada. El dato de
  | cada ficha sale ahora de la misma muestra: partidos oficiales (liga y copa).
  */
  const filasOficiales = useMemo(
    () =>
      construyeCruce({
        events: (competicion?.events ?? []).filter((event) => event.contexto.jornada.competicion !== "amistoso"),
        partidos: partidos.filter((uno) => uno.competicion !== "amistoso"),
        minutosMicro,
        minutosTemporada,
        trabajoPrevio,
      }),
    [competicion, partidos, minutosMicro, minutosTemporada, trabajoPrevio],
  );

  const datoDeTrabajo = useCallback(
    (trabajo: Trabajo): DatoTrabajo | null => {
      const filas = filasOficiales;
      const suyas = filas.filter(
        (fila) => trabajo.aspectos.includes(fila.aspecto.key) && trabajo.lados.includes(fila.lado) && fila.stats.acciones >= 3,
      );
      if (!suyas.length) return null;
      const fila = [...suyas].sort((a, b) => (b.urgencia ?? 0) - (a.urgencia ?? 0))[0];
      const { peligro, acciones, peligroPct } = fila.stats;
      /*
      | 20/11/2026 (jueces, ronda 5): «Ataca · Penaltis a favor: peligro en 4 de 4
      | (100 %)» era una fortaleza. Carencia = a favor, peligro por debajo de la
      | media de los aspectos de ese lado; en contra, por encima. Si no, «Mantiene».
      */
      /*
      | 27/11/2026 (jueces, ronda 9): la referencia es el RESTO de acciones del
      | mismo lado (sin ésta), y se dice así; y con menos de 15 casos no es ni
      | fortaleza ni carencia: «Tendencia, N casos».
      */
      /*
      | 05/12/2026 (jueces): la media del resto era la media de los porcentajes
      | sin pesar. Ahora se suman las acciones (gol u ocasión del resto entre
      | acciones del resto) y se da la base.
      */
      const resto = filas.filter((otra) => otra.lado === fila.lado && otra !== fila && otra.stats.acciones >= 3);
      const restoPeligro = resto.reduce((suma, otra) => suma + otra.stats.peligro, 0);
      const restoAcciones = resto.reduce((suma, otra) => suma + otra.stats.acciones, 0);
      const media = restoAcciones ? (restoPeligro / restoAcciones) * 100 : peligroPct;
      const carencia = fila.lado === "ofensivo" ? peligroPct < media : peligroPct > media;
      const pocos = acciones < 15;
      return {
        rotulo: pocos ? "Tendencia" : carencia ? "Ataca" : "Mantiene",
        texto: `${aspectoLabelLado(fila.aspecto, fila.lado)} ${fila.lado === "ofensivo" ? "a favor" : "en contra"}: ${
          fila.lado === "ofensivo" ? "gol u ocasión en" : "nos hacen gol u ocasión en"
        } ${peligro} de ${acciones} (${Math.round(peligroPct)} %)${pocos ? `, ${acciones} casos` : ""}${
          restoAcciones ? `; frente al ${Math.round(media)} % del resto (${restoPeligro} de ${restoAcciones})` : ""
        }. Partidos oficiales, sin pretemporada.`,
      };
    },
    [filasOficiales],
  );

  /* El día de hoy dentro del microciclo, si cae en él (resaltado y atajo en el móvil). */
  const diaDeHoy = useMemo(
    () => (hoy ? (ventana.dias.find((dia) => dia.fecha.slice(0, 10) === hoy)?.clave ?? null) : null),
    [hoy, ventana],
  );

  const puntosRevision = useMemo<PuntoRevision[]>(
    () => revisaSemana({ plan: planVisto, orden: ordenDias, objetivo: objetivoSemana, urgentes: prioridades }),
    [planVisto, ordenDias, objetivoSemana, prioridades],
  );

  /*
  | Lo que dejó el partido, cuando ya se jugó: las acciones de ESA jornada de
  | liga, no las del rival en la ida.
  */
  const lectura = useMemo(() => {
    const partido = ventana.partido;

    if (!partido?.jugado || !competicion) return null;

    const delPartido = competicion.events.filter(
      (event) => event.contexto.jornada.competicion === "liga" && event.contexto.jornada.numero === partido.jornada,
    );

    if (!delPartido.length) return null;

    return lecturaDelPartido(delPartido, minutosMicro);
  }, [ventana.partido, competicion, minutosMicro]);

  /*
  | La pieza de la semana (21/10/2026): nuestro vídeo de ABP para los
  | jugadores de esta jornada, el que sube el vigía. Si no está, no se nombra.
  */
  const [videosJugadores, setVideosJugadores] = useState<DocVideoJugadores | null>(null);

  useEffect(() => {
    let cancelado = false;

    fetch(`/api/docs?key=${encodeURIComponent(VIDEO_JUGADORES_KEY)}`, { cache: "no-store" })
      .then((respuesta) => (respuesta.ok ? respuesta.json() : null))
      .then((datos) => {
        if (!cancelado) setVideosJugadores(normalizaVideosJugadores(datos?.data));
      })
      .catch(() => {});

    return () => {
      cancelado = true;
    };
  }, []);

  const pieza = useMemo(() => {
    if (!videosJugadores || !ventana.partido) return null;

    const video = eligeVideoJugadores(videosJugadores, ventana.partido.jornada ?? null, ventana.partido.rival);

    return video ? { url: video.url, segundos: video.segundos } : null;
  }, [videosJugadores, ventana.partido]);

  /* Los días del diálogo de una tarea: los de este microciclo, con su MD. */
  const diasDialogo = useMemo(
    () =>
      ordenDias.map((clave) => {
        const info = DIAS.find((dia) => dia.key === clave);

        return {
          clave,
          rotulo: `${info?.corto ?? clave} ${etiquetasDia[clave] ? Number(etiquetasDia[clave]) : ""}`.trim(),
          detalle: planVisto.dias[clave]?.md || undefined,
        };
      }),
    [ordenDias, etiquetasDia, planVisto],
  );

  /* --------------------------- NUEVO MICROCICLO ------------------------ */

  /* 27/11/2026: con `rival`, el micro nace ya atado al próximo partido. */
  const creaMicro = useCallback((rival = "") => {
    const ultimo = micros[micros.length - 1];

    const temporada = ultimo?.temporada || "2026 - 2027";
    const numero = (ultimo?.micro ?? 0) + 1;
    const clave = claveMicro(temporada, numero);

    setStore((actual) => ({
      ...actual,
      micros: {
        ...(actual.micros ?? {}),
        [clave]: planVacio(temporada, numero, rival),
      },
    }));

    setSeleccion(clave);
  }, [micros, setStore]);

  /* El número que tendría el micro nuevo, para el botón de arriba. */
  const numeroMicroNuevo = (micros[micros.length - 1]?.micro ?? 0) + 1;

  /* ------------------------------ RENDER ------------------------------- */

  /* El partido de esta semana ya se jugó: modo «cierre de la semana» (27/11/2026). */
  const semanaCerrada = Boolean(ventana.partido?.jugado);

  const sinMicros = !cargando && !micros.length;

  /* El campo del rival sólo hace falta si la tarjeta del partido no lo dice ya (o al pedir «Más»). */
  const rivalALaVista = masAcciones || cargando || sinMicros || !ventana.partido || !plan.rival.trim();

  /* Lo que el informe de ABP necesita de esta pantalla. */
  const datosInforme: DatosDelMicro = {
    temporada: plan.temporada || microActivo?.temporada || "",
    micro: plan.micro || microActivo?.micro || 0,
    rival: plan.rival,
    partido: partidoDelMicro
      ? {
          jornada: partidoDelMicro.jornada,
          rival: partidoDelMicro.rival,
        }
      : null,
    /*
    | El partido de la semana en el calendario: jornada, hora y, si ya
    | se jugó, el resultado. Con él el informe decide si toca previa o
    | post y encuentra las acciones de ESA jornada (no las de la ida).
    */
    partidoCalendario: ventana.partido
      ? {
          jornada: ventana.partido.jornada,
          cuando: ventana.partido.cuando,
          rival: ventana.partido.rival,
          lado: ventana.partido.lado,
          golesFavor: ventana.partido.golesFavor,
          golesContra: ventana.partido.golesContra,
          jugado: ventana.partido.jugado,
        }
      : null,
    /*
    | Los días de ESTE microciclo, para que el reparto por día del
    | informe no se dibuje sobre las siete letras de la semana natural.
    */
    dias: ventana.dias.map((dia) => ({
      clave: dia.clave,
      etiqueta: dia.etiqueta,
      tipo: dia.tipo,
      fecha: dia.fecha,
    })),
    /* De dónde viene la semana: el microciclo va de partido a partido. */
    partidoAnterior: ventana.partidoAnterior
      ? {
          rival: ventana.partidoAnterior.rival,
          cuando: etiquetaDia(soloDia(ventana.partidoAnterior.cuando)),
        }
      : null,
    entradas,
    totales,
    tareas: tareasAbpDelMicro,
    filas,
    prioridades,
    /*
    | Los días de ENTRENAMIENTO de la semana: con ellos se prorratea el
    | objetivo de minutos de ABP (90-100′ en una semana de seis, y su
    | parte en las de menos; el tope de seis lo pone el propio cálculo).
    |
    | Aquí se contaban los días con `tipo === "entreno"` a pelo, y eso
    | estaba roto: **todo día nace «entreno»**, así que un plan al que
    | nadie marca los descansos declaraba siete y el objetivo salía
    | 90-100′ en todas las semanas. `diasDeLaSemana` distingue los tres
    | casos y dice de cuál viene el número, para que el informe pueda
    | contarlo en vez de dar una cifra que nadie puede comprobar.
    */
    diasEntreno: semana.dias,
    origenDias: semana.origen,
    minutosPorAspecto: [...minutosMicro.entries()].map(
      ([clave, minutos]) => ({ clave, minutos }),
    ),
    /*
    | Con qué rehacer el cruce dentro del informe (19/10/2026): el de esta
    | pantalla mete los amistosos de julio y las propuestas del boceto, y el
    | informe habla de competición y de los minutos que cuentan (`minutosAbp`).
    */
    cruce: {
      events: competicion?.events ?? [],
      partidos,
      minutosTemporada,
      trabajoPrevio,
    },
    /*
    | Lo que esta pantalla no ha podido leer (04/11/2026): el informe lo dice
    | en vez de dar ceros. Sin esto, con las hojas de ABP sin llegar, avisaba
    | de que «nuestras hojas» tenían 0 córners.
    */
    sinLeer: [
      ...(registro ? [] : ["la hoja de registro de tareas"]),
      ...(competicion ? competicion.fallos.map((hoja) => `la hoja ${hoja}`) : ["las hojas de ABP"]),
      ...(calendarioLeido ? [] : ["el calendario"]),
    ],
  };

  /* Incrustada: el micro pedido no existe, o la hoja no ha cargado. */
  const incrustadaLista = Boolean(pedidoIncrustado) && !cargando && status !== "loading";

  useEffect(() => {
    if (!incrustadaLista || microIncrustado) return;

    entrega({
      ok: false,
      clave: pedidoIncrustado,
      error: errorRegistro
        ? "No se ha podido leer la hoja de registro de tareas."
        : `No encuentro el microciclo ${pedidoIncrustado.replace("|", " · ")} en Microciclo de Balón Parado.`,
    });
  }, [incrustadaLista, microIncrustado, pedidoIncrustado, errorRegistro]);

  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />

      <main className="min-w-0 flex-1">
        <Topbar />

        {/* 17/12/2026 (estilo visual común, 2.ª vuelta): margen derecho reservado para el ⋮ flotante (tapaba la pestaña «Competición» en el móvil). */}
        <div className="mx-auto min-w-0 max-w-[1500px] py-6 pl-4 pr-12 sm:pr-[72px] md:py-8 md:pl-8">
          <AbpHeader
            area="RMCF Castilla · Balón Parado"
            title="Microciclo ABP"
            lead={
              explicativos
                ? "Qué se trabaja de ABP cada día de la semana —lado, aspecto, momento de la sesión, campo o vídeo, con qué roles y con cuánto desgaste— y si eso se está notando en el partido."
                : undefined
            }
            aside={
              <SaveState
                status={status}
                localOnly={localOnly}
                savedAt={lastSavedAt}
              />
            }
          />

          {/* ======================= AVISOS ======================= */}

          {competicion?.fallos.length ? (
            <div className="mt-5">
              <Notice tone="warn" title="Falta parte del dato de competición">
                No se han podido leer estas hojas:{" "}
                {competicion.fallos.join(", ")}. Lo que se ve abajo está
                calculado sin ellas.
              </Notice>
            </div>
          ) : null}

          {errorRegistro && (
            <div className="mt-5">
              <Notice tone="warn" title="Sin la hoja de registro de tareas">
                No se ha podido leer el registro, así que no hay lista de
                microciclos ni cargas medidas que importar. La planificación se
                puede escribir igualmente creando un microciclo a mano.
              </Notice>
            </div>
          )}

          {/* ====================== SELECTOR ======================
              Dos filas desde el 21/10/2026: qué semana (microciclo, rival y
              días) a la izquierda y qué hacer con ella a la derecha, con lo
              principal —proponerla e informarla— delante. Antes eran ocho
              piezas en una fila que se partía por cualquier sitio. */}

          <div className="mt-6 grid min-w-0 gap-3 2xl:grid-cols-[minmax(0,1fr)_auto] 2xl:items-end">
            {/*
            | 16/11/2026 (jueces): el rival salía tres veces (selector, campo y
            | tarjeta del partido). Con la tarjeta a la vista, el campo para
            | escribirlo va detrás de «Más»; y en el móvil microciclo y días
            | comparten fila, para llegar antes a la semana.
            */}
            <div
              className={`grid min-w-0 gap-3 ${
                rivalALaVista
                  ? "grid-cols-[minmax(0,1fr)_6.5rem] sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_150px]"
                  : "grid-cols-[minmax(0,1fr)_6.5rem] sm:grid-cols-[minmax(0,1fr)_150px]"
              }`}
            >
              <div className="block min-w-0">
                <span className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
                  Microciclo
                </span>

                {/*
                | 07/11/2026 (jueces): el desplegable sacaba los 21 micros de la
                | temporada; ahora el actual y sus vecinos, y «Ver todos» al
                | final. La «✓» sólo en las semanas ya jugadas con plan: los
                | micros futuros con plan guardado la llevaban como si
                | estuvieran cerrados.
                */}
                {/*
                | 17/12/2026 (estilo visual común, jueces): el <select> nativo pasa a
                | un Desplegable del kit, con la semana elegida marcada en oro; las
                | mismas opciones (vecinos, «✓» de cerrada, «(nuevo)» y «Ver todos»).
                */}
                {(() => {
                  const rotulo = (micro: (typeof microsDelSelector)[number]["micro"]) =>
                    /* La jornada junto al micro: el título dice «Jornada 9» y la lista «Micro 18». 28/11/2026: corta, como en /abp-pizarra. */
                    jornadaDeMicro.has(micro.clave)
                      ? `J${jornadaDeMicro.get(micro.clave)} · ${micro.rival ? nombreMicro(nombreCorto(micro.rival)) : "sin rival"} · M${micro.micro}`
                      : `Micro ${micro.micro} · ${micro.rival ? nombreMicro(nombreCorto(micro.rival)) : "sin rival"}`;
                  const activo = microsDelSelector.find(({ micro }) => micro.clave === claveActiva);
                  if (!micros.length)
                    return (
                      <div className="flex min-h-[38px] w-full items-center rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-white/40">Sin microciclos</div>
                    );
                  return (
                    <Desplegable
                      etiqueta="Elegir microciclo"
                      lado="izquierda"
                      ancho={320}
                      className="!flex w-full !justify-between !rounded-xl !px-3 !text-sm"
                      boton={
                        <>
                          <span className="min-w-0 truncate text-left font-medium text-white">
                            {activo ? `${rotulo(activo.micro)}${activo.cerrado ? " ✓" : ""}${activo.micro.enRegistro ? "" : " (nuevo)"}` : "Elige un microciclo"}
                          </span>
                          <ChevronDown size={14} aria-hidden className="shrink-0 text-white/50" />
                        </>
                      }
                    >
                      {(cierra) => (
                        <div className="max-h-[60vh] overflow-y-auto">
                          {microsDelSelector.map(({ micro, cerrado }) => (
                            <button
                              key={micro.clave}
                              type="button"
                              role="menuitemradio"
                              aria-checked={micro.clave === claveActiva}
                              onClick={() => {
                                setSeleccion(micro.clave);
                                cierra();
                              }}
                              className={`flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] transition hover:bg-white/[0.06] ${
                                micro.clave === claveActiva ? "bg-[#C8A96B]/15 font-semibold text-white" : "text-white/75"
                              }`}
                            >
                              <span className="min-w-0 flex-1 truncate">{rotulo(micro)}</span>
                              {cerrado ? <Pastilla color={ESTADO.bien}>jugado</Pastilla> : null}
                              {micro.enRegistro ? null : <Pastilla color={ESTADO.neutro}>nuevo</Pastilla>}
                            </button>
                          ))}
                          {microsDelSelector.length < micros.length ? (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => setTodosLosMicros(true)}
                              className="mt-1 flex min-h-[38px] w-full items-center rounded-lg border-t border-white/10 px-2.5 text-left text-[13px] text-white/65 hover:bg-white/[0.06] hover:text-white"
                            >
                              {`Ver todos (${micros.length})…`}
                            </button>
                          ) : null}
                        </div>
                      )}
                    </Desplegable>
                  );
                })()}
              </div>

              {rivalALaVista && (
              <label className="col-span-2 block min-w-0 sm:order-none sm:col-span-1 max-sm:order-last">
                <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">
                  Rival de la semana
                </span>

                <input
                  value={plan.rival}
                  onChange={(event) => cambiaRival(event.target.value)}
                  placeholder="Contra quién se juega"
                  className="w-full min-w-0 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-[#C8A96B]/50"
                />
              </label>
              )}

              {/*
                LOS DÍAS QUE SE ENTRENÓ.
                |
                | Con ellos se prorratea el objetivo de balón parado de la semana
                | (90-100′ en una de seis). En blanco se deduce del plan, que desde
                | el 21/10/2026 ya trae los descansos y el partido que dice la hoja.
              */}
              <label className="block min-w-0">
                <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">
                  Días entrenados
                </span>

                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={7}
                  value={plan.diasEntrenados ?? semana.dias}
                  onChange={(event) => cambiaDiasEntrenados(event.target.value)}
                  aria-describedby="dias-entrenados-ayuda"
                  className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/40 focus:border-[#C8A96B]/50"
                />

                <span id="dias-entrenados-ayuda" className="mt-1 block text-[10px] leading-snug text-white/40">
                  {semana.origen === "a mano"
                    ? "Fijados en el plan"
                    : semana.origen === "marcados"
                      ? `${semana.dias} de entreno + el partido`
                      : `${semana.dias} con balón parado`}
                </span>
              </label>
            </div>

            <div className="flex min-w-0 flex-wrap gap-2 2xl:justify-end 2xl:pb-[18px]">
              {/* «Proponer boceto» sale una sola vez (10/11/2026, jueces): con la semana
                  sin minutos ya lo lleva la tarjeta del partido; aquí, sólo si no. */}
              {/* 27/11/2026 (jueces): con el partido ya jugado la semana está cerrada: sin boceto. */}
              {totales.minutos > 0 && !semanaCerrada && (
                <Button
                  icon={Sparkles}
                  onClick={() => setBocetoAbierto(true)}
                  disabled={!claveActiva}
                  title="Proponer la semana entera: días, aspectos y minutos, según el próximo partido, nuestro rendimiento y el del rival"
                >
                  Proponer boceto
                </Button>
              )}

              {/* 17/12/2026 (estilo visual común, 2.ª vuelta, marketing): «Informe de la semana» pasa a la primera fila del «⋯ Más»: un solo botón principal (oro) por pantalla. */}

              {/*
              | 17/12/2026 (estilo visual común, jueces): exportar, importar, copiar,
              | crear y escribir el rival, en un solo menú «⋯» (antes «Más» abría
              | cuatro botones de texto). Nada se quita: cada uno es una fila.
              */}
              <Desplegable
                etiqueta="Más acciones del microciclo"
                boton={
                  <>
                    <MoreHorizontal size={15} aria-hidden />
                    <span className="max-sm:sr-only">Más</span>
                  </>
                }
                ancho={300}
              >
                {(cierra) => (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!claveActiva}
                      onClick={() => {
                        setInformeAbierto(true);
                        cierra();
                      }}
                      title="Ver el informe de balón parado de esta semana y mandarlo"
                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] font-semibold text-white/90 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                    >
                      <Mail size={14} aria-hidden />
                      Informe de la semana
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!claveActiva}
                      onClick={() => {
                        setExportando(true);
                        cierra();
                      }}
                      title={"Exportar sólo la planificación de la semana (imagen, WhatsApp o correo)"}
                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-white/80 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                    >
                      <Share2 size={14} aria-hidden />
                      Exportar planificación
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!tareasAbpDelMicro.length}
                      onClick={() => {
                        setImportando(true);
                        cierra();
                      }}
                      title={tareasAbpDelMicro.length ? "Traer las tareas de ABP ya registradas de este microciclo" : "Este microciclo no tiene tareas de ABP en la hoja de registro"}
                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-white/80 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                    >
                      <Download size={14} aria-hidden />
                      Importar del registro{tareasAbpDelMicro.length ? ` (${tareasAbpDelMicro.length})` : ""}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={!claveActiva || !opcionesCopia.length}
                      onClick={() => {
                        setCopiando(true);
                        cierra();
                      }}
                      title={"Traer a esta semana los bloques de otro microciclo, atados por MD"}
                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-white/80 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                    >
                      <ClipboardCopy size={14} aria-hidden />
                      Copiar de otro micro
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={false}
                      onClick={() => {
                        creaMicro();
                        cierra();
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-white/80 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                    >
                      <Plus size={14} aria-hidden />
                      Nuevo microciclo
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={false}
                      onClick={() => {
                        setMasAcciones((v) => !v);
                        cierra();
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13px] text-white/80 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-40"
                    >
                      <Pencil size={14} aria-hidden />
                      {masAcciones ? "Ocultar el rival a mano" : "Escribir el rival a mano"}
                    </button>
                  </>
                )}
              </Desplegable>
            </div>
          </div>

          {/*
          | 27/11/2026 (jueces, ronda 9): el próximo partido sin micro se dice
          | arriba y se crea con su boceto en un toque, en vez de abrir la
          | semana de un partido ya jugado como si fuera la de ahora.
          */}
          {!cargando && !pedidoIncrustado && proximoSinMicro && (
            <div className="mt-5 flex min-w-0 flex-col gap-2 rounded-2xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.07] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="min-w-0 text-[13px] leading-snug text-white/85">
                <span className="font-semibold text-white">
                  Próximo partido: J{proximoSinMicro.jornada} · {nombreMicro(proximoSinMicro.rival)}
                </span>{" "}
                · {etiquetaDia(soloDia(proximoSinMicro.cuando))}. Aún no tiene microciclo de balón parado.
              </p>
              <Button
                tone="primary"
                icon={Sparkles}
                onClick={() => {
                  creaMicro(proximoSinMicro.rival);
                  setBocetoAbierto(true);
                }}
              >
                {`Crear micro ${numeroMicroNuevo} · ${nombreMicro(proximoSinMicro.rival)} con el boceto`}
              </Button>
            </div>
          )}

          {/* =================== EL PARTIDO DE LA SEMANA =================== */}

          {!cargando && !sinMicros && (
            <PartidoDeLaSemana
              partido={ventana.partido}
              anterior={
                ventana.partidoAnterior
                  ? { rival: ventana.partidoAnterior.rival, cuando: etiquetaDia(soloDia(ventana.partidoAnterior.cuando)) }
                  : null
              }
              rival={plan.rival}
              /* 14/12/2026 (fútbol): el escudo, como en la Pizarra ABP; si el nombre del calendario no cruza, por la fila de RIVALES (ID_EQUIPO y su nombre). */
              escudo={
                escudoDe(ventana.partido?.rival || plan.rival) ??
                (jornadaRival ? (escudoDe({ ID_EQUIPO: jornadaRival.fila.ID_EQUIPO, NOMBRE_EQUIPO: jornadaRival.equipo }) ?? escudoDe(jornadaRival.equipo)) : undefined)
              }
              hoy={hoy}
              minutos={totales.minutos - minutosFueraDeSesion}
              minutosFueraDeSesion={minutosFueraDeSesion}
              mediaMinutos={mediaCargas.minutos}
              objetivo={objetivoSemana}
              porLado={totales.porLado}
              enlaces={enlaces}
              onVerPost={ventana.partido?.jugado ? () => setInformeAbierto(true) : undefined}
              onProponer={claveActiva && !semanaCerrada ? () => setBocetoAbierto(true) : undefined}
              pieza={pieza}
              /* 14/12/2026 (jueces, tercera vuelta, análisis): las tareas puestas sin minutos, junto a la barra del objetivo. */
              sinTiempo={sinTiempoSemana.length}
              onPonerMinutos={
                sinTiempoSemana.length
                  ? () => {
                      setVista("semana");
                      setEditor({ trabajo: sinTiempoSemana[0].trabajo, dia: sinTiempoSemana[0].dia, origen: sinTiempoSemana[0].dia });
                    }
                  : undefined
              }
            />
          )}

          {cargando ? (
            <div className="mt-8">
              <EsqueletoPantalla titulo="el registro de tareas y las hojas de ABP" />
            </div>
          ) : sinMicros ? (
            <div className="mt-8">
              <EmptyState
                title="Todavía no hay ningún microciclo"
                description="La lista sale de la hoja de registro de tareas. Si aún no hay nada registrado, crea uno a mano con «Nuevo microciclo»."
              />
            </div>
          ) : (
            <>
              <div className="mt-6 sm:px-2 md:px-0 lg:px-2">
                <Pestanas
                  etiqueta="Vistas del microciclo de balón parado"
                  valor={vista}
                  onCambia={setVista}
                  /* 27/12/2026 (marketing): a 390 px «Competición» salía cortada: las tres, a ancho igual. */
                  repartidas
                  opciones={[
                    { clave: "semana", label: "La semana", corto: "Semana", icono: PestanaCalendarRange },
                    { clave: "reparto", label: "Reparto", icono: PestanaPieChart },
                    { clave: "competicion", label: "Competición", icono: PestanaTrophy },
                  ]}
                />
              </div>

              {vista === "semana" && (
                <>
              {/* ===================== RESUMEN ===================== */}

              {/* Con la semana vacía no hay resumen (21/10/2026): cinco tarjetas
                  con «0′», «0′ / 0′» y «—» parecían una pantalla rota. Lo que
                  queda por hacer ya lo dice la tarjeta del partido. */}
              {/* ================ LO QUE DEJÓ EL PARTIDO ================ */}

              {lectura && ventana.partido && (
                <div className="mt-6">
                  <LecturaDelPartido
                    lectura={lectura}
                    rival={ventana.partido.rival}
                    marcador={
                      ventana.partido.golesFavor != null && ventana.partido.golesContra != null
                        ? `${ventana.partido.golesFavor}-${ventana.partido.golesContra}`
                        : null
                    }
                  />
                </div>
              )}


              {/* ====================== SEMANA ===================== */}

              <div className="mt-6">
                {/*
                | 17/12/2026 (estilo visual común, jueces): Bloque con titular de una
                | línea y la cifra; cómo se usa, las siglas y la carga, al ⓘ; el
                | selector de vista con Segmentos del kit.
                */}
                <Bloque
                  titulo="La semana"
                  /* 17/12/2026 (2.ª vuelta, análisis): sin minutos, «tareas sin minutos» ya lo dice la Pastilla de la tarjeta del partido; aquí, el día que más lleva o qué falta. */
                  frase={
                    /* 27/12/2026 (marketing): con tareas sin tiempo y el objetivo sin cubrir, el titular lleva la orden: «Faltan 60′ de balón parado: jueves y viernes tienen tarea sin tiempo». */
                    sinTiempoSemana.length > 0 && totales.minutos < objetivoSemana.minimo
                      ? `Faltan ${Math.round(objetivoSemana.minimo - totales.minutos)}′ de balón parado: ${diasSinTiempo} ${sinTiempoDias.length === 1 ? "tiene" : "tienen"} tarea sin tiempo`
                      : totales.minutos > 0
                      ? `${Math.round(totales.minutos)}′ de balón parado en ${entradas.length} ${entradas.length === 1 ? "tarea" : "tareas"} · objetivo ${objetivoSemana.minimo}-${objetivoSemana.maximo}′`
                      : entradas.length
                        ? `${entradas.length} ${entradas.length === 1 ? "tarea" : "tareas"} en la semana · objetivo ${objetivoSemana.minimo}-${objetivoSemana.maximo}′`
                        : "Semana sin tareas de balón parado"
                  }
                  info={
                    <>
                      <span className="block">
                        {vistaSemana !== "compacta"
                          ? "Cada bloque enseña todo lo que se trabaja, para que un pantallazo se entienda sin entrar en la app. Pulsa uno para editarlo y arrástralo para cambiarlo de día."
                          : "Fichas cortas, para mover bloques de día. Pulsa uno para editarlo; cada uno se puede duplicar o quitar."}
                      </span>
                      <span className="mt-1.5 block">
                        <b>En las fichas:</b> la Pastilla es el lado que se trabaja (Ofensivo, Defensivo u «Of. + def.» si son los dos) · al lado, en gris, el medio («campo» o «vídeo pre/intra/post») y «hoja» si viene del registro de tareas · borde ámbar = le falta intensidad o criterio. <b>Encima de las columnas:</b> los minutos de cada día (oro) y, en los días de sesión, la banda del objetivo de la semana repartido entre los días de entreno.
                      </span>
                      <span className="mt-1.5 block">
                        PRE y POST = vídeo antes o después del campo · INTRA = vídeo durante la tarea · Vídeo = sesión de vídeo · Ataca = la carencia de la temporada que trabaja la tarea (Mantiene, si es una fortaleza; Tendencia, con menos de 15 casos) · ✓ = aceptar el criterio de éxito propuesto.
                      </span>
                      <span className="mt-1.5 block">
                        <b>Al pie de cada día:</b> carga = minutos × intensidad (1-10) · mental = minutos × exigencia cognitiva (1-10). Más carga es más trabajo, no mejor. La barrita: oro atacando, azul defendiendo. Intensidad y exigencia de cada ficha son lo planificado.
                      </span>
                    </>
                  }
                  accion={
                    <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
                    {/* 27/12/2026 (jueces): mientras haya tareas sin minutos, el acceso a ponérselos va delante. */}
                    {sinTiempoSemana.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setEditor({ trabajo: sinTiempoSemana[0].trabajo, dia: sinTiempoSemana[0].dia, origen: sinTiempoSemana[0].dia })}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-400/10 px-3 py-1.5 text-[12.5px] font-semibold text-white/90 transition hover:bg-amber-400/20"
                      >
                        {sinTiempoSemana.length === 1 ? "Poner minutos a 1 tarea" : `Poner minutos a ${sinTiempoSemana.length} tareas`}
                      </button>
                    )}
                    <Segmentos
                      etiqueta="Cómo se ven los bloques"
                      valor={vistaSemana}
                      onCambia={setVistaSemana}
                      pequeño
                      opciones={[
                        { k: "auto" as const, t: "Según el día" },
                        { k: "completa" as const, t: "Completa" },
                        { k: "compacta" as const, t: "Compacta" },
                      ]}
                    />
                    </span>
                  }
                >
                  {/* De qué partido viene y a cuál va: en la tarjeta del partido
                      de la semana, arriba (21/10/2026). */}

                  {/* 28/11/2026 (jueces, estilo): el aviso de los días era un bloque ámbar entero antes de la semana; ahora una línea (el primero, a la vista) y el resto al abrir. */}
                  {ventana.avisos.length > 0 && (
                    <details className="mb-3 min-w-0 rounded-xl border px-3 py-1.5 text-[12px]" style={{ borderColor: "rgb(245 158 11 / .35)", background: "rgb(245 158 11 / .06)" }}>
                      <summary className="flex min-h-8 min-w-0 cursor-pointer list-none items-center gap-2">
                        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
                        <span className="min-w-0 flex-1 truncate text-white/80">{ventana.avisos[0]}</span>
                        {ventana.avisos.length > 1 ? (
                          <span className="shrink-0 font-semibold" style={{ color: "var(--rmcf-gold-ink)" }}>
                            Ver {ventana.avisos.length}
                          </span>
                        ) : (
                          <span className="shrink-0 font-semibold" style={{ color: "var(--rmcf-gold-ink)" }}>
                            Ver
                          </span>
                        )}
                      </summary>
                      <ul className="mt-1.5 space-y-1 pb-1 leading-snug text-white/75">
                        {ventana.avisos.map((aviso) => (
                          <li key={aviso}>{aviso}</li>
                        ))}
                      </ul>
                    </details>
                  )}

                  {/* 29/10/2026: las siglas de las fichas, explicadas una sola vez (desde el 17/12/2026, en el ⓘ del bloque). */}
                  {/* 30/10/2026 (expertos): plegada en «Leyenda», no un párrafo de siglas encima del tablero. */}
                  {/* 07/11/2026 (jueces): siempre a la vista y corta; las fichas ya
                      dicen «ofensivo» y «defensivo» en palabras en todos los días. */}
                  {/* 20/11/2026 (jueces, ronda 4): en el móvil iba antes del primer día y medía siete renglones: plegada en «Leyenda». */}
                  {/* 27/11/2026 (jueces, ronda 9): plegada también en el ordenador; la semana, lo primero. */}
                  {/* 14/12/2026 (jueces, tercera vuelta, marketing): las cuatro etiquetas de las fichas, a la vista en una línea; el resto, plegado. */}

                  {/*
                  | 17/12/2026 (estilo visual común, 2.ª vuelta, marketing): el gráfico del
                  | bloque, encima de las columnas: minutos de cada día (oro) con la banda
                  | del objetivo por día de sesión (el de la semana entre los días de
                  | entreno). Las mismas cuentas que el pie de cada columna.
                  */}
                  {/* 27/12/2026 (jueces, análisis y marketing): con 0′ en toda la semana el gráfico eran cajas rayadas y ceros; sale cuando hay algún minuto. */}
                  {totales.minutos > 0 && (
                  <MinutosPorDia
                    orden={ordenDias}
                    dias={planVisto.dias}
                    etiquetas={etiquetasDia}
                    banda={objetivoSemana.diasEntreno > 0 ? [objetivoSemana.minimo / objetivoSemana.diasEntreno, objetivoSemana.maximo / objetivoSemana.diasEntreno] : null}
                  />
                  )}
                  <SemanaGrid
                    dias={planVisto.dias}
                    orden={ordenDias}
                    etiquetas={etiquetasDia}
                    hoy={diaDeHoy}
                    plegarVaciosMovil
                    datoDe={datoDeTrabajo}
                    detalle={vistaSemana === "auto" ? "auto" : vistaSemana === "completa"}
                    onCambiaTipo={cambiaTipo}
                    onCambiaMd={cambiaMd}
                    onAbrir={(dia, trabajo) =>
                      setEditor({ trabajo, dia, origen: dia })
                    }
                    onAnadir={(dia) =>
                      setEditor({ trabajo: nuevoTrabajo(), dia, origen: null })
                    }
                    onMover={mueveTrabajo}
                    onDuplicar={duplicaEnDia}
                    onBorrar={quitaDesdeLaSemana}
                    /* 14/12/2026 (marketing): el criterio propuesto, con un toque y sin abrir la tarea. */
                    /* 27/12/2026 (jueces): minutos de un toque en la ficha que no los tiene. */
                    onPonMinutos={(dia, trabajo, minutos) =>
                      mutaPlan((actual) => ({
                        ...actual,
                        dias: {
                          ...actual.dias,
                          [dia]: {
                            ...actual.dias[dia],
                            trabajos: actual.dias[dia].trabajos.map((item) => (item.id === trabajo.id ? { ...item, minutos } : item)),
                          },
                        },
                      }))
                    }
                    onAceptaCriterio={(dia, trabajo, criterio) =>
                      mutaPlan((actual) => ({
                        ...actual,
                        dias: {
                          ...actual.dias,
                          [dia]: {
                            ...actual.dias[dia],
                            trabajos: actual.dias[dia].trabajos.map((item) => (item.id === trabajo.id ? { ...item, objetivo: criterio } : item)),
                          },
                        },
                      }))
                    }
                  />
                </Bloque>
              </div>

              {/* 17/11/2026 (jueces, ronda 20): la semana y su carga primero; la revisión y la carga, debajo. */}
              {/* ======================= REVISIÓN ======================= */}

              <div className="mt-6">
                <RevisionSemana
                  puntos={puntosRevision}
                  cerrada={semanaCerrada}
                  onAbrir={(dia, trabajo) => setEditor({ trabajo, dia, origen: dia })}
                  onPlanificar={(falta) => planificaAspecto(falta.aspecto, falta.lado)}
                />
              </div>

              {totales.minutos > 0 && (
              <details className="mt-6 rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2 sm:px-4">
                {/* 29/10/2026: titular con el dato, no un rótulo diminuto en mayúsculas. */}
                <summary className="cursor-pointer select-none text-sm font-semibold text-white/80">
                  {/* «días con balón parado», que no son los «Días entrenados» de arriba: el
                      jueves de descanso con tareas contaba aquí y no allí (07/11/2026). */}
                  Carga: {Math.round(totales.minutos)}′ en {totales.diasConAbp} {totales.diasConAbp === 1 ? "día con balón parado" : "días con balón parado"}
                  <span className="ml-2 text-[11px] font-normal text-white/40">· carga y minutos de la semana</span>
                </summary>
                <div className="mt-3">
                {/* Dos por fila en el móvil: cinco tarjetas apiladas eran una
                    pantalla entera antes de llegar a la semana. */}
                <div className="grid min-w-0 grid-cols-2 gap-3 lg:auto-cols-fr lg:grid-flow-col">
                  <StatCard
                    label="Minutos de ABP"
                    value={fmtMin(totales.minutos)}
                    hint={`${totales.trabajos} trabajo${totales.trabajos === 1 ? "" : "s"} · ${totales.diasConAbp} día${totales.diasConAbp === 1 ? "" : "s"}`}
                    accent="var(--rmcf-gold-ink)"
                  />

                  {/* El reparto ofensivo/defensivo ya va en la tarjeta del
                      partido, justo encima: aquí se repetía. */}
                  {totales.carga > 0 && (
                    <StatCard
                      label="Carga condicional"
                      value={Math.round(totales.carga)}
                      hint={`tiempo × intensidad (más carga = más trabajo, no mejor)${mediaCargas.carga ? ` · media de ${mediaCargas.carga.n} micros: ${mediaCargas.carga.valor}` : ""}`}
                      accent={chipInk("#FBBF24")}
                    />
                  )}

                  {totales.cargaCog > 0 && (
                    <StatCard
                      label="Carga cognitiva"
                      value={Math.round(totales.cargaCog)}
                      hint={`tiempo × exigencia${mediaCargas.cargaCog ? ` · media de ${mediaCargas.cargaCog.n} micros: ${mediaCargas.cargaCog.valor}` : ""}`}
                      accent={chipInk("#8B5CF6")}
                    />
                  )}

                  <StatCard
                    label="Campo / Vídeo"
                    value={`${fmtMin(totales.minutosCampo)} / ${fmtMin(totales.minutosVideo)}`}
                    hint={
                      totales.minutosVideo
                        ? `${Math.round((totales.minutosVideo / totales.minutos) * 100)} % en sala`
                        : "todo en campo"
                    }
                  />
                </div>
                </div>
              </details>
              )}

                </>
              )}

              {vista === "reparto" && (
                <>
              {/* ====================== REPARTO ==================== */}

              <div className="mt-6 grid gap-5 lg:grid-cols-3">
                <Panel title="Por lado" icon={Target}>
                  <Reparto
                    total={totales.minutos}
                    filas={LADOS.map((lado) => ({
                      label: lado.label,
                      valor: totales.porLado[lado.key],
                      color: lado.color,
                    }))}
                  />
                </Panel>

                <Panel title="Por momento de la sesión" icon={Dumbbell}>
                  <Reparto
                    total={totales.minutos}
                    filas={MOMENTOS.map((momento) => ({
                      label: momento.label,
                      valor: totales.porMomento[momento.key],
                      color: "#C8A96B",
                    }))}
                  />
                </Panel>

                <Panel
                  title="Por rol"
                  subtitle="Un trabajo puede sumar en varios"
                  icon={Brain}
                >
                  <Reparto
                    total={0}
                    filas={ROLES.map((rol) => ({
                      label: rol.label,
                      valor: totales.porRol[rol.key],
                      color: "#5E7FB8",
                    }))}
                  />
                </Panel>
              </div>

                </>
              )}

              {vista === "competicion" && (
                <>
              {/* ==================== PRIORIDADES ================== */}

              <div className="mt-6">
                <Panel
                  title="Lo más urgente ahora mismo"
                  subtitle="Lo que más daño nos hace (peligro y goles), lo que peor nos sale frente a los suyos y lo menos trabajado"
                  icon={Flame}
                >
                  {prioridades.length ? (
                    <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
                      {prioridades.map((fila) => {
                        const color = colorUrgencia(fila.urgencia ?? 0);

                        return (
                          <button
                            key={`${fila.aspecto.key}-${fila.lado}`}
                            type="button"
                            onClick={() => planificaAspecto(fila.aspecto.key, fila.lado)}
                            aria-label={`Planificar ${aspectoLabelLado(fila.aspecto, fila.lado)} ${LADO_LABEL[fila.lado].toLowerCase()}`}
                            className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-left transition hover:border-white/25 hover:bg-white/[0.06]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide"
                                style={{
                                  backgroundColor: `${LADO_COLOR[fila.lado]}1F`,
                                  color: chipInk(LADO_COLOR[fila.lado]),
                                }}
                              >
                                {LADO_LABEL[fila.lado]}
                              </span>

                              <span
                                className="text-sm font-semibold tabular-nums"
                                style={{ color: chipInk(color) }}
                              >
                                {Math.round(fila.urgencia ?? 0)}
                              </span>
                            </div>

                            <p className="mt-1.5 truncate text-[13px] font-medium text-white">
                              {aspectoLabelLado(fila.aspecto, fila.lado)}
                            </p>

                            <p className="mt-0.5 text-[10.5px] tabular-nums text-white/40">
                              {fila.stats.acciones} {fila.stats.acciones === 1 ? "acción" : "acciones"}
                              {fila.stats.remates
                                ? ` · ${fila.stats.remates} ${fila.stats.remates === 1 ? "remate" : "remates"}`
                                : ""}
                              {fila.stats.goles
                                ? ` · ${fila.stats.goles} ${fila.stats.goles === 1 ? "gol" : "goles"} ${fila.lado === "defensivo" ? "en contra" : "a favor"}`
                                : ""}
                              {" · "}
                              {fila.minutosTemporada ? fmtMin(fila.minutosTemporada) : "sin trabajar"}
                            </p>

                            <p
                              className="mt-1.5 text-[10px] uppercase tracking-wide text-white/40"
                              title={formulaUrgencia(fila)}
                            >
                              Urgencia {etiquetaUrgencia(fila.urgencia ?? 0).toLowerCase()} ·
                              planificar
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <EmptyState
                      title="Sin datos de competición"
                      description="Las hojas de ABP no han devuelto acciones, así que no se puede ordenar nada por urgencia."
                    />
                  )}
                </Panel>
              </div>

              {/* ======================= CRUCE ===================== */}

              <div className="mt-6">
                <Panel
                  title="Cruce con la competición"
                  subtitle={baseDelCruce}
                  icon={TriangleAlert}
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      {/* 17/12/2026 (estilo visual común): filtros con Segmentos del kit. */}
                      <Segmentos
                        etiqueta="Lado"
                        valor={filtroLado}
                        onCambia={setFiltroLado}
                        pequeño
                        opciones={[
                          { k: "todos" as const, t: "Todo" },
                          { k: "ofensivo" as const, t: "Ofensivo" },
                          { k: "defensivo" as const, t: "Defensivo" },
                        ]}
                      />

                      <Segmentos
                        etiqueta="Orden"
                        valor={orden}
                        onCambia={setOrden}
                        pequeño
                        opciones={[
                          { k: "urgencia" as const, t: "Urgencia" },
                          { k: "minutos" as const, t: "Minutos" },
                          { k: "catalogo" as const, t: "Catálogo" },
                        ]}
                      />
                    </div>
                  }
                  bodyClassName="p-0"
                >
                  <CruceTabla filas={filasVisibles} />

                  {/* Cómo se calcula cada columna es método: sólo con los
                      textos explicativos (21/10/2026). */}
                  {explicativos && (
                  <div className="space-y-1.5 border-t border-white/10 px-4 py-3 sm:px-5">
                    <p className="text-[10.5px] leading-relaxed text-white/35">
                      <span className="text-white/55">Urgencia</span> pesa el
                      daño (50 %: defendiendo, las acciones con peligro que nos
                      hacen, y cada gol tres veces; atacando, el peligro que nos
                      falta por las veces que ocurre), lo mal que sale la jugada
                      comparada con las de su familia (30 %) y lo poco que se ha
                      trabajado (20 %). Un aspecto con goles en contra nunca baja
                      de alta ni del tercer puesto. Un saque de banda no se juzga con la vara
                      de un córner: la referencia de cada aspecto es la media de
                      su propia familia, y aparece junto al peligro. Los dos
                      últimos ingredientes se ponderan por la muestra, así que un
                      aspecto que nunca ocurre no puede salir urgente.
                    </p>

                    <p className="text-[10.5px] leading-relaxed text-white/35">
                      <span className="text-white/55">Transferencia</span>{" "}
                      compara los partidos precedidos de trabajo de ese aspecto
                      con los que no lo tuvieron, enlazando cada microciclo con
                      su partido por el rival. Sólo cuentan las semanas que
                      están planificadas aquí.
                    </p>

                    <p className="text-[10.5px] leading-relaxed text-white/35">
                      Las hojas no separan el córner directo del jugado en corto:
                      esa división se lee del{" "}
                      <span className="text-white/55">tipo de envío</span> (corto =
                      indirecto). Y no registran saque de medio, reinicio de
                      portería ni libre indirecto dentro del área, así que ahí no
                      hay nada que cruzar todavía.
                    </p>

                    {bandaSinZona > 0 && (
                      <p className="text-[10.5px] leading-relaxed text-amber-300/60">
                        {bandaSinZona} saque{bandaSinZona === 1 ? "" : "s"} de
                        banda sin zona anotada en la hoja: no entra
                        {bandaSinZona === 1 ? "" : "n"} en Z1, Z2 ni Z3, así que
                        queda{bandaSinZona === 1 ? "" : "n"} fuera de este
                        reparto.
                      </p>
                    )}
                  </div>
                  )}
                </Panel>
              </div>
                </>
              )}
            </>
          )}
        </div>
      </main>

      {/* ======================== DIÁLOGOS ======================== */}

      {editor && (
        <TrabajoDialog
          trabajo={editor.trabajo}
          dia={editor.dia}
          dias={diasDialogo}
          nuevo={editor.origen === null}
          onGuardar={(trabajo, destino) => {
            guardaTrabajo(trabajo, destino, editor.origen);
            setEditor(null);
          }}
          onBorrar={
            editor.origen
              ? () => {
                  /* Por el mismo camino que la tarjeta de la semana, con su
                     «Deshacer» (19/10/2026): el plan se guarda solo y un toque
                     de más en «Quitar» perdía el bloque. */
                  quitaDesdeLaSemana(editor.origen as DiaKey, editor.trabajo);
                  setEditor(null);
                }
              : undefined
          }
          onCerrar={() => setEditor(null)}
        />
      )}

      {bocetoAbierto && (
        <BocetoDialog
          filas={filas}
          plan={planVisto}
          events={competicion?.events ?? []}
          tareasDelMicro={tareasDelMicro}
          rivalDelMicro={microActivo?.rival ?? plan.rival}
          micro={{
            temporada: plan.temporada || microActivo?.temporada || "",
            numero: plan.micro || microActivo?.micro || 0,
          }}
          onAplicar={aplicaBoceto}
          onCerrar={() => setBocetoAbierto(false)}
        />
      )}

      {exportando && (
        <ExportarPlanificacion
          dias={planificacion(planVisto, ventana.dias.filter((dia, i, todos) => todos.findIndex((otro) => otro.clave === dia.clave) === i))}
          micro={plan.micro || microActivo?.micro || 0}
          rival={plan.rival || microActivo?.rival || ""}
          onCerrar={() => setExportando(false)}
        />
      )}

      {copiando && (
        <CopiarMicro
          destino={`Micro ${plan.micro || microActivo?.micro || ""}${plan.rival ? ` · ${plan.rival}` : ""}`}
          opciones={opcionesCopia}
          trabajosDestino={entradas.length}
          previa={copiaDe}
          onCopiar={aplicaCopia}
          onCerrar={() => setCopiando(false)}
        />
      )}

      {importando && (
        <ImportarRegistro
          tareas={tareasAbpDelMicro}
          yaImportadas={yaImportadas}
          onImportar={importa}
          onCerrar={() => setImportando(false)}
        />
      )}

      {incrustadaLista && microIncrustado && (
        <InformeMicroDialog datos={datosInforme} onClose={() => undefined} incrustado={{ modo: modoIncrustado, alListo: entrega }} />
      )}

      {informeAbierto && (
        <InformeMicroDialog
          datos={datosInforme}
          onClose={() => setInformeAbierto(false)}
        />
      )}
    </div>
  );
}

/*
| MINUTOS POR DÍA (17/12/2026, estilo visual común, 2.ª vuelta, marketing: «falta
| el gráfico por bloque: barras de minutos por día con la raya del objetivo»).
| Una barra por día de la ventana (oro, sus minutos de balón parado), y en los
| días de sesión la banda del objetivo de la semana repartido entre los días de
| entreno. Descanso y partido, en gris y sin banda. Sólo presentación.
*/
function MinutosPorDia({
  orden,
  dias,
  etiquetas,
  banda,
}: {
  orden: DiaKey[];
  dias: Partial<Record<DiaKey, PlanDia>>;
  etiquetas: Partial<Record<DiaKey, string>>;
  banda: [number, number] | null;
}) {
  const filas = orden.map((dia) => {
    const plan = dias[dia];
    const minutos = (plan?.trabajos ?? []).reduce((t, x) => t + (x.minutos || 0), 0);
    return { dia, minutos, tipo: plan?.tipo ?? "entreno", corto: DIAS.find((d) => d.key === dia)?.corto ?? dia, num: etiquetas[dia] ?? "" };
  });
  if (!filas.length) return null;
  const tope = Math.max(...filas.map((f) => f.minutos), banda ? banda[1] : 0, 1) * 1.15;
  const alto = (v: number) => `${Math.min(100, (v / tope) * 100)}%`;
  return (
    <figure className="mb-4 min-w-0" aria-label="Minutos de balón parado por día, con la banda del objetivo">
      <div className="relative flex h-24 items-end gap-1.5 sm:gap-3">
        {filas.map((f) => {
          const sesion = f.tipo === "entreno";
          return (
            <div key={f.dia} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${f.corto} ${f.num}: ${f.minutos}′${sesion && banda ? ` · objetivo del día ${Math.round(banda[0])}-${Math.round(banda[1])}′` : sesion ? "" : f.tipo === "partido" ? " · partido" : " · descanso"}`}>
              {sesion && banda ? (
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-0 rounded-sm border-y border-dashed"
                  style={{ bottom: alto(banda[0]), height: `calc(${alto(banda[1])} - ${alto(banda[0])})`, borderColor: "rgb(var(--rmcf-ink-rgb) / .45)", background: "rgb(var(--rmcf-ink-rgb) / .05)" }}
                />
              ) : null}
              <span className="relative mb-0.5 font-mono text-[11px] tabular-nums text-white/70">{f.minutos ? `${f.minutos}′` : sesion ? "0′" : ""}</span>
              <span
                className="relative w-full max-w-[44px] rounded-t-[4px]"
                style={{ height: f.minutos ? alto(f.minutos) : 2, background: sesion ? "#C8A96B" : "rgb(var(--rmcf-ink-rgb) / .18)" }}
              />
            </div>
          );
        })}
      </div>
      <figcaption className="mt-1 flex gap-1.5 sm:gap-3">
        {filas.map((f) => (
          <span key={f.dia} className={`min-w-0 flex-1 truncate text-center font-mono text-[10px] uppercase tracking-wide ${f.tipo === "entreno" ? "text-white/60" : "text-white/35"}`}>
            {f.corto}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

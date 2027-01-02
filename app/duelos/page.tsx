"use client";
import { useFuentesAlDia } from "@/components/ui/PendienteFuente";
import { NOMBRE_FUENTE_DATOS, type FuenteDatos } from "@/lib/fuentes-al-dia";

/**
 * Duelos (06/10/2026): nuestro once contra el once probable del rival.
 *
 * - **Nuestro once** se propone solo con los minutos de Wyscout (el mismo
 *   motor que el once de DATA, `proponeOnce`, en 4-2-3-1) y se cambia hueco a
 *   hueco.
 * - **El suyo** sale de Plantillas rivales: el once probable marcado allí; si
 *   nadie lo ha marcado, su último once de BeSoccer; y si tampoco hay, los de
 *   más minutos. También se cambia hueco a hueco.
 * - Lo que se cambia a mano se guarda por rival (`duelos:<rival>`), y el once
 *   marcado en Plantillas **no se toca** desde aquí.
 *
 * El modelo —qué duelos, con qué métricas y cómo se decide la ventaja— vive
 * en `lib/duelos.ts`.
 */

import { Antetitulo } from "@/components/ui/Migas";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useCallback, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronDown, ChevronUp, CircleDot, MoreHorizontal, RotateCcw, Swords } from "lucide-react";
import { Desplegable, ESTADO, InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";

import { AccesosDelRival } from "@/components/rivals/AccesosDelRival";
import { EsqueletoPantalla } from "@/components/ui/estados";
import { Explicativo, useTextosEntrenar } from "@/components/ui/textos-analisis";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { MEJOR, ORO, PEOR, tinta, useEscudos } from "@/components/data/graficas";
import { useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { usePlayers } from "@/hooks/usePlayers";
import { useOrdenRivales } from "@/hooks/useOrdenRivales";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { cargaCalendario } from "@/hooks/useCalendario";
import { traeJson } from "@/lib/hojaCsv";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { claveDeHoy } from "@/lib/rivals/orden-calendario";
import { slugClave } from "@/lib/rivals/media";
import { normalizarOnce, rivalOnceKey } from "@/lib/rivals/once";
import { findInforme, type InformeDoc } from "@/lib/rivals/informe";
import { PUESTOS } from "@/lib/data-analisis/individual";
import { HUECOS } from "@/lib/data-analisis/once";
import type { FilaJugador, FilaPartido } from "@/lib/data-analisis/leer";
import { posesionesDe } from "@/lib/comparativa-posesion";
import { aObjetos, DOCS_OPTA, traeOpta } from "@/lib/opta";
import { planoDeExtremos, regateDelDuelo, type RegateDelDuelo } from "@/lib/duelos-regate";
import { PlanoRegate, ROJO_ALERTA } from "@/components/duelos/plano-regate";
import { CarrilExtremo } from "@/components/duelos/carril-extremo";
import { NueveQueBaja } from "@/components/duelos/nueve-que-baja";
import { PaseProfundidad } from "@/components/duelos/pase-profundidad";
import { SegundaJugada } from "@/components/duelos/segunda-jugada";
import { ConSinSociedad } from "@/components/duelos/con-sin-sociedad";
import { PlanoCentrales } from "@/components/duelos/plano-centrales";
import { AreaAArea } from "@/components/duelos/area-a-area";
import { COLOR_PIE, ChapaPierna, PiernaRemates, useRematesPie } from "@/components/duelos/su-pierna";
import { encajeEnBanda, ladoDelHueco, pieDe } from "@/lib/duelos-pierna";
import { areaAAreaDelDuelo } from "@/lib/duelos-area-a-area";
import { FacetasDelExtremo } from "@/components/duelos/facetas-extremo";
import { SeParece } from "@/components/duelos/se-parece-a";
import { centralesDelDuelo, type PlanoCentrales as PlanoDeCentrales } from "@/lib/duelos-centrales";
import { lecturaDelAjuste, robadoresDelOnce, rotuloZona, UMBRAL_ROBADOR, type RoboJugador } from "@/lib/duelos-robador";
import { baseSuyaDe, dibujoDeWyscout, huecosDeBloques, onceProbableDelRival, puestoDelSuyo, nuestrosDe, onceNuestroDe, onceSuyoDe, separaSinPareja, sinChoqueDeNombres, suyosDe } from "@/lib/duelos-onces";
import { useRivalPerfiles } from "@/hooks/useRivalPerfiles";
import { dibujoDeCampo, type BloqueOnce } from "@/lib/rivals/campograma-motor";
import { fuenteUltimoOnce, huecosDelUltimoOnce } from "@/lib/tactics/ultimoOnce";
import { huecosDeLaPizarra } from "@/lib/tactics/huecosDeLaPizarra";
import { leeTableroDeOnces, type TableroDeOnces } from "@/lib/tactics/onceDeLaPizarra";
import { nombrePuesto, puestoDelHueco, puestoEnPalabras } from "@/lib/posiciones";
import type { RatingsSeason } from "@/lib/ratings/types";
import {
  DUELOS_VACIO,
  fraseMomentos,
  fraseRecuentoPartes,
  HUECO_VACIO,
  UMBRAL_DUELO,
  ZONAS,
  consignaDelDuelo,
  ordenCortaDelDuelo,
  pesoDelDuelo,
  sentidoDeLaConsigna,
  ROTULO_HUECO,
  mideDuelos,
  normalizaDuelos,
  rotuloColumna,
  referenciasPorPuesto,
  type DuelosDoc,
  type JugadorDuelo,
  type ResultadoDuelo,
  type Veredicto,
} from "@/lib/duelos";

type Fila = Record<string, unknown>;
type PartidoCal = { jornada?: number; cuando: string; local: string; visitante: string };

const texto = (v: unknown) => String(v ?? "").trim();

const COLOR: Record<Veredicto, string> = {
  ventaja: MEJOR,
  desventaja: PEOR,
  parejo: "#C8A96B",
  /* Gris en hexadecimal: se le pega el alfa («${color}22») y un rgba() con
     sufijo no es color; además el blanco no se veía en modo día (19/10/2026). */
  "sin-datos": "#94A3B8",
};

/* Para TEXTO (19/10/2026): el oro claro de las líneas del campo, sobre la
   tarjeta clara del modo día, se quedaba en 2:1. El texto va con el oro del
   tema (`ORO`, que oscurece en modo día); las líneas y los fondos con alfa
   siguen con el hexadecimal. */
/* El campo es verde oscuro en los dos modos: sus fichas y nombres van con el oro claro fijo (en modo día el del tema oscurecía y no se leía). */
const ORO_CAMPO = "#C8A96B";

const textoDe = (color: string) => (color === "#C8A96B" ? ORO : color);

/* «+25» y «−62», siempre con el menos tipográfico (16/11/2026, jueces: salían «-62» y «−62»). */
/** La orden en una línea, sin la métrica, la tarea ni el objetivo (para arriba). */
/* La orden corta sale de lib/duelos.ts (17/12/2026): la misma que el Plan. */
const ordenCorta = ordenCortaDelDuelo;

/** La consigna en tres renglones: qué le decimos, la tarea y el objetivo (16/11/2026, ronda 17). */
function ConsignaPartida({ c }: { c: string }) {
  /* 13/12/2026: «Qué entrenamos», sólo con el interruptor de Ajustes encendido. */
  const verEntrenar = useTextosEntrenar();
  const [que, resto = ""] = c.split(" Tarea: ");
  const [tarea, objetivo] = resto ? resto.split(" Objetivo: ") : ["", c.split(" Objetivo: ")[1] ?? ""];
  const queLimpio = que.split(" Objetivo: ")[0];
  return (
    <span className="block space-y-0.5 text-[13px] leading-snug text-white/85">
      <span className="block"><b style={{ color: ORO }}>Qué le decimos:</b> {queLimpio}</span>
      {/* «Qué entrenamos» (16/11/2026, ronda 18, fútbol): la tarea de 1 contra 1 que mide esa acción. */}
      {tarea && verEntrenar && <span className="block"><b className="text-white/90">Qué entrenamos:</b> {tarea.replace(/\.$/, "")}.</span>}
      {objetivo && <span className="block"><b className="text-white/90">Objetivo:</b> {objetivo} <span className="text-white/55">({/\bP\d/.test(objetivo) ? "percentil contra su puesto, " : ""}Wyscout)</span></span>}
    </span>
  );
}

const firmaN = (v: number | null | undefined) => (v == null ? "" : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`);

/* El rótulo corto de cada hueco del 4-2-3-1, el de la pizarra: Pol en la mediapunta es «MP», no «BAN». */
const CORTO_HUECO: Record<string, string> = { por: "POR", "lat-d": "LD", "cen-d": "DFC", "cen-i": "DFC", "lat-i": "LI", "piv-d": "MC", "piv-i": "MC", "ban-d": "ED", media: "MP", "ban-i": "EI", del: "DC", "cen-c": "DFC", "del-2": "DC" };


const ROTULO: Record<Veredicto, string> = {
  ventaja: "Ventaja",
  desventaja: "Desventaja",
  parejo: "Parejo",
  "sin-datos": "Sin datos",
};

/** Por debajo de estos minutos un percentil sale de muy pocos partidos. */
const MINUTOS_MUESTRA = 450;

const apellido = (nombre: string) => {
  const t = nombre.trim().split(/\s+/);
  return t.length > 1 ? t.slice(1).join(" ") : nombre;
};

/** Con la inicial del nombre cuando el apellido se repite en el once (J. Martínez, S. Martínez). */
const apellidoDe = (j: JugadorDuelo): string => j.corto ?? apellido(j.nombre);

/** «Joan 1085′ y Mario Rivas 1027′ frente a Juárez 472′ (Wyscout)» (14/12/2026, 3.ª vuelta, fútbol). */
const minutajeDe = (d: ResultadoDuelo) =>
  `${d.nuestros.map((j) => `${apellidoDe(j)} ${j.minutos}′`).join(" y ")} frente a ${d.suyos.map((j) => `${apellidoDe(j)} ${j.minutos}′`).join(" y ")} (Wyscout)`;

/*
| Por qué un duelo no tiene lectura (14/12/2026, 3.ª vuelta, fútbol): decía
| «minutos insuficientes» de Gorostidi, con 1034′. Si alguien no tiene fila
| de Wyscout o no llega a 90′, se dice quién; si no, es que ningún
| enfrentamiento de ese cruce tiene dato en los dos lados.
*/
const motivoSinLectura = (d: ResultadoDuelo) => {
  const sin = [...d.nuestros, ...d.suyos, ...(d.sinMinutos ?? [])].filter((j, i, l) => (!j.wyscout || j.minutos < 90) && l.indexOf(j) === i);
  if (sin.length) return `${sin.map(apellidoDe).join(" y ")}, sin 90′ en Wyscout esta temporada`;
  return "ningún enfrentamiento de ese cruce tiene dato de los dos";
};

/** Su ficha (16/11/2026, ronda 18): el nuestro en /individual; el suyo, sus cortes en Scout individual con el rival puesto. */
const fichaDe = (j: JugadorDuelo, nuestro: boolean, equipo: string) =>
  nuestro
    ? `/individual?nombre=${encodeURIComponent(j.nombre)}`
    : `/scout-rival-individual?equipo=${encodeURIComponent(equipo)}&jugador=${encodeURIComponent(j.nombre)}`;

/** «RCB» → «central derecho». Lo que no se sabe traducir se deja como viene; vacío, vacío. */
const ROL_NUMERO: Record<string, string> = {
  "1": "portero",
  "2": "lateral derecho",
  "3": "lateral izquierdo",
  "4": "central",
  "5": "central",
  "6": "mediocentro defensivo",
  "7": "extremo derecho",
  "8": "interior",
  "9": "delantero centro",
  "10": "mediapunta",
  "11": "extremo izquierdo",
};

const puestoLegible = (sigla: string) => {
  const primera = sigla.split(",")[0]?.trim() ?? "";

  /* El número de rol de la hoja («6») se traduce; si no se sabe, no se pinta (24/10/2026). */
  if (/^\d+$/.test(primera)) return ROL_NUMERO[primera] ?? "";

  /* «CENTRAL» de la hoja sale como los demás, en minúscula (07/11/2026). */
  return puestoEnPalabras(primera) || nombrePuesto(primera).toLowerCase();
};

/** El puesto natural: el de la hoja (el mismo de Plantillas rivales) y, sin él, el de Wyscout (07/11/2026). */
const puestoNatural = (j: JugadorDuelo) => j.puestoHoja || puestoLegible(j.posicion);

/*
| El puesto que se enseña (16/11/2026, fútbol): el del hueco en que le pone el
| once (lib/posiciones.ts). Jorquera, «DC» en su plantilla y LWF en Wyscout,
| salía «delantero» en el duelo «su extremo izquierdo». Fuera del once, el natural.
*/
/*
| `puestos`: clave → puesto ya dicho (lo calcula la pantalla con `puestoDelOnce`):
| los suyos con `puestoDelRival` de la capa común (el mismo texto de /rivals y
| del Scout colectivo), los nuestros con el hueco del 4-2-3-1.
*/
const puestoVisible = (j: JugadorDuelo, puestos?: Map<string, string>) => puestos?.get(j.clave) || puestoNatural(j);

/** El nuestro: el del hueco y, fuera de su sitio, también el de origen (16/11/2026). */
function puestoNuestroEnHueco(j: JugadorDuelo, hueco: string) {
  const enOnce = puestoDelHueco(hueco);
  const natural = puestoNatural(j);
  if (!enOnce) return natural;
  return natural && familiaPuesto(natural) && familiaPuesto(natural) !== familiaPuesto(enOnce) ? `${enOnce} en el once (${natural} de origen)` : enOnce;
}

/** La familia de un puesto dicho en palabras, para saber si alguien juega fuera de su sitio. */
function familiaPuesto(puesto: string): string {
  const p = puesto.toLowerCase();
  if (/portero/.test(p)) return "por";
  if (/lateral|carrilero/.test(p)) return "lat";
  if (/central/.test(p)) return "cen";
  if (/media ?punta|segundo delantero/.test(p)) return "mp";
  if (/pivote|mediocentro|medio centro|interior|medio/.test(p)) return "med";
  if (/extremo|banda/.test(p)) return "ext";
  if (/delantero|punta/.test(p)) return "del";
  return "";
}

/* A 390 px las fichas del campo se pisaban (16/11/2026): por debajo de 640 px, sólo el número y el nombre al tocar. */
const ESTRECHO = "(max-width: 639px)";
const suscribeEstrecho = (avisa: () => void) => {
  const m = window.matchMedia(ESTRECHO);
  m.addEventListener("change", avisa);
  return () => m.removeEventListener("change", avisa);
};
const esEstrecho = () => window.matchMedia(ESTRECHO).matches;
const anchoServidor = () => false;

async function leeDoc<T>(key: string): Promise<T | null> {
  try {
    const r = await fetch(`/api/docs?key=${encodeURIComponent(key)}`, { cache: "no-store" });
    const j = (await r.json()) as { data?: T | null };
    return j?.data ?? null;
  } catch {
    return null;
  }
}

function Foto({ src, nombre, size = 32, borde }: { src?: string; nombre: string; size?: number; borde?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- fotos propias y de BeSoccer, ya recortadas
    <img
      src={src}
      alt={nombre}
      width={size}
      height={size}
      className="shrink-0 rounded-full bg-white/5 object-cover object-top"
      style={{ width: size, height: size, boxShadow: borde ? `0 0 0 2px ${borde}` : undefined }}
    />
  ) : (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-white/50"
      style={{ width: size, height: size, boxShadow: borde ? `0 0 0 2px ${borde}` : undefined }}
    >
      {nombre.slice(0, 1)}
    </span>
  );
}

/* El `?equipo=` de la URL, como en el microciclo ABP: sin `Suspense` y con la
   instantánea de servidor vacía, para no desajustar la hidratación. */
const leeEquipoEnlazado = () => new URLSearchParams(window.location.search).get("equipo") ?? "";

const sinEquipoEnlazado = () => "";

const leeJugadorEnlazado = () => new URLSearchParams(window.location.search).get("jugador") ?? "";

/* `?duelo=del-cen` (27/11/2026): abre las tarjetas con ese duelo elegido. */
const leeDueloEnlazado = () => new URLSearchParams(window.location.search).get("duelo") ?? "";

const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

function seSabraAlLlegar(avisa: () => void) {
  const aviso = setTimeout(avisa, 0);

  return () => clearTimeout(aviso);
}

export default function DuelosPage() {
  /* 13/12/2026: «Qué entrenamos», sólo con el interruptor de Ajustes encendido. */
  const verEntrenar = useTextosEntrenar();
  const { players } = usePlayers();
  const escudoDe = useEscudos();
  /* 30/11/2026 (Escudo · Nombre · Ambos): en «Nombre», el selector de rival va sin escudo. */
  const [modoEquipo] = useModoEquipo();

  const [jugadores, setJugadores] = useState<FilaJugador[] | null>(null);
  /* Los partidos de Wyscout: de ahí sale la posesión media de cada equipo (robador oculto, 13/11/2026). */
  const [partidosWy, setPartidosWy] = useState<FilaPartido[]>([]);
  /* opta:jugadores, sólo para la zona habitual de robo; si no llega, no se pone. */
  const [optaJugadores, setOptaJugadores] = useState<Record<string, string | number | null>[]>([]);
  const [plantillasLeidas, setPlantillas] = useState<Fila[] | null>(null);
  const plantillas = useMemo(() => plantillasLeidas ?? [], [plantillasLeidas]);
  const [informes, setInformes] = useState<InformeDoc | null>(null);
  /* `undefined` = todavía no ha contestado Valoraciones; `null` = no hay temporada. */
  const [temporada, setTemporada] = useState<RatingsSeason | null | undefined>(undefined);
  const [proximo, setProximo] = useState<{ rival: string; cuando: string; jornada?: number } | null>(null);
  /* Ya se sabe cuál es el próximo partido (o que no hay). */
  const [proximoListo, setProximoListo] = useState(false);

  /* El orden de los equipos en el selector: el del calendario. */
  const { ordena, jornadaDe } = useOrdenRivales();
  const [equipo, setEquipo] = useState("");
  const [onceMarcado, setOnceMarcado] = useState<string[] | null>(null);
  /* Lo colocado a mano en el campograma de Plantillas rivales (clave → bloque): manda el sitio (16/11/2026). */
  const [puestosMarcados, setPuestosMarcados] = useState<Record<string, string>>({});
  const [dibujoMarcado, setDibujoMarcado] = useState<string | undefined>(undefined);
  const [elegidoAMano, setElegido] = useState<string | null>(null);
  /* Las tarjetas, plegadas (16/11/2026, análisis): arriba los tres que deciden; al pinchar un duelo, se abren. */
  const [verTarjetasAMano, setVerTarjetas] = useState<boolean | null>(null);
  const eligeYMuestra = (c: string) => {
    setElegido(c);
    setVerTarjetas(true);
    setTimeout(() => document.getElementById(`duelo-${c}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };
  const [error, setError] = useState<string | null>(null);
  const [lento, setLento] = useState(false);
  /* El tablero de los onces de la pizarra táctica: nuestro once previsto (02/11/2026). */
  const [tableroOnces, setTableroOnces] = useState<TableroDeOnces | null>(null);

  useEffect(() => {
    let vivo = true;
    void leeTableroDeOnces().then((t) => {
      if (vivo) setTableroOnces(t);
    });
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    let vivo = true;
    /* Por `traeJson`: los datos de Wyscout quedan en el aparato y la pantalla
       abre al momento con lo de la última vez. */
    traeJson<{ ok: boolean; jugadores?: FilaJugador[]; partidos?: FilaPartido[]; error?: string }>("/api/data-analisis")
      .then((r) => {
        if (!vivo) return;
        setJugadores(r.jugadores ?? []);
        setPartidosWy(Array.isArray(r.partidos) ? r.partidos : []);
        if (!r.ok) setError(r.error ?? "No se han podido leer los datos.");
      })
      .catch(() => {
        if (vivo) {
          setJugadores([]);
          setError("No se han podido leer los datos.");
        }
      });
    traeJson<Fila[]>("/api/rivals?action=rivalesPlantillas")
      .then((d) => {
        if (vivo) setPlantillas(Array.isArray(d) ? d : []);
      })
      .catch(() => {
        if (vivo) setPlantillas([]);
      });
    void traeOpta(DOCS_OPTA.jugadores).then((t) => {
      if (vivo) setOptaJugadores(aObjetos(t));
    });
    leeDoc<InformeDoc>("rivals:informe").then((doc) => {
      if (vivo) setInformes(doc);
    });
    /* Nuestro último once: el mismo que usa la pizarra (Valoraciones). */
    traeJson<{ success?: boolean; season?: RatingsSeason }>("/api/ratings/load")
      .then((r) => {
        if (vivo) setTemporada(r?.success ? r.season ?? null : null);
      })
      .catch(() => {
        if (vivo) setTemporada(null);
      });
    /* Valoraciones sale del Apps Script (30-70 s en frio): no se espera. A los 15 s
       se pinta con el once de Wyscout y, si la respuesta llega despues, se rehace sola. */
    const tope = window.setTimeout(() => {
      if (vivo) setTemporada((t) => (t === undefined ? null : t));
    }, 15_000);
    /* Si lo esencial (Wyscout, plantillas, calendario) no llega en 25 s, se dice y se deja reintentar. */
    const lentoT = window.setTimeout(() => {
      if (vivo) setLento(true);
    }, 25_000);
    void cargaCalendario().then((partidos: PartidoCal[]) => {
      if (!vivo) return;
      /* El día de aquí, no el de UTC: de 00:00 a 02:00 del día del partido
         `toISOString()` todavía decía «ayer» (19/10/2026). */
      const hoy = claveDeHoy();
      const siguiente = partidos
        .filter((p) => p.cuando && p.cuando.slice(0, 10) >= hoy)
        .sort((a, b) => a.cuando.localeCompare(b.cuando))[0];
      if (siguiente) {
        const rival = /castilla/i.test(siguiente.local) ? siguiente.visitante : siguiente.local;
        setProximo({ rival, cuando: siguiente.cuando, jornada: siguiente.jornada });
      }
      setProximoListo(true);
    });
    return () => {
      vivo = false;
      window.clearTimeout(tope);
      window.clearTimeout(lentoT);
    };
  }, []);

  /* Los equipos de Plantillas rivales; por defecto, el del próximo partido. */
  const equipos = useMemo(
    /* Por calendario, con el rival de la semana el primero (10/10/2026). */
    () => ordena([...new Set(plantillas.map((f) => texto(f.NOMBRE_EQUIPO)).filter(Boolean))], (e) => e),
    [plantillas, ordena],
  );
  /*
  | Sin elegir a mano, nada hasta saber el próximo partido (07/10/2026). Antes
  | caía un momento en `equipos[0]`: el documento de duelos de ESE equipo se
  | cargaba —y se podía escribir— hasta que llegaba el calendario y cambiaba.
  */
  /*
  | `?equipo=<NOMBRE>` (26/10/2026): llegando desde la ficha del rival, la
  | portada o el plan de partido, ese equipo manda sobre el próximo rival si
  | está en Plantillas. Elegir otro a mano sigue mandando sobre los dos.
  */
  const equipoEnlazado = useSyncExternalStore(seSabraAlLlegar, leeEquipoEnlazado, sinEquipoEnlazado);
  const delEnlace = equipoEnlazado
    ? (equipos.find((e) => e === equipoEnlazado) ?? equipos.find((e) => mismoClub(e, equipoEnlazado)) ?? "")
    : "";

  const equipoVisto =
    equipo ||
    delEnlace ||
    (proximoListo ? (proximo ? equipos.find((e) => mismoClub(e, proximo.rival)) ?? "" : "") || equipos[0] || "" : "");

  /* El once marcado en Plantillas rivales (sólo se lee). */
  useEffect(() => {
    if (!equipoVisto) return;
    let vivo = true;
    leeDoc<unknown>(rivalOnceKey(equipoVisto)).then((d) => {
      if (!vivo) return;
      const marcado = normalizarOnce(d);
      setOnceMarcado(marcado.titulares);
      setPuestosMarcados(marcado.puestos ?? {});
      setDibujoMarcado(marcado.dibujo);
    });
    return () => {
      vivo = false;
    };
  }, [equipoVisto]);

  /* Lo cambiado a mano, por rival. */
  const { value: guardado, setValue: setGuardado } = useRemoteDoc<DuelosDoc>({
    key: `duelos:${slugClave(equipoVisto || "sin-equipo")}`,
    kind: "duelos",
    fallback: DUELOS_VACIO,
    debounce: 400,
  });
  const aMano = useMemo(() => normalizaDuelos(guardado), [guardado]);

  const referencias = useMemo(() => referenciasPorPuesto(jugadores ?? []), [jugadores]);
  /* Los extremos de la categoría en el plano del regate (17/11/2026): para el duelo lateral–extremo. */
  const planoRegate = useMemo(() => planoDeExtremos(jugadores ?? []), [jugadores]);

  /* Los dos onces se arman en lib/duelos-onces.ts, el mismo código que usa el informe del partido. */
  const nuestros = useMemo(() => nuestrosDe(jugadores ?? [], players), [jugadores, players]);
  const suyos = useMemo(() => suyosDe(plantillas, equipoVisto, jugadores ?? []), [plantillas, equipoVisto, jugadores]);
  /*
  | Su once probable, el MISMO de /rivals (21/11/2026, jueces de fútbol): sin
  | once marcado, el que propone el motor con sus últimos onces, en el dibujo
  | de Plantillas, de Wyscout o de BeSoccer, y cada uno en el bloque que le da
  | el campograma (`onceProbableDelRival`, capa común).
  */
  const perfilesRival = useRivalPerfiles(equipoVisto);
  const sistemaWyscout = useMemo(() => dibujoDeWyscout(perfilesRival?.sistemas), [perfilesRival]);
  const probable = useMemo(
    () =>
      onceProbableDelRival(
        plantillas,
        equipoVisto,
        findInforme(informes, equipoVisto),
        { dibujo: dibujoMarcado, puestos: puestosMarcados, titulares: onceMarcado ?? [] },
        sistemaWyscout,
      ),
    [plantillas, equipoVisto, informes, dibujoMarcado, puestosMarcados, onceMarcado, sistemaWyscout],
  );
  const colocacion = probable.colocacion;
  const baseSuya = useMemo(
    () => baseSuyaDe(suyos, onceMarcado, findInforme(informes, equipoVisto), probable.sugerido),
    [suyos, onceMarcado, informes, equipoVisto, probable.sugerido],
  );
  /*
  | El punto de partida de nuestro once (02/11/2026): el de la pizarra táctica
  | si es de este rival y tiene siete casados; si no, el último de
  | Valoraciones. Lo cambiado a mano aquí sigue mandando sobre los dos.
  */
  const dePizarra = useMemo(() => huecosDeLaPizarra(tableroOnces, players, equipoVisto), [tableroOnces, players, equipoVisto]);
  const ultimoOnce = useMemo(() => (temporada ? huecosDelUltimoOnce(temporada, players) : null), [temporada, players]);
  /* (`players` llega aparte de Valoraciones: hasta que está, la propuesta es la de Wyscout y se rehace sola.) */
  const baseNuestra = useMemo(
    () => dePizarra?.huecos ?? (ultimoOnce?.ultimo ? Object.fromEntries(Object.entries(ultimoOnce.huecos).filter(([, id]) => id)) : null),
    [dePizarra, ultimoOnce],
  );
  const fuenteNuestra = dePizarra
    ? "El once de la pizarra táctica"
    : ultimoOnce?.ultimo
      ? fuenteUltimoOnce(ultimoOnce)
      : "Propuesto con los minutos de Wyscout en 4-2-3-1";
  /* El once único (ronda 17): cada uno de los suyos en el bloque del campograma de /rivals (capa común). */
  const onceSuyo = useMemo(
    () => onceSuyoDe(suyos, baseSuya.lista, aMano.suyo, huecosDeBloques(colocacion, probable.titulares)),
    [suyos, baseSuya, aMano.suyo, colocacion, probable.titulares],
  );
  /*
  | SU ONCE EN SU DIBUJO (14/12/2026, 3.ª vuelta, fútbol): en el campo, cada
  | titular del once probable va al sitio de su bloque en el campograma de
  | Plantillas rivales (el 3-4-3 con tres centrales y dos carrileros), no al
  | hueco espejo de nuestro 4-2-3-1. Lo cambiado a mano aquí, en su hueco.
  */
  const sitiosSuyos = useMemo(() => {
    const bloques = dibujoDeCampo(probable.dibujo);
    const titulares = new Set(probable.titulares);
    const salida: Record<string, { x: number; y: number }> = {};
    for (const [hueco, j] of Object.entries(onceSuyo)) {
      if (!j || hueco in aMano.suyo || !titulares.has(j.clave)) continue;
      const b = bloques.find((x) => x.key === colocacion.get(j.clave));
      if (b) salida[hueco] = sitioDelBloque(b);
    }
    return salida;
  }, [onceSuyo, probable.dibujo, probable.titulares, colocacion, aMano.suyo]);
  const dibujoSuyo = Object.keys(sitiosSuyos).length >= 8 ? probable.dibujo : null;
  const onceNuestro = useMemo(
    () => sinChoqueDeNombres(onceNuestroDe(nuestros, aMano.nuestro, baseNuestra, players), onceSuyo),
    [nuestros, aMano.nuestro, baseNuestra, players, onceSuyo],
  );
  /* El hueco de cada uno en los dos onces: de ahí sale el puesto que se enseña. */
  /* El puesto que se enseña de cada uno (clave → texto): los suyos con la capa común del rival; los nuestros, por su hueco. */
  const huecoDe = useMemo(
    () =>
      new Map([
        ...Object.entries(onceNuestro)
          .filter((e): e is [string, JugadorDuelo] => Boolean(e[1]))
          .map(([h, j]) => [j.clave, puestoNuestroEnHueco(j, h)] as [string, string]),
        ...Object.values(onceSuyo)
          .filter((j): j is JugadorDuelo => Boolean(j))
          .map((j) => [j.clave, puestoDelSuyo(j, colocacion)] as [string, string]),
      ]),
    [onceNuestro, onceSuyo, colocacion],
  );
  /* El dorsal de los nuestros, de la ficha de la plantilla (en el campo del móvil sólo va el número). */
  const dorsalNuestro = useMemo(() => new Map(players.filter((p) => p.dorsal).map((p) => [p.id, String(p.dorsal)])), [players]);

  /*
  | ROBADOR OCULTO (13/11/2026): los cortes por 90 de su once ajustados a la
  | posesión de su equipo, con percentil contra su puesto y la zona de Opta.
  | Va en el sentido «dónde nos pueden hacer daño» (lib/duelos-robador.ts).
  */
  const posesiones = useMemo(() => posesionesDe(partidosWy), [partidosWy]);
  const robadores = useMemo(
    () => robadoresDelOnce(Object.values(onceSuyo).filter((j): j is JugadorDuelo => Boolean(j)), jugadores ?? [], posesiones, optaJugadores, equipoVisto),
    [onceSuyo, jugadores, posesiones, optaJugadores, equipoVisto],
  );
  const roboDe = useMemo(() => new Map(robadores.map((r) => [r.jugador.clave, r])), [robadores]);
  /* Su pierna mala (02/01/2027, idea de X): el hueco de cada uno de los suyos y sus remates con cada pierna (Opta). */
  const huecoSuyo = useMemo(() => new Map(Object.entries(onceSuyo).filter((e): e is [string, JugadorDuelo] => Boolean(e[1])).map(([h, j]) => [j.clave, h])), [onceSuyo]);
  const rematesPie = useRematesPie(equipoVisto, Object.values(onceSuyo));
  const [vistaCampo, setVistaCampo] = useState<"duelos" | "pierna">("duelos");

  /* El falso extremo (18/11/2026): si su extremo se va dentro, se lo encuentra nuestro pivote de ese lado. */
  const pivoteDelLado = useCallback(
    (d: ResultadoDuelo) => {
      if (d.def.tipo !== "lateral-extremo") return null;
      const hueco = d.def.nuestros.includes("lat-d") ? "piv-d" : "piv-i";
      const j = onceNuestro[hueco];
      return j ? { jugador: j, puesto: puestoNuestroEnHueco(j, hueco) } : null;
    },
    [onceNuestro],
  );

  /* Sin el duelo cuyo hueco del rival lo ocupa alguien fuera de sitio (10/11/2026, jueces). */
  const { conPareja: duelos, fueraDeSitioEn } = useMemo(
    () => separaSinPareja(mideDuelos(onceNuestro, onceSuyo, referencias), onceSuyo, colocacion),
    [onceNuestro, onceSuyo, referencias, colocacion],
  );
  /* Las bandas que hay que doblar (17/11/2026): su extremo desequilibrante y nuestro lateral por debajo de su media. */
  const enRojo = useMemo(
    () => new Set(duelos.filter((d) => regateDelDuelo(d, planoRegate, jugadores ?? [])?.alerta).map((d) => d.def.clave)),
    [duelos, planoRegate, jugadores],
  );

  /*
  | EL JUGADOR ENLAZADO (17/11/2026): «Su duelo» de Scout individual llega con
  | `?jugador=`. Su duelo sale elegido y con las tarjetas abiertas hasta que se
  | pinche otro; la pantalla baja a él una vez.
  */
  const jugadorEnlazado = useSyncExternalStore(seSabraAlLlegar, leeJugadorEnlazado, sinEquipoEnlazado);
  const dueloEnlazado = useSyncExternalStore(seSabraAlLlegar, leeDueloEnlazado, sinEquipoEnlazado);
  const claveEnlazada = useMemo(() => {
    const buscado = sinTildes(jugadorEnlazado);
    if (!buscado) return dueloEnlazado && duelos.some((d) => d.def.clave === dueloEnlazado) ? dueloEnlazado : null;
    const igual = duelos.find((d) => d.suyos.some((j) => sinTildes(j.nombre) === buscado));
    /* Si el nombre viene escrito de otra forma («J. Mier» / «Javi Mier»), un solo duelo cuyo jugador lo contenga. */
    const parecidos = igual ? [] : duelos.filter((d) => d.suyos.some((j) => sinTildes(j.nombre).includes(buscado) || buscado.includes(sinTildes(j.nombre))));
    return (igual ?? (parecidos.length === 1 ? parecidos[0] : null))?.def.clave ?? null;
  }, [duelos, jugadorEnlazado, dueloEnlazado]);
  const elegido = elegidoAMano ?? claveEnlazada;
  const verTarjetas = verTarjetasAMano ?? Boolean(claveEnlazada);
  const yaBajado = useRef(false);

  useEffect(() => {
    if (!claveEnlazada || yaBajado.current) return;
    yaBajado.current = true;
    const t = setTimeout(() => document.getElementById(`duelo-${claveEnlazada}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
    return () => clearTimeout(t);
  }, [claveEnlazada]);

  /*
  | QUIÉN TIENE EL BALÓN (06/10/2026). Se puede mirar cada duelo con el balón
  | nuestro, con el suyo o con los dos: el campo, las cajas y las tarjetas se
  | pintan con la cifra de ese momento, y cada bloque dice arriba quién lo tiene.
  */
  const [modo, setModo] = useState<Modo>("ambos");

  const duelosVistos = useMemo(() => {
    const enModo = (d: ResultadoDuelo): ResultadoDuelo => {
      const parejas = d.parejas.map(enModo);
      if (modo === "ambos") return { ...d, parejas };
      const balance = modo === "nuestro" ? d.conBalon : d.sinBalon;
      const veredicto: Veredicto =
        !d.nuestros.length || !d.suyos.length || balance === null
          ? "sin-datos"
          : balance >= UMBRAL_DUELO
            ? "ventaja"
            : balance <= -UMBRAL_DUELO
              ? "desventaja"
              : "parejo";
      /* Lo de la tarjeta tiene que decir lo mismo que su etiqueta: las frases, la cobertura y el resumen, del momento que se mira. */
      const sentido = modo === "nuestro" ? "con" : "sin";
      const facetas = d.facetas.filter((f) => f.sentido === sentido || f.sentido === "aire");
      const delMomento = facetas.filter((f) => f.sentido === sentido);
      const ganadas = delMomento.filter((f) => f.veredicto === "ventaja").map((f) => f.titulo.toLowerCase());
      const perdidas = delMomento.filter((f) => f.veredicto === "desventaja").map((f) => f.titulo.toLowerCase());
      const cabeza =
        veredicto === "ventaja"
          ? `Ventaja para ${nombresDe(d.nuestros)}`
          : veredicto === "desventaja"
            ? `Ventaja para ${nombresDe(d.suyos)}`
            : veredicto === "parejo"
              ? "Duelo parejo"
              : "Sin datos suficientes";
      const partes = [ganadas.length ? `a favor ${ganadas.join(", ")}` : "", perdidas.length ? `en contra ${perdidas.join(", ")}` : ""].filter(Boolean);
      const resumen =
        veredicto === "sin-datos"
          ? d.resumen
          : `${cabeza} ${modo === "nuestro" ? "con el balón nuestro" : "con el balón suyo"}: ${partes.length ? partes.join("; ") : "ningún enfrentamiento se despega"}.`;
      return {
        ...d,
        balance,
        veredicto,
        parejas,
        facetas,
        resumen,
        cobertura: { con: facetas.filter((f) => f.diferencia !== null).length, de: facetas.length },
      };
    };
    return duelos.map(enModo);
  }, [duelos, modo]);

  /* Sin equipo, la clave es la de «sin-equipo»: ahí no se escribe nada. */
  const cambia = (lado: "nuestro" | "suyo", hueco: string, clave: string) => {
    if (!equipoVisto) return;
    setGuardado((actual) => {
      const n = normalizaDuelos(actual);
      const otro = Object.fromEntries(Object.entries(n[lado]).filter(([h, c]) => h !== hueco && (c !== clave || clave === HUECO_VACIO)));
      return { ...n, [lado]: clave ? { ...otro, [hueco]: clave } : otro };
    });
  };
  const deshaz = (lado: "nuestro" | "suyo") => {
    if (!equipoVisto) return;
    setGuardado((actual) => ({ ...normalizaDuelos(actual), [lado]: {} }));
  };

  const conDato = duelosVistos.filter((d) => d.veredicto !== "sin-datos");
  /* 29/10/2026: lo que no se ha podido medir no se pinta como tarjeta; va en una línea al final. */
  const fueraDeLectura = duelos.filter((d) => d.veredicto === "sin-datos" && d.nuestros.length > 0 && d.suyos.length > 0);
  /*
  | Las dos cajas leen cada duelo por su lado (06/10/2026): «dónde les podemos
  | hacer daño» es nuestro con balón contra su sin balón; «dónde nos lo pueden
  | hacer», su con balón contra nuestro sin balón. Un duelo puede estar en las
  | dos: el lateral que les desborda y al que también le desbordan.
  */
  /*
  | UN SOLO RECUENTO (29/10/2026): la cabecera decía «8 duelos» y se pintaban
  | 7 tarjetas. Ahora todo cuenta lo que se pinta (con dato y en una zona), y
  | las dos cajas sólo llevan duelos que tienen tarjeta.
  */
  const pintados = conDato.filter((d) => ZONAS.some((z) => z.key === d.def.zona));
  const clavesPintadas = new Set(duelos.filter((d) => d.veredicto !== "sin-datos" && ZONAS.some((z) => z.key === d.def.zona)).map((d) => d.def.clave));
  /*
  | Con menos de 450′ en un lado, el duelo no se destaca (10/11/2026, jueces,
  | regla 11): va a «Con pocos minutos», plegado, y no cuenta en el titular.
  */
  const fiable = (d: ResultadoDuelo) => !baseDe(d).poca;
  const atacarTodos = duelos.filter((d) => clavesPintadas.has(d.def.clave) && (d.conBalon ?? 0) >= UMBRAL_DUELO).sort((a, b) => (b.conBalon ?? 0) - (a.conBalon ?? 0));
  const vigilarTodos = duelos.filter((d) => clavesPintadas.has(d.def.clave) && (d.sinBalon ?? 0) <= -UMBRAL_DUELO).sort((a, b) => (a.sinBalon ?? 0) - (b.sinBalon ?? 0));
  const atacar = atacarTodos.filter(fiable);
  const vigilar = vigilarTodos.filter(fiable);
  /* Lo mismo que el Plan de partido (useDuelosClave): tendencia = se inclina, pero con poca muestra. */
  const tendencias = new Set([...atacarTodos, ...vigilarTodos].filter((d) => !fiable(d)).map((d) => d.def.clave));
  /* 17/12/2026 (estilo visual común): el recuento, en partes, para pintarlo en pastillas; la misma cuenta que el Plan (fraseRecuentoPartes). */
  const partesRecuento = fraseRecuentoPartes(
    pintados.length - tendencias.size,
    atacar.length,
    vigilar.length,
    atacar.filter((a) => vigilar.some((v) => v.def.clave === a.def.clave)).length,
  ).partes;

  const cargando = jugadores === null || plantillasLeidas === null || (!equipoVisto && !proximoListo);
  /* «Ver lo nuevo» de las ideas de X (23/11/2026): el plano del regate y el carril del extremo, en la primera tarjeta que los lleva. */
  const enTarjetas = [
    ...ZONAS.flatMap((z) => duelosVistos.filter((d) => d.def.zona === z.key && d.veredicto !== "sin-datos" && !tendencias.has(d.def.clave))),
    ...duelosVistos.filter((d) => ZONAS.some((z) => z.key === d.def.zona) && d.veredicto !== "sin-datos" && tendencias.has(d.def.clave)),
  ];
  const dueloConCarril = enTarjetas.find((d) => d.def.tipo === "lateral-extremo" && d.suyos[0]) ?? null;
  const dueloConNueve = enTarjetas.find((d) => d.def.tipo === "central-delantero" && d.suyos[0]) ?? null;
  const dueloConRegate = modo !== "nuestro" ? (enTarjetas.find((d) => regateDelDuelo(d, planoRegate, jugadores ?? [])) ?? null) : null;
  const anclasDe = (d: ResultadoDuelo) => ({
    anclaCarril: d === dueloConCarril ? "x-idea-2122961967682064398-1" : undefined,
    anclaRegate: d === dueloConRegate ? "x-idea-2122420358632669660-1" : undefined,
    anclaNueve: d === dueloConNueve ? "x-idea-2129991228070768825-1" : undefined,
  });
  const escudo = equipoVisto && modoEquipo !== "nombre" ? escudoDe(equipoVisto) : null;

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <div className="min-w-0 flex-1">
          <Topbar />

          <section className="pb-12 px-4 pt-6 sm:pl-8 sm:pr-20 sm:pt-10">
            <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]"><Antetitulo /></p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Swords className="h-7 w-7 text-[#C8A96B]" />
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Duelos</h1>
            </div>
            {/* 07/12/2026 (el analista): si Wyscout aún no tiene nuestro último partido, se dice. 27/12/2026 (jueces): como sello en el ⓘ de «Cómo se cuenta», no como aviso a la vista. */}
            {/* 17/12/2026 (estilo visual común, jueces): una línea de qué es; el recuento en pastillas y todo el método en un solo ⓘ (antes, dos «Cómo se cuenta»). */}
            <p className="mt-3 max-w-3xl text-sm text-white/55">Nuestro once contra su once probable, duelo a duelo.</p>
            {!cargando && equipoVisto && pintados.length > 0 && (
              <div className="mt-3 flex max-w-4xl flex-wrap items-center gap-x-3 gap-y-2">
                <p className="text-lg font-semibold leading-snug text-white sm:text-xl">
                  Contra {equipoVisto}: <span className="font-mono tabular-nums">{pintados.length}</span> {pintados.length === 1 ? "duelo" : "duelos"}
                </p>
                <span className="flex flex-wrap items-center gap-1.5">
                  {partesRecuento.map((p) => (
                    <Pastilla key={p.grupo} color={p.grupo === "buscar" ? ESTADO.bien : p.grupo === "vigilar" ? ESTADO.mal : p.grupo === "doble" ? ESTADO.medio : ESTADO.neutro}>
                      {p.texto}
                    </Pastilla>
                  ))}
                  {tendencias.size > 0 && <Pastilla color={ESTADO.neutro}>{tendencias.size} tendencia</Pastilla>}
                  <InfoTip etiqueta="Cómo se cuenta">
                    <span className="block">
                      Duelo: un hueco del once contra su par. Para buscar: ganamos con nuestro balón; para vigilar: perdemos con el suyo; de doble cara: las dos cosas. Cuenta desde ±{UMBRAL_DUELO} de diferencia de percentil, como en el Plan de partido.
                    </span>
                    <span className="mt-1.5 block">{fraseMomentos(pintados.length, atacar.length, vigilar.length)}</span>
                    <span className="mt-1.5 block">
                      Cada cifra es un percentil: P73 es mejor que el 73 % de los jugadores de su puesto con al menos 90′ (P100, el mejor). Un +45 son 45 puntos a favor nuestro; un −28, 28 a favor del rival.
                    </span>
                    <span className="mt-1.5 block">
                      Tendencia: menos de 450′ de Wyscout en un lado; el duelo no se destaca y va en «Con pocos minutos». Minutos y puesto de cada rival: Wyscout y su ficha, los mismos de Ficha del rival. Cada jugador se mide contra los de su puesto en la categoría (Wyscout, esta temporada).
                    </span>
                    <SelloFuentes />
                    {/* 27/12/2026 (análisis y fútbol): «Fuera de la lectura», al ⓘ: era un párrafo suelto al final. */}
                    {fueraDeLectura.length > 0 && (
                      <span className="mt-1.5 block">
                        Fuera de la lectura: {fueraDeLectura.map((d) => `${nombresDe(d.nuestros)} y ${nombresDe(d.suyos)} (${motivoSinLectura(d)})`).join("; ")}.
                      </span>
                    )}
                  </InfoTip>
                </span>
              </div>
            )}

            {/* El Plan, sus goles en vídeo y el resto del rival, con él puesto (16/11/2026, ronda 18). */}
            {equipoVisto && <AccesosDelRival equipo={equipoVisto} aqui="/duelos" className="mt-4" principales={[]} todoEnMas />}

            {/* A todo lo ancho también en el móvil (20/11/2026, jueces de fútbol): la sección deja hueco a la derecha para el botón flotante y la barra se quedaba corta. */}
            <div className="sticky top-[81px] z-20 -ml-4 -mr-4 mt-6 flex flex-wrap items-center gap-3 border-b border-white/[0.06] bg-[#0B0F14]/95 pb-3 pl-4 pr-4 pt-3 backdrop-blur sm:-ml-8 sm:-mr-20 sm:pl-8 sm:pr-20 md:top-[97px]">
              <span className="text-xs uppercase tracking-wider text-white/55">Rival</span>
              {escudo && (
                // eslint-disable-next-line @next/next/no-img-element -- escudo pequeño por el proxy propio
                <img src={escudo} alt="" className="h-6 w-6 object-contain" />
              )}
              <select
                value={equipoVisto}
                onChange={(e) => {
                  setEquipo(e.target.value);
                  setOnceMarcado(null);
                }}
                className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm text-white"
              >
                {equipos.map((e) => (
                  <option key={e} value={e} className="bg-[#11161C]">
                    {/* La jornada delante: así el orden del desplegable se entiende. */}
                    {jornadaDe(e)?.etiqueta ? `${jornadaDe(e)?.etiqueta} · ` : ""}
                    {e}
                    {proximo && mismoClub(e, proximo.rival) ? " · próximo partido" : ""}
                  </option>
                ))}
              </select>
              {proximo && mismoClub(equipoVisto, proximo.rival) && (
                <span className="text-xs text-white/45">
                  {proximo.jornada ? `J${proximo.jornada} · ` : ""}
                  {new Date(proximo.cuando).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}
                </span>
              )}
              {/* 17/12/2026 (estilo visual común): el selector del balón con Segmentos; el «Cómo se cuenta» de aquí se fundió con el ⓘ del titular. */}
              <Segmentos
                etiqueta="Quién tiene el balón"
                valor={modo}
                onCambia={(k) => setModo(k)}
                opciones={[
                  { k: "nuestro", t: <><span className="sm:hidden">Nuestro</span><span className="hidden sm:inline">Balón: Castilla</span></> },
                  { k: "suyo", t: <><span className="sm:hidden">Suyo</span><span className="hidden sm:inline">Balón: {equipoVisto || "rival"}</span></> },
                  { k: "ambos", t: <><span className="sm:hidden">Ambos</span><span className="hidden sm:inline">Los dos</span></> },
                ]}
              />
              {!cargando && temporada === undefined && (
                <span className="basis-full text-xs text-white/45">
                  Nuestro once: propuesto con los minutos de Wyscout; pasa al último once en cuanto llegue Valoraciones.
                </span>
              )}
            </div>

            {cargando && lento ? (
              <div className="mt-10 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                Los datos tardan más de lo normal en llegar (la hoja de Google está despertando).{" "}
                <button type="button" onClick={() => window.location.reload()} className="font-semibold underline">
                  Reintentar
                </button>
              </div>
            ) : cargando ? (
              <div className="mt-6">
                <EsqueletoPantalla titulo="los duelos" cifras={0} />
              </div>
            ) : plantillas.length === 0 ? (
              <p className="mt-10 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                No se han podido leer las plantillas rivales. Prueba a recargar en un minuto.
              </p>
            ) : error && !jugadores?.length ? (
              <p className="mt-10 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
            ) : (
              <>
                {(() => {
                  /* QUÉ HACEMOS (16/11/2026, jueces): los tres duelos con más diferencia (sin los de pocos minutos), con su consigna. */
                  const fuerza = (d: ResultadoDuelo) => Math.max(Math.abs(d.conBalon ?? 0), Math.abs(d.sinBalon ?? 0));
                  /* Uno que buscamos y dos que vigilamos (16/11/2026, ronda 17): si no, la charla sólo habla de defender. */
                  /*
                  | 14/12/2026 (jueces de fútbol): con «fuerza ≥ 10» entraba un duelo que se
                  | pierde CON balón (−27) y con 225′, que no es ni «buscar» ni «vigilar» y
                  | que el Plan no cuenta: salía «el que decide, como en el Plan» siendo
                  | otro. Ahora, la misma regla que useDuelosClave: 450′ o más en los dos
                  | lados y a favor con nuestro balón o en contra con el suyo.
                  */
                  const validos = duelos.filter(
                    (d) =>
                      clavesPintadas.has(d.def.clave) &&
                      !tendencias.has(d.def.clave) &&
                      fiable(d) &&
                      ((d.conBalon ?? 0) >= UMBRAL_DUELO || (d.sinBalon ?? 0) <= -UMBRAL_DUELO),
                  );
                  const buscamos = validos.filter((d) => (d.conBalon ?? 0) >= UMBRAL_DUELO).sort((a, b) => (b.conBalon ?? 0) - (a.conBalon ?? 0))[0];
                  const vigilamos = validos
                    .filter((d) => d !== buscamos && (d.sinBalon ?? 0) <= -UMBRAL_DUELO)
                    .sort((a, b) => (a.sinBalon ?? 0) - (b.sinBalon ?? 0))
                    .slice(0, buscamos ? 2 : 3);
                  const tresSinDecide = [...(buscamos ? [buscamos] : []), ...vigilamos].concat(
                    validos.filter((d) => d !== buscamos && !vigilamos.includes(d)).sort((a, b) => fuerza(b) - fuerza(a)),
                  ).slice(0, 3);
                  /*
                  | EL QUE DECIDE (20/11/2026, ronda 5, fútbol y análisis): el Plan abre
                  | «Cómo le ganamos» con el duelo que más pesa (Leiva contra Jorge Mier,
                  | −57) y aquí podía no salir. Con la regla de lib/duelos.ts (el de la
                  | cifra más despegada con consigna), va el primero y rotulado.
                  */
                  const decide = validos
                    .filter((d) => consignaDelDuelo(d, sentidoDeLaConsigna(d)))
                    .sort((a, b) => pesoDelDuelo(b) - pesoDelDuelo(a))[0];
                  const tres = decide ? [decide, ...tresSinDecide.filter((d) => d !== decide)].slice(0, 3) : tresSinDecide;
                  if (!tres.length) return null;
                  return (
                    /*
                    | 17/12/2026 (estilo visual común, jueces de fútbol y análisis): tres
                    | fichas con la diferencia en grande, la pastilla de qué es y la orden al
                    | vestuario en una línea; el minutaje, el puesto y «qué entrenamos», al ⓘ
                    | de cada ficha; su ficha y vídeo, en el «⋯».
                    */
                    <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">
                          {/* 27/12/2026 (marketing): sin ninguno que vigilar, «Qué buscamos»; «los que vigilamos» sólo si los hay. */}
                          {(() => {
                            const vigilados = tres.filter((d) => d !== buscamos && ((sentidoDeLaConsigna(d) === "sin" ? d.sinBalon : d.conBalon) ?? 0) < 0).length;
                            if (buscamos && vigilados === 0) return "Qué buscamos";
                            if (buscamos) return `Qué hacemos · ${tres.length === 1 ? "el que buscamos" : vigilados === 1 ? "lo que buscamos y el que vigilamos" : "lo que buscamos y los que vigilamos"}`;
                            return `Qué hacemos · ${tres.length === 1 ? "el duelo que más pesa" : `los ${tres.length} duelos que más pesan`}`;
                          })()}
                        </h3>
                        <InfoTip etiqueta="Cómo se lee: Qué hacemos">
                          El número es la diferencia de percentil con su par: positivo, ventaja nuestra; negativo, ventaja suya. «El que decide» es el mismo que abre el Plan de partido. Se destacan {tres.length} de {pintados.length - tendencias.size}.
                        </InfoTip>
                        {/* 05/12/2026 (jueces de análisis): la cabecera cuenta todos los medidos y aquí van sólo los que más pesan; se enlaza al resto. */}
                        {validos.length > tres.length && (
                          <a
                            href="#duelos-tarjetas"
                            onClick={() => setVerTarjetas(true)}
                            className="ml-auto text-xs font-semibold text-white/70 underline decoration-white/25 underline-offset-2 hover:text-white"
                          >
                            Los <span className="font-mono tabular-nums">{pintados.length - tendencias.size}</span>, tarjeta a tarjeta ↓
                          </a>
                        )}
                      </div>
                      <ol className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                        {tres.map((d) => {
                          const sentido = d === buscamos ? "con" : sentidoDeLaConsigna(d);
                          const esElQueDecide = d === decide;
                          const v = sentido === "sin" ? d.sinBalon : d.conBalon;
                          const c = consignaDelDuelo(d, sentido);
                          /* Y qué se entrena, si la consigna trae su tarea (16/11/2026, ronda 18, fútbol), con el objetivo de la mediana de su puesto (17/11/2026). */
                          const tarea = c.split(" Tarea: ")[1]?.split(" Objetivo: ")[0]?.replace(/\.$/, "");
                          const objetivo = c.split(" Objetivo: ")[1]?.replace(/\.$/, "");
                          /* 27/11/2026 (ronda 10, marketing): la consigna de vestuario, una frase para el jugador. */
                          const orden = ordenCorta(c);
                          const quien = d.nuestros.map((j) => apellidoDe(j)).join(" y ");
                          const que = orden.includes(": ") ? orden.slice(orden.indexOf(": ") + 2) : orden;
                          const cierre = (v ?? 0) >= 0 ? "ahí le ganamos" : "ahí es donde nos pueden ganar";
                          return (
                            <li key={d.def.clave} className="flex min-w-0 flex-col gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3" style={esElQueDecide ? { borderColor: "rgba(200,169,107,0.55)" } : undefined}>
                              <div className="flex items-center gap-1.5">
                                <Pastilla color={(v ?? 0) >= 0 ? ESTADO.bien : ESTADO.mal} fuerte={esElQueDecide}>
                                  {esElQueDecide ? "el que decide" : (v ?? 0) >= 0 ? "buscamos" : "vigilamos"}
                                </Pastilla>
                                <InfoTip etiqueta={`De dónde sale: ${quien}`}>
                                  <span className="block font-mono tabular-nums">{minutajeDe(d)}</span>
                                  <span className="mt-1 block">{d.def.titulo} · {sentido === "sin" ? "con su balón" : "con nuestro balón"}</span>
                                  {tarea && verEntrenar && (
                                    <span className="mt-1 block">
                                      <b>Qué entrenamos:</b> {tarea}{objetivo ? `; objetivo: ${objetivo}` : ""}.
                                    </span>
                                  )}
                                </InfoTip>
                                {/* Su ficha y su vídeo con el rival ya elegido (27/11/2026, ronda 10, análisis). */}
                                <span className="ml-auto">
                                  <Desplegable boton={<MoreHorizontal size={16} />} etiqueta={`Fichas y vídeo: ${quien}`} ancho={240}>
                                    {(cierra) =>
                                      d.suyos.map((j) => (
                                        <Link key={j.clave} href={fichaDe(j, false, equipoVisto)} onClick={cierra} role="menuitem" className="block rounded-lg px-2.5 py-2 text-white/85 hover:bg-white/[0.06] hover:text-white">
                                          {apellidoDe(j)}: su ficha y vídeo ›
                                        </Link>
                                      ))
                                    }
                                  </Desplegable>
                                </span>
                              </div>
                              <button type="button" onClick={() => eligeYMuestra(d.def.clave)} className="w-full text-left">
                                <span className="flex items-baseline gap-2">
                                  <span className="font-mono text-4xl font-bold leading-none tabular-nums tracking-tight text-white">{firmaN(v)}</span>
                                  <span className="min-w-0 text-sm font-semibold leading-snug text-white/90">
                                    {d.nuestros.map((j) => apellidoDe(j)).join(" y ")} <span className="font-normal text-white/50">vs</span> {d.suyos.map((j) => apellidoDe(j)).join(" y ")}
                                  </span>
                                </span>
                                {/* 14/12/2026 (3.ª vuelta, marketing): la orden una vez, en «Al vestuario». */}
                                {que && quien ? (
                                  <span className="mt-1.5 block text-[13px] leading-snug text-white/85">
                                    <b className="text-white">Al vestuario:</b> «{quien}, {que.charAt(0).toLowerCase() + que.slice(1)}: {cierre}».
                                  </span>
                                ) : orden ? (
                                  <span className="mt-1.5 block text-[13px] leading-snug text-white/85">{orden}</span>
                                ) : null}
                              </button>
                            </li>
                          );
                        })}
                      </ol>
                    </section>
                  );
                })()}

                <div className="mt-6 grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                  {/* grid-cols-1 = minmax(0,1fr): sin él, el campo (680 px de ancho mínimo) ensanchaba la columna y en el móvil todo se cortaba por la derecha (08/11/2026). */}
                  {/* 16/11/2026 (marketing): bajo el campo quedaban ~600 px vacíos mientras la columna de la derecha crecía; ahí va ahora «quién nos roba el balón». */}
                  <div className="flex min-w-0 flex-col gap-4">
                  <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-semibold">
                        El campo: nosotros atacamos hacia la derecha
                        <span className="ml-2 text-xs font-normal" style={{ color: modo === "nuestro" ? ORO : modo === "suyo" ? PEOR : tinta(0.45) }}>
                          {modo === "nuestro" ? "· con el balón nuestro" : modo === "suyo" ? `· con el balón de ${equipoVisto}` : "· balance de los dos momentos"}
                        </span>
                      </p>
                      <p className="text-xs text-white/45">
                        Pincha en un duelo para verlo abajo
                      </p>
                    </div>
                    <div id="x-idea-2131412002589282592-1" className="mt-2 flex min-w-0 flex-wrap items-center gap-2 scroll-mt-28">
                      <Segmentos
                        etiqueta="Qué se pinta en el campo"
                        pequeño
                        valor={vistaCampo}
                        onCambia={setVistaCampo}
                        opciones={[
                          { k: "duelos", t: "Duelos" },
                          { k: "pierna", t: "Pierna" },
                        ]}
                      />
                      {vistaCampo === "pierna" && (
                        <InfoTip etiqueta="Cómo se lee: la pierna en el campo">
                          Cada ficha, del color de su pie dominante según Wyscout (columna «pie»; los suyos sin fila, con la de su hoja de Plantillas rivales): azul zurdo, naranja diestro, morado las dos, gris sin dato. Los nuestros conservan el borde oro. El anillo discontinuo marca a los centrales y laterales a pie cambiado (zurdo en la derecha o diestro en la izquierda del hueco que ocupan). Los extremos a pie cambiado se dicen en su tarjeta.
                        </InfoTip>
                      )}
                    </div>
                    <Campo
                      pierna={vistaCampo === "pierna"}
                      once={onceNuestro}
                      suyo={onceSuyo}
                      sitiosSuyos={sitiosSuyos}
                      duelos={duelosVistos}
                      dorsalNuestro={dorsalNuestro}
                      tendencias={tendencias}
                      equipo={equipoVisto}
                      elegido={elegido}
                      onElige={eligeYMuestra}
                      enRojo={modo === "nuestro" ? undefined : enRojo}
                    />
                    {vistaCampo === "pierna" && (
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/65">
                        {(
                          [
                            ["Z", "Zurdo"],
                            ["D", "Diestro"],
                            ["ambas", "Las dos"],
                            ["nada", "Sin dato"],
                          ] as const
                        ).map(([k, t]) => (
                          <span key={k} className="inline-flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_PIE[k] }} /> {t}
                          </span>
                        ))}
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-3 w-3 rounded-full border-2 border-dashed border-white/80" /> Central o lateral a pie cambiado
                        </span>
                        <span className="basis-full text-white/55">{frasePierna(onceNuestro, onceSuyo, equipoVisto)}</span>
                      </div>
                    )}
                    <div className="mt-2 flex flex-wrap gap-4 text-xs text-white/45">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: ORO_CAMPO }} /> Castilla
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: "rgba(255,255,255,0.88)", boxShadow: `0 0 0 1px ${tinta(0.35)}` }} /> {equipoVisto}
                      </span>
                      {(["ventaja", "parejo", "desventaja"] as Veredicto[]).map((v) => (
                        <span key={v} className="inline-flex items-center gap-1.5">
                          <span className="h-0.5 w-4" style={{ background: COLOR[v] }} /> {ROTULO[v]}
                        </span>
                      ))}
                      {modo !== "nuestro" && enRojo.size > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-0.5 w-4" style={{ background: ROJO_ALERTA }} /> Doblar la banda (su extremo desborda y nuestro lateral está bajo su media)
                        </span>
                      )}
                      {dibujoSuyo && (
                        <span className="basis-full">
                          {equipoVisto}, en su {dibujoSuyo} (el de Plantillas rivales); cada duelo se empareja por zona
                          {Object.keys(onceSuyo).some((h) => h === "cen-c" && onceSuyo[h]) ? ": su tercer central, con nuestro delantero" : ""}
                          {Object.keys(onceSuyo).some((h) => h === "del-2" && onceSuyo[h]) ? "; su segundo punta, con nuestros centrales" : ""}.
                        </span>
                      )}
                      {/* La clave de los «P73» de las tarjetas, siempre a la vista:
                          la explicación larga de abajo se puede apagar (19/10/2026). */}
                      {/* 17/12/2026 (estilo visual común): la clave del percentil, al ⓘ. */}
                      <span className="sm:ml-auto">
                        <InfoTip etiqueta="Qué es P73" lado="arriba">P73 = mejor que el 73 % de los de su puesto (P100, el mejor).</InfoTip>
                      </span>
                      {/* «Medular −2» no decía qué mide (07/11/2026, análisis); 16/11/2026: y quién gana con la cifra que se ve. */}
                      {(() => {
                        const m = duelosVistos.find((d) => d.def.tipo === "medio-medio" && d.veredicto !== "sin-datos");
                        if (!m || m.balance === null) return null;
                        const quien =
                          m.balance >= UMBRAL_DUELO ? "gana el Castilla" : m.balance <= -UMBRAL_DUELO ? `gana ${equipoVisto || "el rival"}` : `parejo: hace falta ±${UMBRAL_DUELO} para que gane alguien`;
                        return (
                          /* 14/12/2026 (3.ª vuelta, marketing): bajo el campo, la cifra y quién gana; el porqué, plegado en «Cómo se lee». */
                          <details className="basis-full">
                            <summary className="cursor-pointer select-none">
                              Centro del campo {firmaN(m.balance)}: {quien} · <span className="underline decoration-white/25 underline-offset-2">Cómo se lee</span>
                            </summary>
                            {/* 28/11/2026 (jueces de fútbol): «+11» al lado de «+42» y «−15» parecía otra cuenta; se dice de qué sale. */}
                            <span className="mt-1 block">
                              Nuestro doble pivote contra el suyo, {modo === "nuestro" ? "con el balón nuestro" : modo === "suyo" ? `con el balón de ${equipoVisto || "ellos"}` : "media de los dos momentos"}, en diferencia de percentil (+ a favor nuestro, − a favor de {equipoVisto || "ellos"}).{modo !== "nuestro" && modo !== "suyo" ? " En «Qué hacemos», cada duelo va con la cifra del momento que decide (con o sin balón): por eso puede no coincidir." : ""}
                            </span>
                          </details>
                        );
                      })()}
                    </div>
                  </div>
                  {modo !== "nuestro" && robadores.length > 0 && <Robadores lista={robadores} equipo={equipoVisto} huecoDe={huecoDe} />}
                  </div>

                  {/* En el móvil, la lista antes que el campo (17/11/2026, ronda 20): a 390 px las etiquetas del campo no se leen. */}
                  <div className="order-first grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:order-none xl:grid-cols-1">
                    {modo !== "suyo" && <Claves titulo="Dónde les podemos hacer daño · con balón nuestro" equipo={equipoVisto} huecoDe={huecoDe} lista={atacar} pocos={atacarTodos.filter((d) => !fiable(d))} contraria={vigilar} sentido="con" color={MEJOR} vacio="Con balón, ningún duelo con minutos suficientes claramente a favor." onElige={eligeYMuestra} />}
                    {/* 27/12/2026 (marketing): sin ninguno en contra, la tarjeta vacía no sale. */}
                    {modo !== "nuestro" && (vigilar.length > 0 || vigilarTodos.some((d) => !fiable(d))) && <Claves titulo="Dónde nos pueden hacer daño · con balón suyo" equipo={equipoVisto} huecoDe={huecoDe} lista={vigilar} pocos={vigilarTodos.filter((d) => !fiable(d))} contraria={atacar} sentido="sin" color={PEOR} vacio="Sin balón, ningún duelo con minutos suficientes claramente en contra." onElige={eligeYMuestra} />}
                  </div>
                </div>

                {/* Su pase en profundidad (26/12/2026, idea de X): Opta, evento a evento; con el balón suyo. */}
                {equipoVisto && modo !== "nuestro" && (
                  <PaseProfundidad equipo={equipoVisto} onceNuestro={onceNuestro} onceSuyo={onceSuyo} cortosSuyos={suyos.map(apellidoDe)} nombreDe={apellidoDe} />
                )}

                <Alineaciones
                  nuestros={nuestros}
                  suyos={suyos}
                  onceNuestro={onceNuestro}
                  onceSuyo={onceSuyo}
                  fuenteNuestra={fuenteNuestra}
                  fuenteSuya={baseSuya.fuente}
                  equipo={equipoVisto}
                  aMano={aMano}
                  cambia={cambia}
                  deshaz={deshaz}
                />

                {/* 14/12/2026 (2.ª vuelta, análisis y marketing): plegadas tras el campo y «Qué hacemos»; dentro, lo mismo de antes. */}
                {equipoVisto && (
                  <details className="mt-6 rounded-2xl border border-white/10 bg-white/[0.02] p-3">
                    <summary className="cursor-pointer select-none text-sm font-semibold text-white/80">Más del rival · con su trío y sin él, y la segunda jugada tras el balón largo (Opta)</summary>
                    {/* Con su trío y sin él (23/11/2026, idea de X): Opta, alineaciones y cambios. */}
                    <ConSinSociedad equipo={equipoVisto} suyos={suyos.map(apellidoDe)} />

                    {/* Segunda jugada tras el balón largo (19/11/2026, idea de X): Opta, evento a evento. */}
                    <SegundaJugada equipo={equipoVisto} cortos={{ nuestros: nuestros.map(apellidoDe), suyos: suyos.map(apellidoDe), plantilla: players.map((p) => p.apodo || p.nombre).filter(Boolean) }} />
                  </details>
                )}


                <details
                  id="duelos-tarjetas"
                  className="mt-8 scroll-mt-24 rounded-2xl border border-white/10 bg-white/[0.02] p-4"
                  open={verTarjetas}
                  onToggle={(e) => setVerTarjetas(e.currentTarget.open)}
                >
                  <summary className="cursor-pointer select-none text-sm font-semibold text-white/80">
                    Los {pintados.length - tendencias.size} duelos, tarjeta a tarjeta
                    {/* 17/12/2026 (2.ª vuelta, análisis): cerrado, también dice la cifra clave: cuántos ganamos y cuántos perdemos. */}
                    {(() => {
                      const medidos = duelosVistos.filter((d) => d.veredicto !== "sin-datos" && !tendencias.has(d.def.clave));
                      const aFavor = medidos.filter((d) => (d.conBalon ?? 0) >= UMBRAL_DUELO).length;
                      const enContra = medidos.filter((d) => (d.sinBalon ?? 0) <= -UMBRAL_DUELO).length;
                      return (
                        <span className="ml-1 font-mono text-[12px] font-normal tabular-nums text-white/55">
                          · {aFavor} a favor con nuestro balón · {enContra} en contra con el suyo
                        </span>
                      );
                    })()}
                  </summary>
                {ZONAS.map((z) => (
                  <div key={z.key} className="mt-6">
                    <p className="mb-3 text-xs uppercase tracking-[0.25em] text-white/40">{z.label}</p>
                    <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                      {duelosVistos
                        .filter((d) => d.def.zona === z.key && d.veredicto !== "sin-datos" && !tendencias.has(d.def.clave))
                        .map((d) => (
                          <Tarjeta key={`${d.def.clave}|${d.nuestros.map((j) => j.clave).join(",")}|${d.suyos.map((j) => j.clave).join(",")}`} d={d} activo={elegido === d.def.clave} onElige={() => setElegido(d.def.clave)} equipo={equipoVisto} modo={modo} roboDe={roboDe} huecoDe={huecoDe} regate={regateDelDuelo(d, planoRegate, jugadores ?? [])} delLado={pivoteDelLado(d)} centrales={centralesDelDuelo(d, equipoVisto, jugadores ?? [])} todos={jugadores ?? []} huecoSuyo={huecoSuyo} rematesPie={rematesPie} {...anclasDe(d)} />
                        ))}
                    </div>
                  </div>
                ))}
                </details>

                {/* Los de poca muestra, plegados y al final (10/11/2026, jueces). */}
                {(() => {
                  const pocos = duelosVistos.filter((d) => ZONAS.some((z) => z.key === d.def.zona) && d.veredicto !== "sin-datos" && tendencias.has(d.def.clave));

                  return pocos.length ? (
                    <details className="mt-8 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                      <summary className="cursor-pointer select-none text-sm font-semibold text-white/75">
                        Con pocos minutos: {pocos.length} {pocos.length === 1 ? "duelo" : "duelos"} (menos de 450′ de Wyscout en un lado; pista, no hecho)
                      </summary>
                      <div className="mt-4 grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                        {pocos.map((d) => (
                          <Tarjeta key={`poco-${d.def.clave}`} d={d} activo={elegido === d.def.clave} onElige={() => setElegido(d.def.clave)} equipo={equipoVisto} modo={modo} roboDe={roboDe} huecoDe={huecoDe} regate={regateDelDuelo(d, planoRegate, jugadores ?? [])} delLado={pivoteDelLado(d)} centrales={centralesDelDuelo(d, equipoVisto, jugadores ?? [])} todos={jugadores ?? []} huecoSuyo={huecoSuyo} rematesPie={rematesPie} {...anclasDe(d)} />
                        ))}
                      </div>
                    </details>
                  ) : null;
                })()}

                {/* El rival no juega con nuestro dibujo: quien cae fuera de sitio no tiene pareja y su duelo no se mide. */}
                {fueraDeSitioEn.length > 0 && (
                  <p className="mt-6 text-xs text-white/50">
                    Sin pareja por zona:{" "}
                    {fueraDeSitioEn.map(({ jugador, hueco }) => `${jugador.nombre}, ${puestoNatural(jugador)}, en el hueco de ${(ROTULO_HUECO.get(hueco) ?? hueco).toLowerCase()}`).join("; ")}.
                    En su dibujo no hay ese puesto y el duelo de ese sitio no se mide.
                  </p>
                )}

                {/* «Fuera de la lectura» va en el ⓘ de «Cómo se cuenta» (27/12/2026). */}

                <Explicativo>
                <p className="mt-8 border-t border-white/[0.06] pt-4 text-xs leading-relaxed text-white/55">
                  Cada duelo se mira en los dos sentidos: con el balón nuestro (lo que hace con balón el nuestro contra lo que hace sin
                  balón el suyo: regate contra entrada, desmarque contra anticipación, pase que rompe líneas contra corte, centro
                  contra juego aéreo, remate contra bloqueo…) y con el balón suyo (al revés). Cada métrica va en percentil contra los
                  de su puesto en toda la categoría con al menos 90′ (P100 = el mejor): no se compara en bruto, sino quién es mejor en
                  lo suyo. Diferencia de 15 puntos o más = ventaja en ese enfrentamiento; el duelo es la media de todos (en los duelos por arriba pesa también la altura, 3 puntos por centímetro con un tope de
                  20). Los porcentajes sacados de muy pocas acciones no cuentan. Es una guía para preparar el partido, no un
                  pronóstico.
                </p>
                </Explicativo>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/*  EL CAMPO                                                           */
/* ------------------------------------------------------------------ */

/**
 * Sitio de cada hueco en un campo de 100 × 64, con nosotros atacando hacia la
 * derecha (nuestra derecha queda abajo). El rival es el espejo: su derecha
 * queda arriba, enfrente de nuestro lateral izquierdo.
 */
const SITIO: Record<string, { x: number; y: number }> = {
  por: { x: 5, y: 32 },
  "lat-d": { x: 22, y: 55 },
  "cen-d": { x: 17, y: 41 },
  "cen-i": { x: 17, y: 23 },
  "lat-i": { x: 22, y: 9 },
  "piv-d": { x: 35, y: 40 },
  "piv-i": { x: 35, y: 24 },
  "ban-d": { x: 56, y: 55 },
  media: { x: 57, y: 32 },
  "ban-i": { x: 56, y: 9 },
  del: { x: 71, y: 32 },
};

const espejo = (p: { x: number; y: number }) => ({ x: 100 - p.x, y: 64 - p.y });

/*
| El sitio de un bloque del campograma de /rivals (ataque arriba, fracciones
| del campo) en este campo de 100 × 64, ya en espejo para el rival
| (14/12/2026, 3.ª vuelta). Calibrado con el 4-2-3-1: el portero cae en x 5,
| los centrales en 17, los pivotes en 35 y el delantero en 71, como SITIO.
*/
/** La línea del filtro «Pierna»: cuántos zurdos tiene cada once y quién va a pie cambiado atrás. */
function frasePierna(nuestro: Record<string, JugadorDuelo | undefined>, suyo: Record<string, JugadorDuelo | undefined>, equipo: string) {
  const cuenta = (o: Record<string, JugadorDuelo | undefined>) => Object.values(o).filter((j) => j && pieDe(j.pie) === "Z").length;
  const cambiados = (o: Record<string, JugadorDuelo | undefined>) =>
    Object.entries(o)
      .filter(([h, j]) => j && /^(lat|cen)-/.test(h) && encajeEnBanda(pieDe(j.pie), h) === "cambiado")
      .map(([, j]) => apellidoDe(j!));
  const cn = cambiados(nuestro), cs = cambiados(suyo);
  const sinDato = [...Object.values(nuestro), ...Object.values(suyo)].filter((j) => j && !pieDe(j.pie)).length;
  return `Zurdos: ${cuenta(nuestro)} nuestros y ${cuenta(suyo)} de ${equipo}. A pie cambiado atrás: ${cn.length ? cn.join(", ") : "ninguno nuestro"}; ${cs.length ? `${cs.join(", ")} de ${equipo}` : `ninguno de ${equipo}`}.${sinDato ? ` ${sinDato} sin pie en los datos.` : ""}`;
}

function sitioDelBloque(b: BloqueOnce) {
  return espejo({ x: 5 + ((0.93 - b.anchorY) / 0.83) * 66, y: 4 + b.anchorX * 56 });
}

/** Los huecos de su dibujo que no tiene nuestro 4-2-3-1, por si alguno no trae bloque. */
const SITIO_EXTRA: Record<string, { x: number; y: number }> = { "cen-c": { x: 14, y: 32 }, "del-2": { x: 70, y: 40 } };
const sitioDelHueco = (hueco: string) => SITIO[hueco] ?? SITIO_EXTRA[hueco] ?? { x: 50, y: 32 };

function Campo({
  pierna = false,
  once,
  suyo,
  sitiosSuyos = {},
  duelos,
  dorsalNuestro,
  tendencias,
  equipo,
  elegido,
  onElige,
  enRojo,
}: {
  /** Filtro «Pierna» (02/01/2027): fichas del color de su pie y anillo en centrales y laterales a pie cambiado. */
  pierna?: boolean;
  once: Record<string, JugadorDuelo | undefined>;
  suyo: Record<string, JugadorDuelo | undefined>;
  /** El sitio de cada hueco suyo en SU dibujo (100 × 64, ya en espejo); sin él, el espejo de nuestro hueco. */
  sitiosSuyos?: Record<string, { x: number; y: number }>;
  duelos: ResultadoDuelo[];
  dorsalNuestro: Map<string, string>;
  tendencias: Set<string>;
  equipo: string;
  elegido: string | null;
  onElige: (clave: string) => void;
  /** Duelos lateral–extremo con su extremo desequilibrante y nuestro lateral por debajo de su media (17/11/2026). */
  enRojo?: Set<string>;
}) {
  const estrecho = useSyncExternalStore(suscribeEstrecho, esEstrecho, anchoServidor);
  const [tocada, setTocada] = useState<string | null>(null);
  /* 27/11/2026 (ronda 10, fútbol y marketing): en el móvil, el campo a pantalla completa con un toque. */
  const [grande, setGrande] = useState(false);
  /* El nombre en el campo abre su ficha sin recargar (16/11/2026, ronda 18). */
  const router = useRouter();
  const K = 8;
  const px = (p: { x: number; y: number }) => ({ x: p.x * K, y: p.y * K });
  const W = 100 * K;
  const H = 64 * K;
  const linea = "rgba(255,255,255,0.16)";
  /*
  | 14/12/2026 (2.ª vuelta, análisis y marketing): dos fichas a menos de 6 % del
  | campo (su DC sobre nuestro MP) se tapaban. La suya se aparta en vertical lo
  | justo para que los dos círculos se vean enteros; las rayas van a donde queda.
  */
  /* 14/12/2026 (3.ª vuelta): los suyos, en su dibujo (`sitiosSuyos`); los huecos de su dibujo sin par en el nuestro («cen-c», «del-2») también. */
  const huecosSuyos = Object.keys(suyo).filter((h) => suyo[h]);
  const sitioBaseSuyo = (hueco: string) => px(sitiosSuyos[hueco] ?? espejo(sitioDelHueco(hueco)));
  const sitioSuyo = (() => {
    const nuestros = HUECOS.filter((h) => once[h.clave]).map((h) => px(SITIO[h.clave]));
    const mapa = new Map<string, { x: number; y: number }>();
    for (const h of huecosSuyos) {
      const p = sitioBaseSuyo(h);
      const cerca = nuestros.find((n) => Math.hypot(n.x - p.x, n.y - p.y) < 44);
      if (cerca) {
        const dx = p.x - cerca.x;
        const dy = Math.sqrt(Math.max(0, 44 * 44 - dx * dx));
        mapa.set(h, { x: p.x, y: cerca.y + (p.y >= cerca.y ? dy : -dy) });
      } else mapa.set(h, p);
    }
    return (hueco: string) => mapa.get(hueco) ?? sitioBaseSuyo(hueco);
  })();

  /* El duelo medular (pivotes contra pivotes) se dibuja en el centro y no con cuatro rayas cruzadas. */
  const lineas = duelos.flatMap((d) =>
    d.def.nuestros.flatMap((hn) =>
      d.def.suyos
        .filter((hs) => d.def.tipo !== "medio-medio" && suyo[hs])
        .map((hs) => ({ d, a: px(SITIO[hn]), b: sitioSuyo(hs), clave: `${d.def.clave}-${hn}-${hs}` })),
    ),
  );

  /*
  | ANTICOLISIÓN DE LOS NOMBRES (16/11/2026, ronda 17): en pareja se pisaban
  | (Sergio sobre Núñez, Javi Mier sobre Pol). Cada rótulo se aparta 20 px más
  | (los nuestros hacia abajo, los suyos hacia arriba) mientras choque con otro.
  */
  const desplaza = (() => {
    const rotulos = [
      ...HUECOS.map((h) => ({ key: `n-${h.clave}`, j: once[h.clave], p: px(SITIO[h.clave]), nuestro: true })),
      ...huecosSuyos.map((h) => ({ key: `s-${h}`, j: suyo[h], p: sitioSuyo(h), nuestro: false })),
    ].filter((r) => r.j);
    /*
    | 20/11/2026 (los tres jueces): seguían pisándose Flakus, Mario y Sergio, y
    | Palmberg, Pol y Carvajal. Ahora el rótulo también esquiva los círculos de
    | las fichas (no sólo otros rótulos), prueba hasta cinco alturas y, si no
    | cabe, se aparta de lado; y se mide con la letra de 20 px más el halo.
    */
    const circulos = rotulos.map((r) => r.p);
    const puestos: { x: number; y: number; w: number }[] = [];
    const salida = new Map<string, { dx: number; dy: number; texto?: string }>();
    /*
    | 27/12/2026 (los tres jueces): «Cestero» quedaba junto al 7 de Ribeiro y
    | «Javi Navarro» se salía por la izquierda: el rótulo se apartaba de lado y
    | acababa al lado de otra ficha. Ahora va SIEMPRE pegado a la suya: debajo o
    | encima (un escalón más como mucho); si no cabe, el nombre se acorta; y no
    | sale del campo por los lados.
    */
    const anchoDe = (t: string) => t.length * 13 + 18;
    const dentro = (x: number, w: number) => Math.max(-20 + w / 2, Math.min(W + 20 - w / 2, x)) - x;
    for (const r of rotulos) {
      const nombre = apellidoDe(r.j!);
      const corto = nombre.length > 7 ? `${nombre.slice(0, 6)}.` : nombre;
      const lados = r.nuestro ? [44, -28] : [-28, 44];
      const alturas = [lados[0], lados[1], lados[0] + (lados[0] > 0 ? 22 : -22), lados[1] + (lados[1] > 0 ? 22 : -22)];
      const choca = (x: number, y: number, w: number) =>
        puestos.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 && Math.abs(o.y - y) < 26) ||
        circulos.some((c) => c !== r.p && Math.abs(c.x - x) < w / 2 + 19 && y - 16 < c.y + 19 && y + 4 > c.y - 19);
      let elegido: { dx: number; dy: number; texto?: string; w: number } | null = null;
      for (const texto of corto === nombre ? [nombre] : [nombre, corto]) {
        const w = anchoDe(texto);
        const dx = dentro(r.p.x, w);
        const dy = alturas.find((a) => !choca(r.p.x + dx, r.p.y + a, w));
        if (dy !== undefined) {
          elegido = { dx, dy, texto: texto === nombre ? undefined : texto, w };
          break;
        }
      }
      if (!elegido) {
        const w = anchoDe(corto);
        elegido = { dx: dentro(r.p.x, w), dy: lados[0], texto: corto === nombre ? undefined : corto, w };
      }
      puestos.push({ x: r.p.x + elegido.dx, y: r.p.y + elegido.dy, w: elegido.w });
      salida.set(r.key, { dx: elegido.dx, dy: elegido.dy, texto: elegido.texto });
    }
    return salida;
  })();

  const ficha = (j: JugadorDuelo | undefined, p: { x: number; y: number }, nuestro: boolean, key: string, estrecho: boolean) => {
    const { x, y } = nuestro ? px(p) : sitioSuyo(key.slice(2));
    /* En el móvil, el número (el dorsal; sin él, el puesto) y el nombre sólo de la ficha tocada. */
    const numero = j ? (nuestro ? (j.fichaId ? dorsalNuestro.get(j.fichaId) : undefined) : j.dorsal) : undefined;
    const hueco = key.slice(2);
    const enCirculo = j ? (estrecho ? numero || CORTO_HUECO[hueco] || "" : nuestro ? CORTO_HUECO[hueco] || "" : j.dorsal || "") : "?";
    return (
      <g key={key} onClick={estrecho && j ? () => setTocada((t) => (t === key ? null : key)) : undefined} className={estrecho && j ? "cursor-pointer" : undefined}>
        {/* 07/11/2026: letra más grande (en el móvil el campo se desliza y no baja de 680 px de ancho: ≥12 px reales). */}
        {pierna && j ? (
          (() => {
            const pie = pieDe(j.pie);
            const cambiado = /^(lat|cen)-/.test(hueco) && encajeEnBanda(pie, hueco) === "cambiado";
            return (
              <>
                <circle cx={x} cy={y} r={19} fill={COLOR_PIE[pie ?? "nada"]} stroke={nuestro ? ORO_CAMPO : "rgba(0,0,0,0.4)"} strokeWidth={nuestro ? 4 : 1}>
                  <title>{`${j.nombre}: ${pie === "Z" ? "zurdo" : pie === "D" ? "diestro" : pie === "ambas" ? "las dos piernas" : "pie sin dato"}${cambiado ? ` · a pie cambiado (${ladoDelHueco(hueco) === "D" ? "en la derecha" : "en la izquierda"})` : ""}`}</title>
                </circle>
                {cambiado && <circle cx={x} cy={y} r={26} fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth={3} strokeDasharray="5 4" pointerEvents="none" />}
              </>
            );
          })()
        ) : (
          <circle cx={x} cy={y} r={19} fill={nuestro ? ORO_CAMPO : "rgba(255,255,255,0.88)"} stroke="rgba(0,0,0,0.4)" strokeWidth={1} />
        )}
        <text x={x} y={y + 7} textAnchor="middle" className="text-[27px] sm:text-[17px]" fontWeight={700} fill="#0B0F14">
          {enCirculo}
        </text>
        {j && !estrecho && (
          /* Los nuestros debajo y los suyos encima: en pareja ya no se pisan (16/11/2026, ronda 17). */
          <text
            x={x + (desplaza.get(key)?.dx ?? 0)}
            y={y + (desplaza.get(key)?.dy ?? (nuestro ? 44 : -28))}
            textAnchor="middle"
            className="cursor-pointer text-[25px] hover:underline sm:text-[20px]"
            fill={nuestro ? ORO_CAMPO : "rgba(255,255,255,0.92)"}
            /* Halo del color del césped (20/11/2026): se lee aunque pase por una raya o roce otro nombre, también en modo día. */
            stroke="#0c2416"
            strokeWidth={5}
            strokeLinejoin="round"
            paintOrder="stroke"
            fontWeight={600}
            role="link"
            onClick={() => router.push(fichaDe(j, nuestro, equipo))}
          >
            <title>{nuestro ? `La ficha de ${j.nombre}` : `Los vídeos y la ficha de ${j.nombre}`}</title>
            {desplaza.get(key)?.texto ?? apellidoDe(j)}
          </text>
        )}
      </g>
    );
  };

  const lienzo = (estrecho: boolean, enGrande = false) => (
    <svg viewBox={`-24 -40 ${W + 48} ${H + 84}`} preserveAspectRatio="xMidYMid meet" className="h-auto w-full" style={enGrande ? undefined : { maxHeight: "max(300px, calc(100vh - 330px))" }} role="img" aria-label="Duelos en el campo">
      <rect x={0} y={0} width={W} height={H} rx={10} fill="#12301f" />
      {[...Array(10)].map((_, i) => (
        <rect key={i} x={(i * W) / 10} y={0} width={W / 10} height={H} fill={i % 2 ? "rgba(255,255,255,0.025)" : "transparent"} />
      ))}
      <rect x={8} y={8} width={W - 16} height={H - 16} fill="none" stroke={linea} strokeWidth={2} />
      <line x1={W / 2} x2={W / 2} y1={8} y2={H - 8} stroke={linea} strokeWidth={2} />
      <circle cx={W / 2} cy={H / 2} r={60} fill="none" stroke={linea} strokeWidth={2} />
      <rect x={8} y={H / 2 - 130} width={120} height={260} fill="none" stroke={linea} strokeWidth={2} />
      <rect x={W - 128} y={H / 2 - 130} width={120} height={260} fill="none" stroke={linea} strokeWidth={2} />

      {lineas.map(({ d, a, b, clave }) => {
        const es = elegido === d.def.clave;
        return (
          <g key={clave} className="cursor-pointer" onClick={() => onElige(d.def.clave)}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={18} />
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={enRojo?.has(d.def.clave) ? ROJO_ALERTA : COLOR[d.veredicto]}
              strokeWidth={es ? 6 : 4}
              strokeLinecap="round"
              opacity={pierna ? 0.25 : elegido && !es ? 0.35 : 0.95}
            >
              <title>{`${d.def.titulo}: ${ROTULO[d.veredicto]}${d.balance !== null ? ` (${firmaN(d.balance)})` : ""}${enRojo?.has(d.def.clave) ? " · doblar la vigilancia: su extremo desborda y nuestro lateral gana menos duelos que la media" : ""}`}</title>
            </line>
          </g>
        );
      })}

      {/* La medular ya no va sobre el césped (tapaba a Leiva, 16/11/2026): su cifra está en la leyenda de debajo. */}

      {HUECOS.map((h) => ficha(once[h.clave], SITIO[h.clave], true, `n-${h.clave}`, estrecho))}
      {huecosSuyos.map((h) => ficha(suyo[h], sitioBaseSuyo(h), false, `s-${h}`, estrecho))}
    </svg>
  );

  return (
    /* Encajado al ancho (10/11/2026, jueces): a 390 px se cortaba por la derecha y había que deslizarlo.
       Las letras crecen en el móvil para que, escaladas, sigan por encima de 11 px. */
    /* En el móvil, la lista de parejas va primero y el campo de apoyo (16/11/2026, ronda 18, análisis). */
    <div className="mt-3 flex min-w-0 flex-col">
    {lienzo(estrecho)}
    {/*
      27/11/2026 (ronda 10): a 390 px el campo es de apoyo y sus letras quedan
      pequeñas. Con un toque se abre a pantalla completa, con los nombres y el
      dorsal a su tamaño (el lienzo, a 960 px de ancho, se desliza de lado).
    */}
    {estrecho && (
      <button
        type="button"
        onClick={() => setGrande(true)}
        className="mt-2 self-start rounded-full border border-white/15 px-3 py-1.5 text-[13px] font-semibold"
        style={{ color: ORO }}
      >
        Ver el campo en grande, con los nombres
      </button>
    )}
    {grande && (
      <div className="modal-veil fixed inset-0 z-[70] flex flex-col p-2" role="dialog" aria-modal="true" aria-label="Duelos en el campo, a pantalla completa">
        <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 p-2" style={{ background: "#0c2416" }}>
          <div className="flex items-center justify-between gap-2 px-1 pb-2">
            <p className="text-[13px] font-semibold" style={{ color: "rgba(255,255,255,0.92)" }}>
              Nosotros, hacia la derecha · desliza de lado y toca un nombre para su ficha
            </p>
            <button
              type="button"
              onClick={() => setGrande(false)}
              className="shrink-0 rounded-full border px-3 py-1 text-[13px] font-semibold"
              style={{ color: ORO_CAMPO, borderColor: "rgba(200,169,107,0.5)" }}
            >
              Cerrar
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto">
            <div style={{ width: 960 }}>{lienzo(false, true)}</div>
          </div>
        </div>
      </div>
    )}
    {/*
    | En el móvil, sólo el número en la ficha y debajo las parejas con su cifra (16/11/2026, ronda 17).
    | 27/12/2026 (los tres jueces): a 390 px los nombres se partían palabra a palabra y el minutaje
    | se montaba encima. Ahora cada pareja en tres renglones a todo el ancho (nombres, saldo y
    | minutos), y la lista va después del campo y plegada: lo primero es el campo.
    */}
    {estrecho && (
      <details className="order-last mt-3 min-w-0 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[13px] text-white/80">
        <summary className="cursor-pointer select-none font-semibold text-white/85">
          Las {duelos.filter((d) => d.veredicto !== "sin-datos").length} parejas, una a una
        </summary>
        <ul className="mt-2 space-y-2.5">
          {duelos
            .filter((d) => d.veredicto !== "sin-datos")
            .map((d) => (
              <li key={d.def.clave} className="min-w-0 border-t border-white/[0.06] pt-2 first:border-t-0 first:pt-0">
                <button type="button" onClick={() => onElige(d.def.clave)} className="block w-full min-w-0 text-left">
                  <span className="block min-w-0 break-words">
                    <b style={{ color: ORO }}>{d.nuestros.map((j) => apellidoDe(j)).join(" y ")}</b> <span className="text-white/55">vs</span> {d.suyos.map((j) => apellidoDe(j)).join(" y ")}
                  </span>
                  {/* Las dos cifras de cada momento, las mismas de «Qué hacemos» y de las tarjetas (16/11/2026, ronda 17). */}
                  <span className="mt-0.5 block tabular-nums">
                    {tendencias.has(d.def.clave) ? (
                      <span className="text-white/55">tendencia, poca muestra</span>
                    ) : (
                      <>
                        <b style={{ color: (d.conBalon ?? 0) >= 0 ? MEJOR : PEOR }}>{firmaN(d.conBalon)}</b> <span className="text-white/50">con balón</span> · <b style={{ color: (d.sinBalon ?? 0) >= 0 ? MEJOR : PEOR }}>{firmaN(d.sinBalon)}</b> <span className="text-white/50">sin él</span>
                      </>
                    )}
                  </span>
                  <span className="mt-0.5 block break-words text-[12px] text-white/55">{minutajeDe(d)}</span>
                </button>
              </li>
            ))}
        </ul>
      </details>
    )}
    {estrecho && (
      <p className="mt-1.5 min-h-[1.25rem] text-[13px] text-white/70" aria-live="polite">
        {(() => {
          const [lado, hueco] = (tocada ?? "").split(/-(.+)/);
          const j = lado === "n" ? once[hueco] : lado === "s" ? suyo[hueco] : undefined;
          if (!j) return "Toca una ficha para ver quién es.";
          return (
            <>
              {`${lado === "n" ? "Castilla" : equipo}: ${j.nombre}, ${puestoDelHueco(hueco) || puestoNatural(j)} · `}
              <Link href={fichaDe(j, lado === "n", equipo)} className="font-semibold text-[#C8A96B] hover:underline">
                Su ficha →
              </Link>
            </>
          );
        })()}
      </p>
    )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LAS CLAVES                                                         */
/* ------------------------------------------------------------------ */

/** Los minutos de quien menos ha jugado, contando sólo a los cruzados con Wyscout: sin fila no hay percentil. */
function baseDe(d: ResultadoDuelo) {
  const lado = (l: JugadorDuelo[]) => {
    const con = l.filter((j) => j.wyscout);

    return { min: con.length ? Math.min(...con.map((j) => j.minutos || 0)) : 0, solo: con.length < l.length && con.length === 1 ? apellidoDe(con[0]) : "" };
  };
  const n = lado(d.nuestros);
  const s = lado(d.suyos);
  const partes = [
    n.min > 0 ? `${n.min}′${n.solo ? ` (sólo ${n.solo})` : ""} los nuestros` : "",
    s.min > 0 ? `${s.min}′${s.solo ? ` (sólo ${s.solo})` : ""} los suyos` : "",
  ].filter(Boolean);

  /* Quien no tiene minutos en Wyscout ya no entra en la media: se dice quién (10/11/2026, jueces). */
  const sin = (d.sinMinutos ?? []).map((j) => apellidoDe(j));

  return {
    /* «999′ / 885′»: los de quien menos ha jugado de cada lado (16/11/2026, marketing). */
    corto: n.min > 0 && s.min > 0 ? `${n.min}′ / ${s.min}′` : "",
    poca: (n.min > 0 && n.min < MINUTOS_MUESTRA) || (s.min > 0 && s.min < MINUTOS_MUESTRA) || n.min === 0 || s.min === 0,
    /* Con la fuente escrita (07/11/2026): Plantillas rivales cuenta los minutos de BeSoccer.
       Son los minutos de ESTOS jugadores; la población del percentil (cabecera) es todo su puesto con 90′ o más. */
    texto: [
      partes.length ? `Minutos en Wyscout de quien menos ha jugado: ${partes.join(" · ")}` : "",
      sin.length ? `${sin.join(" y ")}, sin minutos en Wyscout: fuera de la media` : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

/** Dos percentiles en una regla de 0 a 100: el nuestro en oro, el suyo en blanco (10/11/2026, jueces). */
function BarraDosExtremos({ titulo, nuestro, suyo }: { titulo: string; nuestro: number | null; suyo: number | null }) {
  if (nuestro === null || suyo === null) return null;

  const [a, b] = nuestro <= suyo ? [nuestro, suyo] : [suyo, nuestro];

  return (
    <span className="mt-1 grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-2 text-[13px] text-white/70">
      <span className="break-words leading-tight" title={titulo}>{titulo}</span>
      <span className="relative h-2 rounded-full bg-white/[0.07]" aria-hidden>
        <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-white/30" style={{ left: `${a}%`, width: `${b - a}%` }} />
        <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${nuestro}%`, background: ORO }} />
        <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/30 bg-white" style={{ left: `${suyo}%` }} />
      </span>
      <span className="font-mono text-[12px] tabular-nums">
        <b style={{ color: ORO }} className={nuestro >= suyo ? "font-extrabold" : "font-normal"}>P{nuestro}</b> · <span className={suyo > nuestro ? "font-bold text-white/90" : ""}>P{suyo}</span>
      </span>
    </span>
  );
}

function Claves({
  titulo,
  equipo,
  huecoDe,
  lista,
  sentido,
  color,
  vacio,
  onElige,
  contraria = [],
  pocos = [],
}: {
  titulo: string;
  equipo: string;
  huecoDe: Map<string, string>;
  lista: ResultadoDuelo[];
  /** Los que también entrarían pero con menos de 450′ en un lado: plegados debajo. */
  pocos?: ResultadoDuelo[];
  sentido: "con" | "sin";
  color: string;
  vacio: string;
  onElige: (clave: string) => void;
  /** La otra caja: un duelo que sale en las dos se dice como uno solo, no como una contradicción. */
  contraria?: ResultadoDuelo[];
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4" style={{ borderTopColor: color, borderTopWidth: 3 }}>
      {/* 17/12/2026 (estilo visual común): título en tinta, la leyenda en una sola regla por bloque y el resto al ⓘ (antes, una cabecera de tabla en cada fila que en el móvil se partía en tres líneas). */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-sm font-semibold text-white">{titulo}</p>
        <InfoTip etiqueta={`Cómo se lee: ${titulo}`}>
          Cada fila es un enfrentamiento: el punto oro es el nuestro y el blanco el suyo, en percentil de su puesto (0 a 100); a la derecha, los dos percentiles. Bajo los nombres, los minutos en Wyscout del que menos ha jugado, nuestro / suyo.
        </InfoTip>
        <span className="ml-auto inline-flex items-center gap-2 font-mono text-[11px] tabular-nums text-white/55" aria-hidden>
          <span><span style={{ color: ORO }}>●</span> nuestro</span>
          <span><span className="text-white/80">●</span> suyo</span>
          <span>P0–100</span>
        </span>
      </div>
      {lista.length === 0 ? (
        <p className="mt-2 text-sm text-white/45">{vacio}</p>
      ) : (
        <FilasClaves equipo={equipo} lista={lista} sentido={sentido} color={color} contraria={contraria} onElige={onElige} huecoDe={huecoDe} />
      )}
      {pocos.length > 0 && (
        <details className="mt-3 border-t border-white/[0.06] pt-2">
          <summary className="cursor-pointer select-none text-xs font-semibold text-white/55 hover:text-white">
            Con pocos minutos: {pocos.length} {pocos.length === 1 ? "duelo más" : "duelos más"}
          </summary>
          <FilasClaves equipo={equipo} lista={pocos} sentido={sentido} color={color} contraria={contraria} onElige={onElige} huecoDe={huecoDe} />
        </details>
      )}
    </div>
  );
}

function FilasClaves({
  equipo,
  lista,
  sentido,
  color,
  contraria,
  onElige,
}: {
  equipo: string;
  huecoDe: Map<string, string>;
  lista: ResultadoDuelo[];
  sentido: "con" | "sin";
  color: string;
  contraria: ResultadoDuelo[];
  onElige: (clave: string) => void;
}) {
  return (
        <ul className="mt-2 space-y-2.5">
          {/* Por la cifra que se ve (29/10/2026): con la poca muestra al final salía −21 antes que −34; la poca muestra ya lleva su aviso. */}
          {[...lista].sort((a, b) => Math.abs(b.bloques.find((x) => x.sentido === sentido)?.balance ?? 0) - Math.abs(a.bloques.find((x) => x.sentido === sentido)?.balance ?? 0)).map((d) => {
            /* 29/10/2026: ya no se recortan a cuatro: la leyenda de arriba cuenta los mismos duelos que la caja enseña. */
            const bloque = d.bloques.find((b) => b.sentido === sentido);
            const valor = bloque?.balance ?? null;
            const marcadas = (bloque?.facetas ?? []).filter((f) => f.veredicto === (sentido === "con" ? "ventaja" : "desventaja"));
            const tambien = contraria.some((o) => o.def.clave === d.def.clave);
            /* Los minutos de quien menos ha jugado en cada lado: de ahí sale el percentil. */
            const base = baseDe(d);
            const pocaMuestra = base.poca;
            return (
            <li key={d.def.clave}>
              <button
                type="button"
                onClick={() => {
                  onElige(d.def.clave);
                  document.getElementById(`duelo-${d.def.clave}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
                className={`w-full text-left ${pocaMuestra ? "opacity-70" : ""}`}
              >
                {/*
                  Ronda 20 (17/11/2026, análisis): sin nombres, «nuestro extremo
                  izquierdo vs su lateral derecho» y «nuestro extremo derecho vs su
                  lateral izquierdo» se confundían de una caja a otra. Arriba los
                  jugadores y la cifra con sus minutos, en la misma línea; el
                  puesto, debajo y en pequeño.
                */}
                <span className="flex min-w-0 items-baseline justify-between gap-2 text-sm text-white/90">
                  <b className="min-w-0 break-words font-semibold">
                    {d.nuestros.map((j) => apellidoDe(j)).join(" y ")} <span className="font-normal text-white/50">vs</span> {d.suyos.map((j) => apellidoDe(j)).join(" y ")}
                  </b>
                  {/* Con poca muestra, la cifra va en gris y con el aviso pegado (30/10/2026). */}
                  <span className="shrink-0 text-right">
                    <b
                      className="font-mono tabular-nums"
                      style={{ color: pocaMuestra ? "var(--rmcf-muted, #9CA3AF)" : color }}
                      title={tambien ? `Con el balón nuestro ${firmaN(d.conBalon)}; con el suyo ${firmaN(d.sinBalon)}` : undefined}
                    >
                      {firmaN(valor)}
                      {pocaMuestra && <span className="ml-1 text-xs font-normal">· tendencia</span>}
                    </b>
                  </span>
                </span>
                {/* 14/12/2026 (3.ª vuelta, fútbol): el minutaje con nombre, legible, bajo los nombres. */}
                <span className="mt-0.5 block text-[12px] tabular-nums text-white/60" title={base.texto}>{minutajeDe(d)}</span>
                <span className="mt-0.5 block text-[12px] text-white/50">
                  {d.def.titulo} · {sentido === "con" ? "con balón nuestro" : "con balón suyo"}
                </span>
                {/* Una regla por enfrentamiento: la distancia se ve sin leer (10/11/2026, jueces). */}
                {marcadas.length ? (
                  <span className="mt-1 block">
                    {marcadas.map((f) => (
                      <BarraDosExtremos key={f.titulo} titulo={f.titulo} nuestro={f.nuestro} suyo={f.suyo} />
                    ))}
                  </span>
                ) : (
                  <span className="mt-0.5 block break-words text-xs text-white/50">Ventaja repartida, sin un enfrentamiento que se despegue.</span>
                )}
                {pocaMuestra && (
                  <span className="mt-1 block text-xs font-semibold" style={{ color: ORO }}>
                    tendencia: menos de {MINUTOS_MUESTRA}′ en un lado
                  </span>
                )}
              </button>
              {/* Su ficha y sus vídeos a un toque (17/11/2026, ronda 20, marketing); 17/12/2026 (estilo visual común, análisis: «un único enlace por duelo»): todas, en un «⋯». */}
              <span className="mt-1 flex justify-end">
                <Desplegable boton={<><MoreHorizontal size={14} /><span className="text-[11px]">Fichas</span></>} etiqueta={`Fichas y vídeo: ${d.nuestros.map((j) => apellidoDe(j)).join(" y ")} vs ${d.suyos.map((j) => apellidoDe(j)).join(" y ")}`} ancho={240}>
                  {(cierra) => (
                    <>
                      {/* También la nuestra (20/11/2026, jueces de fútbol): «Aguado: su ficha», en Individual. */}
                      {d.nuestros.map((j) => (
                        <Link key={`n-${j.clave}`} href={fichaDe(j, true, equipo)} onClick={cierra} role="menuitem" className="block rounded-lg px-2.5 py-2 text-white/80 hover:bg-white/[0.06] hover:text-white">
                          {apellidoDe(j)}: su ficha
                        </Link>
                      ))}
                      {d.suyos.map((j) => (
                        <Link key={j.clave} href={fichaDe(j, false, equipo)} onClick={cierra} role="menuitem" className="block rounded-lg px-2.5 py-2 text-white/85 hover:bg-white/[0.06] hover:text-white">
                          {apellidoDe(j)}: su ficha y vídeo
                        </Link>
                      ))}
                    </>
                  )}
                </Desplegable>
              </span>
            </li>
            );
          })}
        </ul>
  );
}

/* ------------------------------------------------------------------ */
/*  LOS DOS ONCES, HUECO A HUECO                                       */
/* ------------------------------------------------------------------ */

function LadoOnce({
    lado,
    titulo,
    fuente,
    lista,
    once,
    aMano,
    cambia,
    deshaz,
  }: {
    lado: "nuestro" | "suyo";
    titulo: string;
    fuente: string;
    lista: JugadorDuelo[];
    once: Record<string, JugadorDuelo | undefined>;
    aMano: DuelosDoc;
    cambia: (lado: "nuestro" | "suyo", hueco: string, clave: string) => void;
    deshaz: (lado: "nuestro" | "suyo") => void;
  }) {
    const porPuesto = PUESTOS.map((p) => ({ p, gente: lista.filter((j) => j.puesto === p.key).sort((a, b) => b.minutos - a.minutos) }));
    const tocados = Object.keys(aMano[lado]).length;
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-semibold">{titulo}</p>
          {tocados > 0 && (
            <button type="button" onClick={() => deshaz(lado)} className="inline-flex items-center gap-1 text-xs text-[#C8A96B] hover:underline">
              <RotateCcw size={11} /> Volver a la propuesta ({tocados} {tocados === 1 ? "cambio" : "cambios"})
            </button>
          )}
        </div>
        <Explicativo>
          <p className="mt-0.5 text-xs text-white/40">{fuente}</p>
        </Explicativo>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {HUECOS.map((h) => {
            const j = once[h.clave];
            return (
              <label key={h.clave} className="flex items-center gap-2 text-xs">
                <span className="w-28 shrink-0 text-white/45">{h.rotulo}</span>
                <select
                  value={aMano[lado][h.clave] === HUECO_VACIO ? HUECO_VACIO : j?.clave ?? ""}
                  onChange={(e) => cambia(lado, h.clave, e.target.value)}
                  className={`min-w-0 flex-1 rounded-lg border bg-white/[0.04] px-2 py-1.5 text-white ${
                    aMano[lado][h.clave] ? "border-[#C8A96B]/60" : "border-white/10"
                  }`}
                >
                  <option value="" className="bg-[#11161C]">
                    {aMano[lado][h.clave] ? "↺ Volver a la propuesta" : "Propuesta"}
                  </option>
                  <option value={HUECO_VACIO} className="bg-[#11161C]">
                    Nadie (hueco vacío)
                  </option>
                  {porPuesto.map(({ p, gente }) =>
                    gente.length ? (
                      <optgroup key={p.key} label={p.label} className="bg-[#11161C]">
                        {gente.map((g) => (
                          <option key={g.clave} value={g.clave} className="bg-[#11161C]">
                            {g.dorsal ? `${g.dorsal}. ` : ""}
                            {[g.nombre, puestoVisible(g), g.minutos ? `${g.minutos}′` : ""].filter(Boolean).join(" · ")}
                          </option>
                        ))}
                      </optgroup>
                    ) : null,
                  )}
                </select>
              </label>
            );
          })}
        </div>
      </div>
    );
  }

function Alineaciones({
  nuestros,
  suyos,
  onceNuestro,
  onceSuyo,
  fuenteNuestra,
  fuenteSuya,
  equipo,
  aMano,
  cambia,
  deshaz,
}: {
  nuestros: JugadorDuelo[];
  suyos: JugadorDuelo[];
  onceNuestro: Record<string, JugadorDuelo | undefined>;
  onceSuyo: Record<string, JugadorDuelo | undefined>;
  fuenteNuestra: string;
  fuenteSuya: string;
  equipo: string;
  aMano: DuelosDoc;
  cambia: (lado: "nuestro" | "suyo", hueco: string, clave: string) => void;
  deshaz: (lado: "nuestro" | "suyo") => void;
}) {
  const [abierto, setAbierto] = useState(false);

  return (
    <div className="mt-6">
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2 text-sm text-white/75 transition hover:bg-white/[0.06]"
      >
        {abierto ? "Ocultar los dos onces" : "Cambiar los onces, hueco a hueco"}
      </button>
      {abierto && (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <LadoOnce aMano={aMano} cambia={cambia} deshaz={deshaz} lado="nuestro" titulo="Nuestro once" fuente={`${fuenteNuestra}. Lo cambiado aquí se guarda para este rival y manda sobre esa propuesta; «Volver a la propuesta» lo devuelve a ella.`} lista={nuestros} once={onceNuestro} />
          <LadoOnce aMano={aMano} cambia={cambia} deshaz={deshaz} lado="suyo" titulo={`Once de ${equipo}`} fuente={fuenteSuya} lista={suyos} once={onceSuyo} />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  UN DUELO                                                           */
/* ------------------------------------------------------------------ */

/** Qué se mira: con el balón nuestro, con el suyo, o los dos. */
type Modo = "nuestro" | "suyo" | "ambos";

const nombresDe = (lista: JugadorDuelo[]) => lista.map(apellidoDe).join(" y ") || "nadie";

const verbo = (lista: JugadorDuelo[], singular: string) => (lista.length > 1 ? `${singular}n` : singular);

/**
 * Los bloques de un duelo (06/10/2026): cada uno dice arriba, sin tener que
 * pensarlo, QUIÉN TIENE EL BALÓN y quién ataca y quién defiende, y cada
 * enfrentamiento dice quién lo gana.
 */
function bloquesDe(d: ResultadoDuelo, modo: Modo, equipo: string, roboDe: Map<string, RoboJugador>) {
  const visibles = d.bloques.filter(
    (b) =>
      /* Por arriba sin percentil aéreo de los dos lados (29/10/2026): el bloque salía con los rótulos y nada; queda la línea de altura media. */
      !(b.sentido === "aire" && !b.facetas.some((f) => f.diferencia !== null)) &&
      (modo === "ambos" || b.sentido === "aire" || (modo === "nuestro" ? b.sentido === "con" : b.sentido === "sin")),
  );

  return (
    <div className="space-y-4">
      {visibles.map((b) => {
        const nuestroBalon = b.sentido === "con";
        const aire = b.sentido === "aire";
        const fondo = aire ? tinta(0.08) : nuestroBalon ? "rgba(200,169,107,0.16)" : "rgba(232,106,90,0.16)";
        const tono = aire ? tinta(0.7) : nuestroBalon ? ORO : PEOR;

        return (
          <div key={b.sentido} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wider" style={{ background: fondo, color: tono }}>
                <CircleDot size={11} />
                {aire ? "Balón dividido · por arriba" : nuestroBalon ? "Balón: Castilla" : `Balón: ${equipo}`}
              </span>
              {b.balance !== null && (
                <span className="text-xs font-semibold tabular-nums" style={{ color: textoDe(COLOR[b.veredicto]) }}>
                  {ROTULO_CORTO[b.veredicto]} {firmaN(b.balance)}
                </span>
              )}
            </div>
            {!aire && (
              <p className="mt-1.5 text-xs text-white/55">
                {nuestroBalon ? (
                  <>
                    <b className="text-[#C8A96B]">{nombresDe(d.nuestros)}</b> {verbo(d.nuestros, "ataca")} con el balón ·{" "}
                    <b className="text-white/85">{nombresDe(d.suyos)}</b> {verbo(d.suyos, "defiende")}
                  </>
                ) : (
                  <>
                    <b className="text-white/85">{nombresDe(d.suyos)}</b> {verbo(d.suyos, "ataca")} con el balón ·{" "}
                    <b className="text-[#C8A96B]">{nombresDe(d.nuestros)}</b> {verbo(d.nuestros, "defiende")}
                  </>
                )}
              </p>
            )}

            <div className="mt-2 flex justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-white/55">
              <span className="min-w-0">Castilla · {aire ? "por arriba" : nuestroBalon ? "con balón" : "sin balón"}</span>
              <span className="min-w-0 text-right">{equipo} · {aire ? "por arriba" : nuestroBalon ? "sin balón" : "con balón"}</span>
            </div>

            <FacetasRecortadas
              items={b.facetas.filter((f) => f.nuestro !== null && f.suyo !== null).map((f) => ({
                diff: Math.abs((f.nuestro ?? 0) - (f.suyo ?? 0)),
                key: f.titulo,
                nodo: (() => {
                const gana =
                  f.veredicto === "ventaja"
                    ? { texto: `gana ${nombresDe(d.nuestros)}`, color: MEJOR }
                    : f.veredicto === "desventaja"
                      ? { texto: `gana ${nombresDe(d.suyos)}`, color: PEOR }
                      : f.veredicto === "parejo"
                        ? { texto: "igualado", color: tinta(0.45) }
                        : { texto: "sin datos", color: tinta(0.3) };

                return (
                  <div title={`${f.explica}\n${f.frase}`}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="w-10 tabular-nums" style={{ color: f.nuestro === null ? tinta(0.3) : ORO }}>
                        {f.nuestro === null ? "—" : `P${f.nuestro}`}
                      </span>
                      <span className="min-w-0 flex-1 text-center">
                        <span className="text-white/80">{f.titulo}</span>
                        <span className="ml-1.5 text-xs font-semibold" style={{ color: gana.color }}>
                          {gana.texto}
                        </span>
                      </span>
                      <span className="w-10 text-right tabular-nums text-white/70">{f.suyo === null ? "—" : `P${f.suyo}`}</span>
                    </div>
                    {f.sentido !== "aire" && (
                      <div className="flex justify-between gap-2 text-[11px] text-white/55">
                        <span className="min-w-0 flex-1 truncate">{rotuloColumna(f.columnaNuestra)}</span>
                        <span className="min-w-0 flex-1 truncate text-right">{rotuloColumna(f.columnaSuya)}</span>
                      </div>
                    )}
                    <div className="mt-1 flex h-1.5 gap-1">
                      <div className="flex flex-1 justify-end overflow-hidden rounded-l-full bg-white/[0.06]">
                        <div className="h-full" style={{ width: `${f.nuestro ?? 0}%`, background: f.veredicto === "ventaja" ? MEJOR : ORO }} />
                      </div>
                      <div className="flex-1 overflow-hidden rounded-r-full bg-white/[0.06]">
                        <div className="h-full" style={{ width: `${f.suyo ?? 0}%`, background: f.veredicto === "desventaja" ? PEOR : tinta(0.55) }} />
                      </div>
                    </div>
                  </div>
                );
                })(),
              }))}
            />

            {/* Robador oculto (13/11/2026): sus cortes ajustados a la posesión, en el sentido «dónde nos pueden hacer daño». */}
            {b.sentido === "sin" && <RoboEnDuelo lista={d.suyos.map((j) => roboDe.get(j.clave)).filter((r): r is RoboJugador => Boolean(r))} />}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  EL ROBADOR OCULTO (13/11/2026)                                     */
/* ------------------------------------------------------------------ */

const coma = (v: number, d = 1) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });

/** «9,5/90 ajustado (8,4 en bruto · 56 % de posesión)»: con más de la mitad del balón, el ajuste sube. */
const cifraRobo = (r: RoboJugador) =>
  r.ajustado === null
    ? `${coma(r.bruto)}/90 en bruto (su equipo sin posesión en Wyscout)`
    : `${coma(r.ajustado)}/90 ajustado (${coma(r.bruto)} en bruto · ${Math.round(r.posesion ?? 0)} % de posesión)`;

/* Con menos de 15 recuperaciones el reparto por zonas es tendencia (16/11/2026, jueces): 60 % de 15 no es un hábito. */
const MUESTRA_ZONA = 15;

function ChipTendencia() {
  return (
    <span className="ml-1.5 inline-flex items-center rounded-full border border-white/15 px-1.5 py-px align-middle text-[11px] font-semibold text-white/60" title="Menos de 15 recuperaciones: el reparto por zonas sale de muy pocas acciones">
      tendencia
    </span>
  );
}

function MarcaRobador({ r }: { r: RoboJugador }) {
  /* Con menos de 450′ no hay marca de robador: tendencia (16/11/2026, jueces). */
  if (r.tendencia)
    return (
      <span className="inline-flex shrink-0 items-center rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-white/60" title="Menos de 450′ en Wyscout: el percentil sale de muy pocos partidos">
        tendencia · {r.jugador.minutos}′
      </span>
    );
  if (!r.robador) return null;
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider"
      style={{ background: `${PEOR}22`, color: PEOR }}
      title={
        r.oculto
          ? (r.posesion ?? 50) > 50
            ? `En bruto sale P${r.percentilBruto}: su equipo defiende sólo el ${Math.round(100 - (r.posesion ?? 50))} % del partido y, a medias, corta como un P${r.percentil}.`
            : `En bruto sale P${r.percentilBruto}; ajustado a la posesión, P${r.percentil}.`
          : `P${r.percentil} de su puesto, ajustado a la posesión.`
      }
    >
      Robador
    </span>
  );
}

/** Dentro del bloque «Balón: rival» de cada duelo: lo que cortan los suyos de ese duelo. */
function RoboEnDuelo({ lista }: { lista: RoboJugador[] }) {
  if (!lista.length) return null;
  return (
    <div className="mt-2.5 space-y-1 border-t border-white/[0.06] pt-2 text-xs">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-white/55">Si se lo roban: sus cortes por 90, a su posesión</p>
      {lista.map((r) => (
        <div key={r.jugador.clave} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <b className="text-white/85">{apellidoDe(r.jugador)}</b>
          <span className="tabular-nums text-white/60">{cifraRobo(r)}</span>
          {r.percentil !== null && (
            <span className="tabular-nums font-semibold" style={{ color: r.robador ? PEOR : tinta(0.6) }}>
              P{r.percentil}
            </span>
          )}
          <MarcaRobador r={r} />
          {r.zona && <span className="basis-full text-white/45">Roba sobre todo {rotuloZona(r.zona)}: {r.zona.parte} % de sus {r.zona.total} recuperaciones (Opta){r.zona.total < MUESTRA_ZONA && <ChipTendencia />}</span>}
        </div>
      ))}
    </div>
  );
}

/** Una fila de «quién nos roba»: nombre (abre su ficha), cifra y una barra de percentil con la raya del robador. */
function FilaRobador({ r, i, huecoDe, equipo }: { r: RoboJugador; i?: number; huecoDe: Map<string, string>; equipo: string }) {
  return (
    <li className="portada-celda flex min-w-0 items-start gap-2.5 p-2.5 text-xs">
      <span className="fuente-club w-5 shrink-0 text-right text-[20px] font-bold leading-none tabular-nums text-white/40">{i === undefined || r.tendencia ? "·" : i + 1}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <Link href={fichaDe(r.jugador, false, equipo)} className="text-sm font-medium text-white/90 underline-offset-2 hover:underline">
            {r.jugador.nombre}
          </Link>
          <span className="text-white/50">{puestoVisible(r.jugador, huecoDe)}</span>
          <MarcaRobador r={r} />
          {/* 17/12/2026 (2.ª vuelta, análisis y marketing): el método de cada fila («3,8/90 ajustado…», el bruto y la zona), al ⓘ; a la vista, la barra y su P. */}
          <InfoTip etiqueta={`De dónde sale: ${r.jugador.nombre}`}>
            <span className="block tabular-nums">{cifraRobo(r)}</span>
            {r.percentil !== null && r.percentilBruto !== null && <span className="mt-1 block tabular-nums">P{r.percentilBruto} en bruto (sin ajustar a la posesión).</span>}
            {r.zona && (
              <span className="mt-1 block">
                Roba sobre todo {rotuloZona(r.zona)} · {r.zona.parte} % de {r.zona.total} (Opta){r.zona.total < MUESTRA_ZONA ? " · tendencia" : ""}.
              </span>
            )}
          </InfoTip>
        </div>
        {r.percentil !== null && (
          <div className="relative mt-1 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]" aria-hidden>
            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(2, r.percentil)}%`, background: r.robador ? PEOR : tinta(0.45) }} />
            <span className="absolute inset-y-0 w-px" style={{ left: `${UMBRAL_ROBADOR}%`, background: tinta(0.7) }} />
          </div>
        )}
        {r.zona && r.zona.total < MUESTRA_ZONA && <ChipTendencia />}
        {/* Como en los duelos (20/11/2026, ronda 5, fútbol): su ficha y su vídeo, con el rival y el jugador ya elegidos. */}
        <Link href={fichaDe(r.jugador, false, equipo)} className="mt-0.5 inline-block text-[12px] font-semibold underline-offset-2 hover:underline" style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}>
          Su ficha y vídeo ›
        </Link>
      </div>
      {/* La cifra grande arriba a la derecha, como las «señales» del original de X: su percentil ajustado. */}
      {r.percentil !== null && (
        <p className="shrink-0 text-right leading-none">
          <span className="fuente-club block text-[26px] font-bold tabular-nums" style={{ color: r.robador ? PEOR : tinta(0.75) }}>
            P{r.percentil}
          </span>
          <span className="text-[11px] uppercase tracking-[0.08em] text-white/45">ajustado</span>
        </p>
      )}
    </li>
  );
}

/** Su once ordenado por cortes ajustados a la posesión, con el robador marcado. */
function Robadores({ lista: listaEntera, equipo, huecoDe }: { lista: RoboJugador[]; equipo: string; huecoDe: Map<string, string> }) {
  /* Los de pocos minutos, al final y sin orden de mérito (16/11/2026, ronda 17). */
  /* Ordenados por su percentil ajustado (el criterio del título y de la orden); los de pocos minutos, al final. */
  const porPercentil = (a: RoboJugador, b: RoboJugador) => (b.percentil ?? -1) - (a.percentil ?? -1);
  /*
  | SÓLO QUIEN ROBA (16/11/2026, ronda 18, fútbol y marketing): Olmedo, P5 y
  | 376′, salía en la lista de robadores. A la vista quedan los robadores y
  | los de 450′ o más de la mitad alta de su puesto, en barras de percentil;
  | el resto del once, plegado debajo con sus cifras.
  */
  /* Con menos de 450′, ni robador (17/11/2026, ronda 19, jueces de análisis: Olmedo, 376′, salía como robador): va plegado con los de pocos minutos. */
  const cuenta = (r: RoboJugador) => !r.tendencia && (r.robador || (r.percentil ?? 0) >= 50);
  const todosLosQueCuentan = listaEntera.filter(cuenta).sort(porPercentil);
  /* Tres a la vista (27/11/2026, jueces, ronda 9: siete casi iguales no se leían); el resto, plegado con los de poco robo. */
  const lista = todosLosQueCuentan.slice(0, 3);
  const resto = [
    ...todosLosQueCuentan.slice(3),
    ...listaEntera.filter((r) => !cuenta(r) && !r.tendencia).sort(porPercentil),
    ...listaEntera.filter((r) => !cuenta(r) && r.tendencia),
  ];
  const posesion = lista.find((r) => r.posesion != null)?.posesion ?? null;
  /* El bloque acaba en una orden: no conducir hacia el que más roba (16/11/2026, ronda 17). */
  const primero = lista.find((r) => r.robador && r.ajustado != null);
  /* La segunda orden, del segundo robador (27/11/2026, ronda 9, fútbol). */
  const segundo = todosLosQueCuentan.find((r) => r !== primero && r.robador && r.ajustado != null);
  /* Dónde roba, de su zona de Opta; sin zona, sin lugar inventado (27/11/2026: «en nuestro tercio» a un central que roba en el medio). */
  const donde = (r: RoboJugador) => (r.zona ? ` ${rotuloZona(r.zona)}` : "");
  return (
    <div id="x-idea-2121150280536306151-1" className="portada-tarjeta portada-entra min-w-0 p-4" style={{ borderLeftColor: PEOR, borderLeftWidth: 4 }}>
      <div className="min-w-0">
        {/* 17/12/2026 (estilo visual común, jueces): una cifra en el titular; el ajuste a la posesión y el método, al ⓘ. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Dónde nos pueden hacer daño · quién nos roba el balón</p>
          <InfoTip etiqueta="Cómo se lee: quién nos roba el balón">
            <span className="block">
              Interceptaciones por 90′ de Wyscout, frente a los de su puesto con 90′ o más. Robador: P{UMBRAL_ROBADOR} o más ajustado, con 450′ o más. La barra es su percentil; la raya, P{UMBRAL_ROBADOR}.
            </span>
            {posesion != null && <span className="mt-1.5 block">«Ajustado» las lleva a un partido con el balón a medias: {lecturaDelAjuste(posesion).frase}</span>}
            {primero?.percentilBruto != null && (
              <span className="mt-1.5 block">
                {apellidoDe(primero.jugador)}: P{primero.percentil} ajustado a la posesión, P{primero.percentilBruto} en bruto.
              </span>
            )}
          </InfoTip>
        </div>
        <p className="mt-1 text-lg font-semibold leading-snug text-white sm:text-xl">
          {primero
            ? <>{apellidoDe(primero.jugador)}, el que más nos roba: <span className="font-mono tabular-nums">P{primero.percentil}</span> de su puesto</>
            : lista.some((r) => r.robador)
              ? `Robadores: ${lista.filter((r) => r.robador).map((r) => apellidoDe(r.jugador)).join(", ")}`
              : `Nadie de ${equipo || "su once"} llega al P${UMBRAL_ROBADOR} de su puesto`}
        </p>
      </div>
      {lista.length > 0 && (
        <ol className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
          {lista.map((r, i) => (
            <FilaRobador key={r.jugador.clave} r={r} i={i} huecoDe={huecoDe} equipo={equipo} />
          ))}
        </ol>
      )}
      {resto.length > 0 && (
        <details className="mt-3 border-t border-white/[0.06] pt-2">
          <summary className="cursor-pointer select-none text-xs text-white/60 hover:text-white">
            {todosLosQueCuentan.length > 3 ? "El resto de su once" : "El resto de su once, que roba poco o con pocos minutos"} ({resto.length})
          </summary>
          <ol className="mt-2 grid grid-cols-1 gap-x-6 gap-y-2.5 md:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            {resto.map((r) => (
              <FilaRobador key={r.jugador.clave} r={r} huecoDe={huecoDe} equipo={equipo} />
            ))}
          </ol>
        </details>
      )}
      {primero && (
        <p className="mt-3 text-[13px] font-semibold leading-snug text-white/85">
          Qué hacemos: no conducir hacia {apellidoDe(primero.jugador)}{donde(primero)}; corta {coma(primero.ajustado!)} por 90′ ajustado, P{primero.percentil} de su puesto.
          {segundo && (
            <>
              {" "}
              Y no recibir de espaldas cerca de {apellidoDe(segundo.jugador)}{donde(segundo)}: {coma(segundo.ajustado!)} por 90′ ajustado, P{segundo.percentil}.
            </>
          )}
        </p>
      )}
      <Explicativo>
        <p className="mt-3 text-[11px] leading-relaxed text-white/45">
          Interceptaciones por 90 de Wyscout llevadas a un partido con el balón a medias: × 50 / (100 − posesión media de su equipo en
          sus partidos de liga). Quien casi no tiene el balón defiende mucho rato y en bruto corta de más: el ajuste le baja la cifra.
          Quien lo tiene casi siempre defiende poco: el ajuste se la sube, y así sale el que corta mucho en el poco rato que defiende. El percentil es contra los de su puesto en la categoría (90′ o más) ajustados igual. Robador = P{UMBRAL_ROBADOR} o más;
          oculto = en bruto queda por debajo. La zona son sus recuperaciones de la temporada por tercios en Opta, si está.
        </p>
      </Explicativo>
    </div>
  );
}

/* Las tres métricas con más diferencia a la vista; el resto, desplegable (24/10/2026). */
function FacetasRecortadas({ items }: { items: { diff: number; key: string; nodo: ReactNode }[] }) {
  const [todas, setTodas] = useState(false);
  const orden = [...items].sort((a, b) => b.diff - a.diff);
  const vistas = todas ? items : orden.slice(0, 3);
  const resto = items.length - 3;

  return (
    <div className="mt-1.5 space-y-2.5">
      {vistas.map((i) => (
        <div key={i.key}>{i.nodo}</div>
      ))}
      {resto > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setTodas((v) => !v);
          }}
          className="text-xs font-semibold text-[#C8A96B] hover:underline"
        >
          {todas ? "Ver sólo las dos de más diferencia" : resto === 1 ? "Ver la restante" : `Ver las ${resto} restantes`}
        </button>
      )}
    </div>
  );
}

const ROTULO_CORTO: Record<Veredicto, string> = {
  ventaja: "A favor",
  desventaja: "En contra",
  parejo: "Parejo",
  "sin-datos": "Sin datos",
};

function Tarjeta({
  d,
  activo,
  onElige,
  equipo,
  modo,
  roboDe,
  huecoDe,
  regate,
  delLado,
  anclaRegate,
  anclaCarril,
  anclaNueve,
  centrales,
  todos = [],
  huecoSuyo,
  rematesPie,
}: {
  d: ResultadoDuelo;
  activo: boolean;
  onElige: () => void;
  equipo: string;
  modo: Modo;
  roboDe: Map<string, RoboJugador>;
  huecoDe: Map<string, string>;
  /** Sólo en los duelos lateral–extremo: su extremo en el plano del regate (17/11/2026). */
  regate?: RegateDelDuelo | null;
  /** Sólo en los duelos lateral–extremo: nuestro pivote de ese lado, por si su extremo se va dentro (18/11/2026). */
  delLado?: { jugador: JugadorDuelo; puesto: string } | null;
  /** El id de «Ver lo nuevo» (ideas de X), sólo en la primera tarjeta que lleva cada bloque. */
  anclaRegate?: string;
  anclaCarril?: string;
  anclaNueve?: string;
  /** Sólo en el duelo de nuestro delantero: sus centrales, duelos/90 contra % ganados (27/11/2026). */
  centrales?: PlanoDeCentrales | null;
  /** Los jugadores de Wyscout de la categoría: «Se parece a…» y las facetas del extremo (30/12/2026). */
  todos?: FilaJugador[];
  /** Su pierna mala (02/01/2027): el hueco de cada uno de los suyos y sus remates con cada pierna. */
  huecoSuyo?: Map<string, string>;
  rematesPie?: ReturnType<typeof useRematesPie>;
}) {
  const [verParejas, setVerParejas] = useState(false);
  /* Lo que dice la franja del carril de su extremo: null hasta que hay dato. */
  const [falsoExtremo, setFalsoExtremo] = useState<boolean | null>(null);
  const [pareja, setPareja] = useState<number | null>(null);
  /* Extremo desequilibrante contra un lateral por debajo de su media: el duelo, en rojo. */
  const color = regate?.alerta && modo !== "nuestro" ? ROJO_ALERTA : COLOR[d.veredicto];

  const noEsMediapunta = (j: JugadorDuelo) => {
    const puesto = puestoNatural(j);

    return Boolean(puesto) && !/mediapunta|^AMF$|^AM$|^10$/i.test(puesto);
  };

  /* 08/11/2026 (fútbol): lo mismo con el delantero centro: «su delantero: Alex Jiménez (extremo izdo)» no casaba. */
  const noEsDelantero = (j: JugadorDuelo) => {
    const puesto = puestoNatural(j);

    return Boolean(puesto) && !/delantero|punta|^CF$|^ST$|^9$/i.test(puesto);
  };

  const enHuecoMedia = [
    ...(d.def.nuestros.includes("media") ? d.nuestros.filter(noEsMediapunta).map((j) => ({ j, de: "nuestro" as const, hueco: "mediapunta" })) : []),
    ...(d.def.suyos.includes("media") ? d.suyos.filter(noEsMediapunta).map((j) => ({ j, de: "suyo" as const, hueco: "mediapunta" })) : []),
    ...(d.def.nuestros.includes("del") ? d.nuestros.filter(noEsDelantero).map((j) => ({ j, de: "nuestro" as const, hueco: "delantero centro" })) : []),
    ...(d.def.suyos.includes("del") ? d.suyos.filter(noEsDelantero).map((j) => ({ j, de: "suyo" as const, hueco: "delantero centro" })) : []),
  ];

  /* Del otro lado en su plantilla (08/11/2026, jueces): «su extremo izquierdo» con Narro, que es extremo derecho. */
  const cambiadoDeBanda = d.suyos.filter((j) => {
    const hoja = j.puestoHoja ?? "";
    return (d.def.suyos.some((h) => h.endsWith("-i")) && /derech/.test(hoja)) || (d.def.suyos.some((h) => h.endsWith("-d")) && /izquierd/.test(hoja));
  });

  /* Cómo sale la cifra de la cabecera (08/11/2026, fútbol): «+12» con +21, +16 y −41 debajo no se podía rehacer. */
  const conDato = (sentido: string) => d.bloques.find((b) => b.sentido === sentido)?.facetas.filter((f) => f.diferencia !== null).length ?? 0;
  const firma = (v: number | null) => firmaN(v);
  const comoSale = (() => {
    if (d.balance === null) return "";
    const partes = [
      d.conBalon !== null ? `con balón nuestro ${firma(d.conBalon)} (${conDato("con")})` : "",
      d.sinBalon !== null ? `con el suyo ${firma(d.sinBalon)} (${conDato("sin")})` : "",
      conDato("aire") ? `por arriba ${firma(d.bloques.find((b) => b.sentido === "aire")?.balance ?? null)} (${conDato("aire")})` : "",
    ].filter(Boolean);
    const total = conDato("con") + conDato("sin") + conDato("aire");

    return `${firma(d.balance)} es la media de las ${total} comparaciones con dato${d.altura && /central-delantero|delantero-central|medio-medio/.test(d.def.tipo) ? " y la altura" : ""}: ${partes.join(" · ")}.`;
  })();

  const gente = (lista: JugadorDuelo[], nuestro: boolean) => (
    <div className={`flex min-w-0 flex-1 flex-col gap-1.5 ${nuestro ? "items-start" : "items-start sm:items-end sm:text-right"}`}>
      {lista.length === 0 && <span className="text-xs text-white/55">Sin nadie en el hueco</span>}
      {lista.map((j) => (
        <div key={j.clave} className={`flex min-w-0 max-w-full items-center gap-2 ${nuestro ? "" : "sm:flex-row-reverse"}`}>
          <Foto src={j.foto} nombre={j.nombre} size={34} borde={nuestro ? ORO : tinta(0.5)} />
          <div className="min-w-0">
            {/* El nombre abre su ficha (16/11/2026, ronda 18): el nuestro en Individual, el suyo en Scout individual con sus cortes. */}
            <p className="truncate text-sm font-medium">
              <Link
                href={fichaDe(j, nuestro, equipo)}
                onClick={(e) => e.stopPropagation()}
                title={nuestro ? `La ficha de ${j.nombre}` : `Los vídeos y la ficha de ${j.nombre}`}
                className={`underline-offset-2 hover:underline ${nuestro ? "text-[#C8A96B]" : "text-white/90"}`}
              >
                {j.nombre}
              </Link>
            </p>
            {!nuestro && (
              <div className="mt-0.5 flex sm:justify-end">
                <ChapaPierna j={j} hueco={huecoSuyo?.get(j.clave)} />
              </div>
            )}
            <p className="text-xs text-white/45">
              {[
                puestoVisible(j, huecoDe),
                j.altura ? `${j.altura} cm` : "",
                /*
                | Con poca muestra el percentil engaña: se avisa. 07/11/2026: por
                | debajo de 450′ (cinco partidos enteros) y con la fuente escrita,
                | que Plantillas rivales cuenta los de BeSoccer.
                */
                j.wyscout ? (j.minutos < 450 ? `${j.minutos}′ en Wyscout, poca muestra` : `${j.minutos}′ en Wyscout`) : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {!nuestro && rematesPie && <PiernaRemates j={j} remates={rematesPie.porClave.get(j.clave)} cargando={rematesPie.cargando} enOpta={rematesPie.enOpta} />}
          </div>
        </div>
      ))}
    </div>
  );

  /* La cifra de una pareja en lo que se está mirando. */
  const cifra = (p: ResultadoDuelo) => (modo === "nuestro" ? p.conBalon : modo === "suyo" ? p.sinBalon : p.balance);

  return (
    <div
      id={`duelo-${d.def.clave}`}
      onClick={onElige}
      className={`min-w-0 scroll-mt-48 cursor-pointer rounded-2xl border bg-white/[0.03] p-4 transition ${activo ? "border-white/40" : "border-white/10"}`}
      style={{ borderLeftColor: color, borderLeftWidth: 4 }}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{d.def.titulo}</p>
          <p className="text-xs text-white/40">{d.def.subtitulo}</p>
          {d.def.tipo === "lateral-extremo" && falsoExtremo !== null && modo !== "nuestro" && (
            <span
              className="mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold"
              style={falsoExtremo ? { background: "#D95F0222", color: "#D95F02" } : { background: "#4F8FE822", color: "#4F8FE8" }}
            >
              {falsoExtremo ? `Falso extremo: se va hacia dentro${delLado ? ` · se lo encuentra ${apellidoDe(delLado.jugador)}` : ""}` : "Extremo de banda · 1c1 con el lateral"}
            </span>
          )}
        </div>
        <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: `${color}22`, color: textoDe(color) }}>
          {/* 29/10/2026: «Parejo 0» con +47 y −47 debajo parecía un duelo sin nada;
              si cada sentido pesa y se compensan, se dice que se anulan. */}
          {modo === "ambos" && (d.conBalon ?? 0) >= UMBRAL_DUELO && (d.sinBalon ?? 0) <= -UMBRAL_DUELO
            ? Math.abs((d.conBalon ?? 0) + (d.sinBalon ?? 0)) < UMBRAL_DUELO
              ? "Se anulan"
              : (d.conBalon ?? 0) + (d.sinBalon ?? 0) < 0
                ? `En contra ${firmaN((d.conBalon ?? 0) + (d.sinBalon ?? 0))} (${firmaN(d.sinBalon)} con su balón)`
                : `A favor +${(d.conBalon ?? 0) + (d.sinBalon ?? 0)} (+${d.conBalon} con balón nuestro)`
            : `${ROTULO[d.veredicto]}${d.balance !== null ? ` ${firmaN(d.balance)}` : ""}`}
        </span>
      </div>

      {modo === "ambos" && comoSale && <p className="mt-1.5 text-xs tabular-nums text-white/45">{comoSale}</p>}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        {gente(d.nuestros, true)}
        <span className="text-xs uppercase tracking-wider text-white/55 sm:pt-2">vs</span>
        {gente(d.suyos, false)}
      </div>

      {/* Quien está en el hueco y no tiene minutos en Wyscout (17/11/2026, ronda 19, jueces de fútbol: «sólo sale Cestero» con doble pivote). */}
      {(d.sinMinutos ?? []).length > 0 && (
        <p className="mt-2 text-xs text-white/55">
          {(d.sinMinutos ?? []).map((j) => apellidoDe(j)).join(" y ")} también {(d.sinMinutos ?? []).length === 1 ? "está" : "están"} en este hueco, sin minutos en Wyscout esta temporada: la cifra es sólo de{" "}
          {[...d.nuestros, ...d.suyos].map((j) => apellidoDe(j)).join(" y ")}.
        </p>
      )}

      {/* Si el rival no juega con mediapunta, el hueco lo ocupa otro puesto: se dice cuál. */}
      {enHuecoMedia.map(({ j, de, hueco }) => (
        <p key={j.clave} className="mt-2 text-xs text-white/50">
          {de === "nuestro" ? "En nuestro once" : `En el once de ${equipo}`} no hay {hueco}: {apellidoDe(j)} ocupa ese hueco y es {puestoNatural(j)} de natural.
        </p>
      ))}

      {cambiadoDeBanda.map((j) => (
        <p key={`banda-${j.clave}`} className="mt-2 text-xs text-white/50">
          {apellidoDe(j)} es {j.puestoHoja} en la plantilla de {equipo}: en este once cae a la otra banda. Si va a jugar en la suya, cámbialo en «Cambiar los onces».
        </p>
      ))}

      <div className="mt-4">{bloquesDe(d, modo, equipo, roboDe)}</div>

      {regate && modo !== "nuestro" && (anclaRegate ? <div id={anclaRegate}><PlanoRegate r={regate} /></div> : <PlanoRegate r={regate} />)}

      {/* A qué central atacar (27/11/2026, idea de X): al pinchar el duelo de nuestro delantero. */}
      {centrales && modo !== "suyo" &&
        (activo ? (
          <PlanoCentrales p={centrales} delantero={d.nuestros[0] ? apellidoDe(d.nuestros[0]) : "nuestro 9"} id="x-idea-2125928719009325436-1" />
        ) : (
          <p className="mt-3 rounded-lg border border-dashed border-white/15 px-2.5 py-1.5 text-xs text-white/55">
            Pincha este duelo para ver a qué central atacar: sus {centrales.puntos.length} centrales en duelos por 90 contra % ganados.
          </p>
        ))}

      {/* ¿Extremo de banda o falso extremo? (18/11/2026): el carril de sus toques en campo rival, de Opta. */}
      {d.def.tipo === "lateral-extremo" && d.suyos[0] && (
        <div id={anclaCarril} className={modo === "nuestro" ? "hidden" : undefined}>
          <CarrilExtremo equipo={equipo} extremo={d.suyos[0]} lateral={d.nuestros[0] ?? null} delLado={delLado ?? null} onLectura={setFalsoExtremo} />
        </div>
      )}

      {/* ¿Su 9 baja a recibir? (12/12/2026, idea de X): altura de sus toques y quién ataca el hueco, de Opta. */}
      {d.def.tipo === "central-delantero" && d.suyos[0] && modo !== "nuestro" && (
        <div>
          <NueveQueBaja equipo={equipo} nueve={d.suyos[0]} centrales={d.nuestros} suyos={d.suyos.map((j) => j.corto ?? j.nombre)} ancla={anclaNueve} />
        </div>
      )}

      {/* Las cinco facetas de cada extremo del duelo, suyo o nuestro (30/12/2026, idea de X). */}
      {(d.def.tipo === "lateral-extremo" || d.def.tipo === "extremo-lateral") && todos.length > 0 && (
        <FacetasDelExtremo jugadores={d.def.tipo === "lateral-extremo" ? d.suyos : d.nuestros} todos={todos} />
      )}

      {/* ¿De área a área? (01/01/2027, idea de X): los mediocentros del duelo de la medular frente a los de la categoría. */}
      {(() => {
        const plano = todos.length ? areaAAreaDelDuelo(d.def.tipo, modo === "suyo" ? [] : d.nuestros, modo === "nuestro" ? [] : d.suyos, todos) : null;
        return plano ? <AreaAArea p={plano} equipo={equipo} id="x-idea-2138327159127122164-1" /> : null;
      })()}

      {/* Se parece a… (30/12/2026, idea de X): sus jugadores frente a los rivales que ya nos hemos encontrado. */}
      {modo !== "nuestro" && todos.length > 0 && <SeParece jugadores={d.suyos} todos={todos} />}

      {d.altura && (
        <p className="mt-3 text-xs text-white/45">
          Altura media: <span className="text-[#C8A96B]">{d.altura.nuestra} cm</span> frente a {d.altura.suya} cm de {equipo}.
        </p>
      )}

      {/* ---- uno contra uno ---- */}
      {d.parejas.length > 0 && (
        <div className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.02]" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => {
              setVerParejas((v) => !v);
              setPareja(null);
            }}
            className="flex w-full items-center justify-between px-3 py-2 text-left text-[12px] font-semibold text-white/75"
          >
            <span>
              Uno contra uno <span className="font-normal text-white/40">({d.parejas.length} parejas)</span>
            </span>
            {verParejas ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          {verParejas && (
            <div className="space-y-1 border-t border-white/[0.06] p-2">
              {d.parejas.map((p, i) => {
                const v = cifra(p);
                const c = COLOR[p.veredicto];
                return (
                  <div key={i}>
                    <button
                      type="button"
                      onClick={() => setPareja((x) => (x === i ? null : i))}
                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12px] transition ${pareja === i ? "bg-white/[0.07]" : "hover:bg-white/[0.04]"}`}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        <b className="text-[#C8A96B]">{nombresDe(p.nuestros)}</b> <span className="text-white/55">vs</span> <b className="text-white/85">{nombresDe(p.suyos)}</b>
                      </span>
                      {modo === "ambos" && (
                        <span className="shrink-0 text-xs tabular-nums text-white/45">
                          {p.conBalon !== null && `con balón ${firmaN(p.conBalon)}`}{p.conBalon !== null && p.sinBalon !== null && " · "}{p.sinBalon !== null && `sin balón ${firmaN(p.sinBalon)}`}
                        </span>
                      )}
                      <span className="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: `${c}22`, color: textoDe(c) }}>
                        {ROTULO_CORTO[p.veredicto]}
                        {v !== null ? ` ${firmaN(v)}` : ""}
                      </span>
                    </button>
                    {pareja === i && <div className="px-1 pb-2 pt-1">{bloquesDe(p, modo, equipo, roboDe)}</div>}
                  </div>
                );
              })}
              <p className="px-2 pt-1 text-xs text-white/55">Cada pareja por separado: así se ve si la ventaja es de los dos o de uno solo.</p>
            </div>
          )}
        </div>
      )}

      <p className="mt-3 text-xs leading-relaxed text-white/70">{d.resumen}</p>
      {/* Cada duelo acaba con lo que se le dice al jugador (16/11/2026, fútbol). */}
      {(() => {
        const c = consignaDelDuelo(d, modo === "nuestro" ? "con" : modo === "suyo" ? "sin" : sentidoDeLaConsigna(d));
        return c ? (
          <div className="mt-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5">
            <ConsignaPartida c={c} />
          </div>
        ) : null;
      })()}
      {activo && (
        <ul className="mt-2 space-y-1 border-t border-white/[0.06] pt-2 text-xs leading-relaxed text-white/50">
          {d.facetas.map((f) => (
            <li key={f.sentido + f.titulo}>{f.frase}</li>
          ))}
        </ul>
      )}
      {d.cobertura.con < d.cobertura.de && d.veredicto !== "sin-datos" && (
        <p className="mt-2 text-xs text-white/55">
          {/* Sin «de N» (29/10/2026): el total incluía enfrentamientos sin dato, y lo que no tiene dato no se nombra. */}
          Con datos de Wyscout en {d.cobertura.con} {d.cobertura.con === 1 ? "pareja" : "parejas"} de este duelo; las demás no tienen minutos y no cuentan.{d.cobertura.con < 3 && " Poca muestra: tómalo como tendencia."}
        </p>
      )}
    </div>
  );
}

/*
| EL SELLO DE LAS FUENTES (27/12/2026, marketing): en vez del aviso ámbar
| «Pendiente del análisis de Wyscout», una línea en el ⓘ con hasta dónde
| llega cada fuente en nuestros partidos: «Wyscout hasta el 12/12 · Opta hasta J17».
*/
function SelloFuentes() {
  const f = useFuentesAlDia();
  if (!f?.ultimo) return null;
  const ultimo = f.ultimo;
  const hasta = (x: FuenteDatos) => {
    if (!f.pendientes.includes(x)) return ultimo.jornada ? `J${ultimo.jornada}` : ultimo.rival;
    const dia = f.hasta[x];
    if (!dia) return "";
    const [, m, d] = dia.slice(0, 10).split("-");
    return `el ${Number(d)}/${Number(m)}`;
  };
  const partes = (["wyscout", "opta"] as FuenteDatos[]).map((x) => (hasta(x) ? `${NOMBRE_FUENTE_DATOS[x]} hasta ${hasta(x)}` : "")).filter(Boolean);
  if (!partes.length) return null;
  return <span className="mt-1.5 block">Nuestros partidos: {partes.join(" · ")}.</span>;
}

"use client";

/*
| LA JUGADA QUE ROMPE (15/12/2026, Laboratorio, sólo admin).
| Inspirada en los rótulos «Astra» de LaLiga TV: la estela amarilla de la
| conducción y la tarjeta de «desde medio campo» y el remate. Aquí, con el
| evento a evento de Opta (opta:directo:<partido> y su índice
| opta:directo:archivo) y sin tracking: la trayectoria entre eventos es
| aproximada. Las cuentas y las definiciones, en
| lib/laboratorio/jugada-que-rompe.ts.
|
| - «Próximo rival»: el del calendario (useProximoRival, el mismo corte que la
|   portada), sus 5 últimos partidos con evento a evento, sus 3 jugadores con
|   más xT y hasta 5 jugadas de cada uno.
| - «Nosotros»: la última jornada del Castilla, la mejor de cada jugador.
*/

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Snail,
  UserRound,
  Volume2,
  VolumeX,
} from "lucide-react";

import { useProximoRival } from "@/components/data/ClasificacionJusta";
import { Cesped, sx, sy } from "@/components/condicional/Secuencias";
import { useComoTele } from "@/lib/sentido-tele";
import {
  AMARILLO,
  EstelaVel,
  FichaDatoTV,
  FranjaCifras,
  LeyendaVel,
  VelocimetroTV,
  ChuletaTeclas,
  CurvaTV,
  Destello,
  PANEL_TV,
  PortadaTV,
  di,
  useRelojSala,
  useSincronia,
  useTeclasSala,
  useVideoDeLaParte,
} from "@/components/laboratorio/sala-tv";
import {
  preparaReplica,
  type DocReplica,
  type Punto,
} from "@/lib/laboratorio/replica";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { hrefCodingPartido, hrefReplica, type PartidoIndice } from "@/components/laboratorio/ReplicaPartido";
import { InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import { guardaAmenazas } from "@/hooks/useAmenazasRival";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aviso } from "@/lib/avisos";
import { lecturaRuptura, rotuloEn, type LecturaRuptura } from "@/lib/laboratorio/gps-sala";
import { DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { CUERPO, casaEquipo, minutoTexto, rematesDe } from "@/lib/opta-eventos";
import { casaNombre } from "@/lib/data-analisis/once";
import { useParametro } from "@/components/condicional/utiles";
import {
  EMPATE_XT,
  JUGADAS_POR_JUGADOR,
  MIN_EVENTOS_PROPIOS,
  MIN_METROS,
  PARTIDOS_RIVAL,
  amenazaDe,
  basePartidos,
  carrilTexto,
  fraseAmenaza,
  ordenCompleta,
  ordenContra,
  partidoJQRDe,
  partidosConJugadas,
  resumenAmenazas,
  rupturasTexto,
  seleccionNuestra,
  seleccionRivalCompleta,
  baseDeJugadas,
  grupoDelJugador,
  huellaDe,
  percentil,
  type HitoJQR,
  type Jugada,
  type JugadorJQR,
  type PartidoJQR,
  type TramoJQR,
} from "@/lib/laboratorio/jugada-que-rompe";

type PartidoArchivo = {
  partido?: string;
  fecha?: string;
  equipos?: string[];
  estado?: string;
};
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = {
  fecha?: string;
  equipos?: TablaOpta;
  eventos?: TablaOpta;
  jugadores?: TablaOpta;
};
type Modo = "rival" | "nosotros";

/** Cómo sale el Castilla en el índice del directo (como en components/data/TramoOpta.tsx). */
const NOMBRE_CASTILLA_DIRECTO = "Real Madrid II";
const terminado = (p: PartidoArchivo) =>
  /played|full/i.test(String(p.estado ?? ""));
const dec = (v: number, d = 2) =>
  v.toLocaleString("es-ES", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
/* Lo que redondea a cero se escribe «0,00», sin signo (nada de «−0,00»). */
const conSigno = (v: number, d = 2) =>
  Math.abs(v) < 0.5 * 10 ** -d ? dec(0, d) : `${v >= 0 ? "+" : "−"}${dec(Math.abs(v), d)}`;
const CLAVE_CHARLA = "ruptura:charla";
const corto = (n: string) => n.split(/\s+/).slice(-1)[0] || n;
/** 2026-12-12 → 12/12/2026 (16/12/2026, expertos: como el resto de la app). */
const fechaEs = (f: string) => String(f ?? "").slice(0, 10).split("-").reverse().join("/");
/** Con 5 jugadas o menos de un jugador, lo suyo es tendencia (16/12/2026, expertos). */
const TENDENCIA_JUGADAS = 5;
/** La opción del selector del móvil, corta (ronda 3): «Ribeiro · 66′ · Águilas · remate». */
function opcionCorta(j: Jugada, modo: Modo) {
  const fin = j.final.remate ? (j.final.gol ? "gol" : "remate") : j.finEnArea || j.entraArea ? "área" : "";
  return [corto(j.jugador), minutoTexto(j.minuto, j.parte), modo === "rival" ? corto(j.rival) : "", fin].filter(Boolean).join(" · ");
}
/* La orden según el carril (ordenContra) vive en lib/laboratorio/jugada-que-rompe.ts: la comparten Coding y Clips del rival. */
/** La ficha en Individual (resuelve por nombre, apellido + inicial). */
const fichaDe = (nombre: string) => `/individual?nombre=${encodeURIComponent(nombre)}`;
/** Índice del Condicional: jornada y rival de cada partido del Castilla (por el id de Opta). */
type Indice = Map<string, PartidoIndice>;
/** «12/12/2026 · J16 · Real Zaragoza» (nosotros) o «12/12/2026 · Huesca vs X» (rival). */
function rotuloPartido(j: { partido: string; fecha: string; equipo: string; rival: string }, indice: Indice, modo: Modo) {
  const p = modo === "nosotros" ? indice.get(j.partido) : undefined;
  return p ? `${fechaEs(j.fecha)} · J${p.jornada ?? "?"} · ${p.rival}` : `${fechaEs(j.fecha)} · ${j.equipo} vs ${j.rival}`;
}

export function JugadaQueRompe() {
  const { docs, cargando } = useDocsOpta<[Archivo]>("opta:directo:archivo");
  const archivo = docs[0];
  const proximo = useProximoRival();
  /*
  | 25/12/2026 (experto de fútbol: «en la previa lo que se prepara es quién nos
  | rompe a nosotros»): abre en «Nosotros» hasta 2 días después de nuestro último
  | partido (la charla del lunes) y en «Próximo rival» el resto de la semana.
  | Lo que se elija a mano manda. El día se lee fuera del render (regla de pureza).
  */
  const [elegido, setModo] = useState<Modo | null>(null);
  const [hoy, setHoy] = useState("");
  useEffect(() => {
    let vivo = true;
    void Promise.resolve().then(() => {
      if (vivo) setHoy(new Date().toISOString().slice(0, 10));
    });
    return () => {
      vivo = false;
    };
  }, []);
  /* 16/12/2026: la jornada y el rival de cada partido nuestro, del índice del Condicional (pesa poco y ya está en caché). */
  const { docs: dIndice } = useDocsOpta<[{ partidos?: PartidoIndice[] }]>("condicional:indice");
  const indice = useMemo<Indice>(() => new Map((dIndice[0]?.partidos ?? []).map((p) => [String(p.partido), p])), [dIndice]);

  const plan = useMemo(() => {
    const partidos = (archivo?.partidos ?? []).filter(
      (p) => p?.partido && (p.equipos ?? []).length >= 2 && terminado(p),
    );
    const recientes = (nombre: string) =>
      partidos
        .filter((p) => (p.equipos ?? []).includes(nombre))
        .sort((a, b) =>
          String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")),
        );
    const nombres = [
      ...new Set(partidos.flatMap((p) => p.equipos ?? [])),
    ].filter((n) => n !== NOMBRE_CASTILLA_DIRECTO);
    const rival = proximo
      ? casaEquipo(
          proximo,
          nombres.map((n) => ({ teamId: n, equipo: n })),
        )
      : null;
    return {
      rival,
      rivalIds: rival ? recientes(rival).slice(0, PARTIDOS_RIVAL) : [],
      nuestro: recientes(NOMBRE_CASTILLA_DIRECTO)[0] ?? null,
    };
  }, [archivo, proximo]);

  const sugerido: Modo = (() => {
    const ultimo = String(plan.nuestro?.fecha ?? "").slice(0, 10);
    if (!hoy || !ultimo || !plan.rival) return "nosotros";
    const dias = (Date.parse(hoy) - Date.parse(ultimo)) / 86400000;
    return dias > 2 ? "rival" : "nosotros";
  })();
  /* ?modo=rival&jugador=NOMBRE (25/12/2026): desde Clips del rival, «Ver jugadas» de un jugador. */
  const modoUrl = useParametro("modo");
  const jugadorUrl = useParametro("jugador");
  const modo: Modo = elegido ?? (modoUrl === "rival" || modoUrl === "nosotros" ? modoUrl : sugerido);
  const elegidos = useMemo(
    () =>
      modo === "rival" ? plan.rivalIds : plan.nuestro ? [plan.nuestro] : [],
    [modo, plan],
  );
  const equipo = modo === "rival" ? plan.rival : NOMBRE_CASTILLA_DIRECTO;

  return (
    <div className="space-y-5">
      {/* 27/12/2026 (análisis): «Nosotros / Próximo rival» con Segmentos del kit, en una sola fila a 390 px. */}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Segmentos
          etiqueta="De quién son las jugadas"
          valor={modo}
          onCambia={(m) => setModo(m)}
          opciones={[
            { k: "nosotros" as Modo, t: <span title="La última jornada del Castilla">Nosotros</span> },
            { k: "rival" as Modo, t: `Próximo rival${plan.rival ? ` · ${plan.rival}` : ""}` },
          ]}
        />
      </div>
      <Criterio modo={modo} />
      {cargando && !archivo ? (
        <p className="text-white/60">
          Leyendo el índice del evento a evento de Opta…
        </p>
      ) : modo === "rival" && !proximo ? (
        <p className="text-white/60">
          El calendario no da todavía el próximo rival.
        </p>
      ) : modo === "rival" && !plan.rival ? (
        <p className="text-white/60">
          El próximo rival ({proximo}) no sale en el evento a evento de Opta.
        </p>
      ) : !elegidos.length || !equipo ? (
        <p className="text-white/60">
          No hay partidos acabados con evento a evento de Opta.
        </p>
      ) : (
        <Calculo
          key={`${modo}-${elegidos.map((p) => p.partido).join(",")}`}
          modo={modo}
          equipo={equipo}
          partidos={elegidos}
          indice={indice}
          jugadorPedido={modo === "rival" ? jugadorUrl : ""}
        />
      )}
      {/* 16/12/2026 (expertos): el pie decía «no hay tracking» encima del bloque con GPS. */}
      <p className="text-[11px] text-white/55">
        {modo === "nosotros"
          ? "Los nuestros, con GPS (±4 m, 2 posiciones por segundo); el balón y el rival, con los eventos de Opta (entre dos eventos la trayectoria es aproximada)."
          : "El rival, con los eventos de Opta: de él no hay GPS ni tracking, así que entre dos eventos la trayectoria es aproximada."}
      </p>
    </div>
  );
}

function Criterio({ modo }: { modo: Modo }) {
  return (
    <details className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-2.5 text-xs leading-relaxed text-white/65">
      <summary className="cursor-pointer font-semibold text-white/80">
        Qué jugadas entran y cómo se cuentan
      </summary>
      <span className="mt-1.5 block">
        <b className="text-white/80">Amenaza esperada (xT)</b>: cuánto sube la
        probabilidad de que el equipo marque con cada pase o conducción, según
        desde dónde y hacia dónde va el balón. «xT suyo» suma sólo los suyos.{" "}
        {modo === "rival"
          ? `Del próximo rival, sus 3 jugadores con más xT en todos sus pases y conducciones de sus últimos ${PARTIDOS_RIVAL} partidos con evento a evento y, de cada uno, sus 5 mejores jugadas. El xT que se enseña junto a sus rupturas suma sólo las jugadas que entran.`
          : "De los nuestros, la mejor jugada de cada jugador en la última jornada."}{" "}
        Juego abierto (sin córner, falta ni saque de banda), en una posesión de
        su equipo en la que el jugador tiene {MIN_EVENTOS_PROPIOS} o más
        acciones o una conducción, y gana {MIN_METROS} m o más o entra en el
        área. <b className="text-white/80">La mejor</b>: la de más xT suyo (lo
        que suman sus pases acertados y sus conducciones); si dos están a ±
        {dec(EMPATE_XT)}, la de más metros. El percentil compara cada jugada con
        todas las que entran de los dos equipos en esos mismos partidos.
      </span>
    </details>
  );
}

function Calculo({
  modo,
  equipo,
  partidos,
  indice,
  jugadorPedido,
}: {
  modo: Modo;
  equipo: string;
  partidos: PartidoArchivo[];
  indice: Indice;
  /** `?jugador=` (sólo rival): se añade su grupo aunque no esté entre los 3 de más xT y abre en su mejor jugada. */
  jugadorPedido: string;
}) {
  const ids = useMemo(() => partidos.map((p) => String(p.partido)), [partidos]);
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(
    ...ids.map(DOCS_OPTA.directo),
  );

  const calculo = useMemo<{
    /** Los de la lista: las amenazas y, al final, el jugador pedido por la URL si no estaba. */
    grupos: JugadorJQR[];
    /** Sólo las amenazas de verdad (sin el pedido): de aquí sale el titular. */
    amenazas: JugadorJQR[];
    base: Jugada[];
    partidos: number;
    pedido: JugadorJQR | null;
    resumen: ReturnType<typeof resumenAmenazas> | null;
  } | null>(() => {
    /* Mientras llegan, nada; si alguno no existe, se sigue con los que hay. */
    if (cargando && docs.some((d) => d == null)) return null;
    /* La misma conversión que usa hooks/useAmenazasRival.ts (Coding y Clips del rival). */
    const ps: PartidoJQR[] = [];
    docs.forEach((d, i) => {
      const p = partidoJQRDe(d, ids[i], String(partidos[i].fecha ?? ""), modo === "nosotros" ? { castilla: true } : { equipo });
      if (p) ps.push(p);
    });
    const conEventos = ps.filter((p) => p.eventos.length > 0);
    if (!conEventos.length) return { grupos: [], amenazas: [], base: [], partidos: 0, pedido: null, resumen: null };
    const sel = modo === "rival" ? seleccionRivalCompleta(conEventos) : null;
    const amenazas = sel ? sel.grupos : seleccionNuestra(conEventos[0]);
    /* El resumen compartido, antes de añadir al jugador pedido: los 3 de siempre. */
    const resumen = sel ? { ...resumenAmenazas(conEventos, sel), pedidos: ids } : null;
    let pedido: JugadorJQR | null = null;
    if (modo === "rival" && jugadorPedido) {
      const suyos = conEventos.flatMap((p) => p.jugadores.filter((j) => j.teamId === p.teamId));
      const quien = casaNombre(jugadorPedido, suyos, (j) => j.nombre);
      if (quien) {
        pedido = amenazas.find((g) => g.jugadorId === quien.id) ?? grupoDelJugador(conEventos, quien.id);
      }
    }
    /* 25/12/2026: el pedido va sólo a la lista de jugadas (copia nueva: la selección no se toca) y nunca pasa por amenaza. */
    const grupos = pedido && !amenazas.includes(pedido) ? [...amenazas, pedido] : amenazas;
    return {
      grupos,
      amenazas,
      pedido,
      resumen,
      /* La base del percentil: todas las jugadas que entran de los dos equipos en esos partidos. */
      base: baseDeJugadas(conEventos),
      partidos: conEventos.length,
    };
  }, [docs, cargando, ids, partidos, modo, equipo, jugadorPedido]);
  const grupos = calculo?.grupos ?? null;
  /* Coding y Clips del rival leen de aquí quién amenaza (unos cientos de bytes en el aparato). */
  const resumenCompartido = calculo?.resumen ?? null;
  useEffect(() => {
    if (resumenCompartido) guardaAmenazas(resumenCompartido);
  }, [resumenCompartido]);

  /* En el orden de la lista: por jugador y, dentro, por amenaza (xT suyo). */
  const lista = useMemo(
    () => (grupos ?? []).flatMap((g) => [...g.jugadas].sort((a, b) => b.xtSuyo - a.xtSuyo)),
    [grupos],
  );
  /* Todas las que entran (el campo de conjunto deja elegir cualquiera, no sólo las de la lista). */
  const todasJugadas = useMemo(() => (grupos ?? []).flatMap((g) => g.todas), [grupos]);
  const [elegida, setElegida] = useState("");
  /* El filtro del campo de conjunto (ronda 3): null = el jugador del titular; "todos" = las de todos. */
  const [filtroCampo, setFiltroCampo] = useState<string | null>(null);
  const salaRef = useRef<HTMLDivElement>(null);
  const elige = (id: string) => {
    setElegida(id);
    /* Si la elegida es de otro jugador, el campo pasa a ese jugador (si no, no se vería). */
    const de = todasJugadas.find((j) => j.id === id)?.jugadorId;
    if (de && filtroCampo !== "todos") setFiltroCampo(de);
    /* En el móvil la sala va encima de la lista: se sube a ella. */
    if (window.innerWidth < 1024)
      salaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const delPedido = calculo?.pedido ? ([...calculo.pedido.jugadas].sort((a, b) => b.xtSuyo - a.xtSuyo)[0] ?? null) : null;
  const jugada = lista.find((j) => j.id === elegida) ?? todasJugadas.find((j) => j.id === elegida) ?? delPedido ?? lista[0] ?? null;
  /* 15/12/2026 (expertos): J/K y la cuenta atrás pasan de jugada; «para la charla» se guarda en este aparato. */
  const navega = (d: number) => {
    if (!jugada || !lista.length) return;
    const k = lista.findIndex((x) => x.id === jugada.id);
    const sig = lista[(k + d + lista.length) % lista.length];
    if (sig) setElegida(sig.id);
  };
  const [auto, setAuto] = useState(true);
  const [charla, setCharla] = useState<string[]>([]);
  useEffect(() => {
    let vivo = true;
    void Promise.resolve().then(() => {
      try {
        const g = JSON.parse(window.localStorage.getItem(CLAVE_CHARLA) ?? "[]");
        if (vivo && Array.isArray(g))
          setCharla(g.filter((x) => typeof x === "string"));
      } catch {
        /* nada guardado */
      }
    });
    return () => {
      vivo = false;
    };
  }, []);
  const alternaMarca = (id: string) => {
    /* 16/12/2026 (expertos): el botón dice lo que hace y se confirma con aviso propio. */
    if (charla.includes(id)) aviso.info("Quitada de la charla");
    else aviso.exito("Guardada para la charla en este aparato: «Copiar las guardadas» las lleva al portapapeles");
    setCharla((c) => {
      const n = c.includes(id) ? c.filter((x) => x !== id) : [...c, id];
      try {
        window.localStorage.setItem(CLAVE_CHARLA, JSON.stringify(n));
      } catch {
        /* sin almacenamiento */
      }
      return n;
    });
  };
  const marcadas = lista.filter((j) => charla.includes(j.id));
  const copiaCharla = async () => {
    const texto = marcadas
      .map(
        (j) =>
          `${j.jugador} · ${minutoTexto(j.minuto, j.parte)} vs ${j.rival} (${j.fecha.split("-").reverse().join("/")}) · ${Math.round(j.metros)} m · ${j.final.remate ? j.final.resultado.toLowerCase() : j.final.texto}`,
      )
      .join("\n");
    try {
      await navigator.clipboard.writeText(texto);
      aviso.exito("Jugadas para la charla copiadas");
    } catch {
      aviso.error("No se ha podido copiar");
    }
  };

  if (grupos == null)
    return (
      <p className="text-white/60">
        Leyendo el evento a evento de{" "}
        {partidos.length === 1
          ? "su partido"
          : `sus ${partidos.length} partidos`}
        …
      </p>
    );
  if (!lista.length)
    return (
      <p className="text-white/60">
        Ninguna jugada cumple el criterio en{" "}
        {partidos.length === 1 ? "este partido" : "estos partidos"}.
      </p>
    );

  const amenazas = calculo!.amenazas;
  const nJugadores = amenazas.length;
  /* 25/12/2026 (experto de fútbol: «7 m · P10 se lee como malo; lo que vale es la amenaza»): la lista se rotula por la amenaza y su percentil. */
  const xtBase = calculo!.base.map((b) => b.xtSuyo);
  const pXt = (j: Jugada) => percentil(j.xtSuyo, xtBase);
  /*
  | La conclusión de arriba (25/12/2026, ronda 2 de los jueces: «3 de 15»
  | contaba sólo las 5 mejores de cada uno y «+0,08 de xT» era una jugada
  | suelta). Ahora todo sale de TODAS las jugadas que entran (`todas` de cada
  | jugador) y el titular del rival usa el total del jugador —jugadas,
  | partidos, carril— y acaba en una orden para los nuestros.
  */
  const todasLista = todasJugadas;
  const conRemate = todasLista.filter((j) => j.final.remate).length;
  const amenaza = modo === "rival" ? (amenazas[0] ?? null) : ([...amenazas].sort((a, b) => b.total - a.total || (b.jugadas[0]?.xtSuyo ?? 0) - (a.jugadas[0]?.xtSuyo ?? 0))[0] ?? null);
  const huellaAmenaza = amenaza ? huellaDe(amenaza.todas) : null;
  const partidosAmenaza = amenaza ? partidosConJugadas(amenaza) : 0;
  /*
  | Ronda 3 (25/12/2026): UNA base de partidos para titular, lista y pie del
  | vídeo («en 4 de sus últimos 5 partidos», lib: basePartidos), el titular y
  | la orden salen del mismo resumen que leen Coding y Clips del rival, y la
  | orden se completa con lo que ya se sabe («12 de 21 acaban en el área…»).
  */
  const fichaAmenaza = modo === "rival" && amenaza ? amenazaDe(amenaza) : null;
  const ordenMas = fichaAmenaza ? ordenCompleta(fichaAmenaza) : null;
  /*
  | 27/12/2026 (análisis y marketing: «tres líneas de conclusión y dos órdenes con flecha»): el titular
  | de una línea y, debajo, UNA línea con lo que pesa y todas las órdenes tras una sola flecha; el
  | «7 de 40 con remate» de los tres, al rótulo de «Los 3».
  */
  const ordenCarril = fichaAmenaza?.arranque ? ordenContra(fichaAmenaza.arranque.carril) : null;
  const lineaOrden = ordenMas ? `${ordenMas.hechos} → ${[ordenCarril, ordenMas.orden].filter(Boolean).join(" y ")}` : null;
  const conclusion = amenaza && huellaAmenaza && amenaza.total > 0
    ? modo === "rival" && fichaAmenaza
      ? `${corto(amenaza.jugador)} es su amenaza: ${fraseAmenaza(fichaAmenaza, amenaza.partidos)}${ordenCarril && !lineaOrden ? ` → ${ordenCarril}` : ""}`
      : `${corto(amenaza.jugador)} rompe más (${amenaza.total} de ${todasLista.length}${huellaAmenaza.arranque ? `, ${huellaAmenaza.arranque.veces} por ${carrilTexto(huellaAmenaza.arranque.carril)}` : ""}); ${conRemate} de ${todasLista.length} acaban en remate`
    : null;
  /* El orden de la lista, a la vista: por amenaza (xT suyo), de más a menos. */
  const gruposTodos = grupos!.map((g) => ({ ...g, jugadas: [...g.jugadas].sort((a, b) => b.xtSuyo - a.xtSuyo) }));
  /* El campo de conjunto: abre en el jugador del titular (rival); «Todos» enseña las de todos. */
  const filtroActivo = modo === "rival" ? (filtroCampo ?? (calculo?.pedido && calculo.pedido.total > 0 ? calculo.pedido.jugadorId : null) ?? amenaza?.jugadorId ?? "todos") : "todos";
  const enCampo = filtroActivo === "todos" ? todasLista : todasLista.filter((j) => j.jugadorId === filtroActivo);
  /* 27/12/2026 (análisis: «la lista tiene desplazamiento propio y Campeny no se ve»): la lista sigue al jugador elegido en los Segmentos. */
  const gruposOrd = filtroActivo === "todos" ? gruposTodos : gruposTodos.filter((g) => g.jugadorId === filtroActivo);
  const delElegido = filtroActivo !== "todos" ? gruposOrd[0] ?? null : null;
  return (
    <div className="space-y-4">
      {conclusion && (
        <div className="space-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg">{conclusion}</h2>
          <InfoTip etiqueta="Cómo se cuenta">
            {modo === "rival" && amenaza ? (
              <>
                {amenaza.jugador}: {rupturasTexto(amenaza.total)} (jugadas que entran) {basePartidos(partidosAmenaza, amenaza.partidos)} con evento a evento.
                Los {nJugadores} de la lista se eligen por su amenaza esperada (xT) en todos sus pases y conducciones ({amenaza.jugador}: {conSigno(amenaza.xtPartidos ?? 0)}); el xT de sus {rupturasTexto(amenaza.total)} suma {conSigno(amenaza.xtRupturas)}. xT es cuánto sube la probabilidad de gol con cada pase o conducción, según desde dónde y hacia dónde va el balón.
                El carril es desde el que ataca (su izquierda es nuestra derecha). «Acaban en el área»: deja el balón dentro del área. «Tras robo»: su equipo roba y le llega en 10 s o menos. De las {todasLista.length} jugadas de los {nJugadores} jugadores de la lista, {conRemate} acaban en remate. Coding y Clips del rival usan estos mismos jugadores y cifras.
              </>
            ) : (
              <>
                Todas las jugadas que entran en la jornada ({todasLista.length}, de {nJugadores} jugadores); la lista enseña la mejor de cada uno. xT (amenaza esperada): cuánto sube la probabilidad de gol con cada pase o conducción.
              </>
            )}
          </InfoTip>
          {todasLista.length <= TENDENCIA_JUGADAS * 2 && <Pastilla color="#8A8F98">tendencia · {todasLista.length} jugadas</Pastilla>}
        </div>
        {ordenMas && lineaOrden && (
          <p className="text-sm leading-snug text-white/80">
            {ordenMas.hechos} <b className="text-white">{lineaOrden.slice(ordenMas.hechos.length + 1)}</b>
          </p>
        )}
        </div>
      )}
      {calculo?.pedido && calculo.pedido.total === 0 && (
        <p className="text-sm text-white/65">{calculo.pedido.jugador}: ninguna jugada suya entra en estos {calculo.partidos} partidos (juego abierto, {MIN_METROS} m o más o entra en el área).</p>
      )}
      {/* 25/12/2026 (ronda 2: «el campo existe pero no se ve»): todas las jugadas, a lo ancho, bajo el titular; también a 390 px. */}
      {/* Ronda 3: filtro por jugador (abre en el del titular) y la elegida, blanca y gruesa, encima. */}
      {modo === "rival" && grupos!.length > 1 && todasLista.length > 1 && (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Segmentos
            etiqueta="Jugadas del campo"
            valor={filtroActivo}
            onCambia={setFiltroCampo}
            opciones={[
              modo === "rival" ? { k: "todos", t: `Los ${nJugadores} · ${conRemate} de ${todasLista.length} con remate` } : { k: "todos", t: "Todos", n: todasLista.length },
              ...grupos!.filter((g) => g.total > 0).map((g) => ({ k: g.jugadorId, t: `${g.dorsal ? `${g.dorsal} ` : ""}${corto(g.jugador)}`, n: g.total })),
            ]}
          />
        </div>
      )}
      <Conjunto lista={enCampo} total={todasLista.length} elegida={jugada} elige={elige} />
    <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
      {/* 16/12/2026 (expertos): en el móvil, la lista quedaba al final; arriba, un selector. Ronda 3: opciones cortas y agrupadas por jugador. */}
      <label className="order-0 flex min-w-0 flex-col gap-1 text-xs text-white/60 lg:hidden">
        {modo === "nosotros" && jugada ? `${rotuloPartido(jugada, indice, modo)} · ` : ""}
        {modo === "rival" ? `Las ${JUGADAS_POR_JUGADOR} mejores de cada uno (${lista.length} de ${todasLista.length})` : `La mejor de cada uno (${lista.length})`}
        <select
          aria-label="Jugada"
          value={jugada?.id ?? ""}
          onChange={(e) => elige(e.target.value)}
          className="min-h-[40px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white"
        >
          {modo === "rival"
            ? gruposOrd.filter((g) => g.jugadas.length).map((g) => (
                <optgroup key={g.jugadorId} label={`${g.dorsal ? `${g.dorsal} · ` : ""}${g.jugador} (${g.total})`}>
                  {g.jugadas.map((j) => (
                    <option key={j.id} value={j.id}>
                      {opcionCorta(j, modo)}
                    </option>
                  ))}
                </optgroup>
              ))
            : lista.map((j) => (
                <option key={j.id} value={j.id}>
                  {opcionCorta(j, modo)}
                </option>
              ))}
        </select>
      </label>
      {/* Con altura propia y la barra a la vista (expertos: el último se cortaba sin aviso). */}
      <aside className="order-2 min-w-0 space-y-3 lg:order-1 lg:max-h-[min(78vh,760px)] lg:overflow-y-scroll lg:rounded-2xl lg:border lg:border-white/10 lg:p-2 lg:[scrollbar-gutter:stable]">
        {modo === "nosotros" && (
          <p className="text-xs text-white/55">
            {jugada ? rotuloPartido(jugada, indice, modo) : fechaEs(String(partidos[0].fecha ?? ""))}
          </p>
        )}
        <p className="text-[11px] text-white/50">
          {delElegido ? corto(delElegido.jugador) : `${nJugadores} ${nJugadores === 1 ? "jugador" : "jugadores"}`}
          {!delElegido && nJugadores > 5 ? " · desliza para ver todos" : ""} · sus jugadas, ordenadas por
          amenaza (xT, lo que la jugada sube la probabilidad de gol)
        </p>
        <p className="text-[11px] text-white/55">⚽ gol · ◎ remate · ▸ pisa el área · · sin remate</p>
        {gruposOrd.map((g) => (
          <div
            key={g.jugadorId}
            className="rounded-2xl border border-white/10 bg-white/[0.03] p-2.5"
          >
            {modo === "rival" && (
              <div className="px-1.5 pb-2">
                <p className="text-sm font-semibold">
                  {g.dorsal && (
                    <span className="mr-1.5 tabular-nums text-white/55">
                      {g.dorsal}
                    </span>
                  )}
                  {g.jugador}
                </p>
                <p className="text-[11px] text-white/55">
                  {g.total
                    ? `${rupturasTexto(g.total)} ${basePartidos(partidosConJugadas(g), g.partidos)} · xT de esas ${g.total} ${conSigno(g.xtRupturas)} · las ${g.jugadas.length} mejores${g.total <= TENDENCIA_JUGADAS ? " (tendencia)" : ""}`
                    : "ninguna jugada entra"}
                </p>
              </div>
            )}
            <ul className="space-y-1">
              {g.jugadas.map((j) => (
                <li key={j.id} className="flex items-stretch gap-1">
                  <button
                    type="button"
                    onClick={() => elige(j.id)}
                    title="Ver esta jugada en el vídeo"
                    className={`min-w-0 flex-1 rounded-xl border px-2.5 py-2 text-left text-sm ${jugada?.id === j.id ? "border-white/40 bg-white/10" : "border-transparent hover:border-white/20"}`}
                  >
                    <span className="flex items-baseline gap-2">
                      <span
                        aria-hidden
                        className="shrink-0"
                        title={
                          j.final.remate
                            ? j.final.resultado
                            : j.entraArea
                              ? "Pisa el área"
                              : "Sin remate"
                        }
                      >
                        {j.final.remate
                          ? j.final.gol
                            ? "⚽"
                            : "◎"
                          : j.entraArea
                            ? "▸"
                            : "·"}
                      </span>
                      <b className="min-w-0 truncate">
                        {modo === "rival" ? `vs ${j.rival}` : j.jugador}
                      </b>
                      <span className="ml-auto shrink-0 tabular-nums text-white/60">
                        {minutoTexto(j.minuto, j.parte)}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs tabular-nums text-white/60">
                      {modo === "rival" &&
                        `${j.fecha.slice(8, 10)}/${j.fecha.slice(5, 7)} · `}
                      <b className="text-white/90">xT {conSigno(j.xtSuyo)}</b>
                      {pXt(j) != null ? ` · P${pXt(j)}` : ""} · {Math.round(j.metros)} m
                      {j.final.remate
                        ? ` · ${j.final.resultado.toLowerCase()}`
                        : j.entraArea
                          ? " · pisa el área"
                          : ""}
                      {modo === "nosotros" &&
                        ` · mejor de ${g.total}${g.total <= TENDENCIA_JUGADAS ? " (tendencia)" : ""}`}
                    </span>
                  </button>
                  {modo === "nosotros" && (
                    <Link
                      href={fichaDe(j.jugador)}
                      aria-label={`La ficha de ${j.jugador} en Individual`}
                      title={`La ficha de ${j.jugador} en Individual`}
                      className="grid w-8 shrink-0 place-items-center rounded-xl border border-transparent text-white/55 hover:border-white/20 hover:text-white"
                    >
                      <UserRound size={14} aria-hidden />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </aside>
      {/* En el móvil, primero la sala y debajo la lista. */}
      {jugada && (
        <div
          ref={salaRef}
          className="order-1 flex min-w-0 scroll-mt-20 flex-col gap-4 lg:order-2"
        >
          {(() => {
            const g =
              grupos!.find((x) => x.jugadorId === jugada.jugadorId) ?? null;
            return (
              <>
                {/* 25/12/2026 (ronda 2, marketing): la tarjeta del jugador, encima del vídeo también en el móvil. */}
                {g && (
                  <div className="min-w-0">
                    <Huella
                      grupo={g}
                      elegida={jugada}
                      elige={elige}
                      modo={modo}
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <Detalle
                    key={jugada.id}
                    jugada={jugada}
                    grupo={g}
                    base={calculo!.base}
                    partidosBase={calculo!.partidos}
                    modo={modo}
                    indice={indice}
                    navega={lista.length > 1 ? navega : undefined}
                    marcada={charla.includes(jugada.id)}
                    alternaMarca={() => alternaMarca(jugada.id)}
                    autoSiguiente={auto}
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                    <button
                      type="button"
                      onClick={() => alternaMarca(jugada.id)}
                      className={`rounded-full border px-3 py-1 ${charla.includes(jugada.id) ? "border-[#C8A96B]/70 bg-[#C8A96B]/15 text-[#E9D5A8]" : "border-white/15 text-white/70"}`}
                      title="Guarda la jugada en este aparato para la charla (tecla M)"
                    >
                      {charla.includes(jugada.id)
                        ? "★ Guardada para la charla · quitar"
                        : "☆ Guardar para la charla"}
                    </button>
                    {marcadas.length > 0 && (
                      <button
                        type="button"
                        onClick={copiaCharla}
                        className="rounded-full border border-white/15 px-3 py-1 text-white/70 hover:bg-white/10"
                      >
                        Copiar las {marcadas.length} guardadas al portapapeles
                      </button>
                    )}
                    <label className="ml-auto flex items-center gap-1.5 text-xs text-white/60">
                      <input
                        type="checkbox"
                        checked={auto}
                        onChange={(e) => setAuto(e.target.checked)}
                        className="accent-[#C8A96B]"
                      />
                      Al acabar, la siguiente
                    </label>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      )}
    </div>
    </div>
  );
}

/*
| LA SALA DE LA JUGADA (15/12/2026). El analista: «que se pueda ver con el
| vídeo integrado y que vaya poniendo los datos» y «algo mucho más top».
|
| - El vídeo es el HLS de la parte entera que el ordenador del club pide a
|   Opta cada 6 h (scripts/opta-video-partes.mjs → `opta:video-partes`: los
|   partidos del Castilla y los 5 últimos del próximo rival). Se corta aquí:
|   4 s antes de que le llegue el balón y 3 s después del final.
| - Encima, el rótulo de televisión: nombre, reloj de partido, contadores que
|   corren con la jugada (metros, «desde medio campo», líneas, rivales, xT),
|   el aviso de cada hito y el campo pequeño con la estela.
| - Debajo, la línea de tiempo con los hitos (se pincha y salta) y la tarjeta
|   con las cifras, que se encienden cuando la jugada las alcanza.
| - Sin vídeo vigente, la misma sala con el campo grande y un reloj propio.
| - El reloj de Opta y el del vídeo pueden ir 1-2 s cambiados: «Sincronía»
|   lo ajusta y se recuerda en el aparato.
*/

const ANTES_S = 4;
const DESPUES_S = 3;
/* Medido el 15/12/2026 con el reloj de la retransmisión en dos partidos: el vídeo de la parte va 1-2 s por delante del reloj de Opta. */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** El punto del tramo `t` a la fracción `f` (0-1). */
const punto = (t: TramoJQR, f: number) => ({
  x: t.x1 + (t.x2 - t.x1) * f,
  y: t.y1 + (t.y2 - t.y1) * f,
});
const fraccion = (t: TramoJQR, ahora: number) =>
  clamp((ahora - t.t1) / Math.max(0.05, t.t2 - t.t1), 0, 1);
const relojPartido = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Dónde va el balón en el segundo `t` (interpolado en el trayecto). */
function balonEn(tray: Jugada["trayecto"], t: number) {
  if (!tray.length) return null;
  if (t <= tray[0].t) return tray[0];
  for (let k = 1; k < tray.length; k++) {
    const a = tray[k - 1];
    const b = tray[k];
    if (t <= b.t) {
      const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
      return { t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
  }
  return tray[tray.length - 1];
}

/** Lo que marca cada contador en el segundo `t`. */
function lecturaEn(j: Jugada, t: number) {
  /* Metros: lo más lejos que ha llevado el balón él (hasta su última acción); al acabar, la cifra exacta. */
  const hastaSuyo = Math.min(t, j.tSuyo);
  let maxX = j.inicio.x;
  for (const p of j.trayecto) if (p.t <= hastaSuyo) maxX = Math.max(maxX, p.x);
  const b = balonEn(j.trayecto, hastaSuyo);
  if (b) maxX = Math.max(maxX, b.x);
  const metros =
    t >= j.tSuyo
      ? j.metros
      : clamp(((maxX - j.inicio.x) / 100) * 105, 0, Math.max(0, j.metros));

  let reloj: { s: number; listo: boolean } | null = null;
  if (j.desde) {
    const tA = j.desde.desdeMedio
      ? (j.hitos.find((h) => h.tipo === "medio")?.t ?? j.t0)
      : j.t0;
    const tB = tA + j.desde.s;
    if (t >= tA) reloj = { s: t >= tB ? j.desde.s : t - tA, listo: t >= tB };
  }
  const hechos = j.hitos.filter((h) => h.t <= t);
  return {
    metros,
    metrosListo: t >= j.tSuyo,
    reloj,
    lineas: hechos.filter((h) => h.tipo === "linea").length,
    /* Regates, aparte de los duelos aéreos (un duelo aéreo no deja atrás a nadie). */
    regates: hechos.filter((h) => h.tipo === "regate").length,
    xt: j.tramos.reduce((s, tr) => s + tr.xt * fraccion(tr, t), 0),
    xtSuyo: j.tramos
      .filter((tr) => tr.suyo)
      .reduce((s, tr) => s + tr.xt * fraccion(tr, t), 0),
    acabada: t >= j.tFin + 0.6,
  };
}

function Detalle({
  jugada,
  grupo,
  base,
  partidosBase,
  modo,
  indice,
  navega,
  marcada = false,
  alternaMarca,
  autoSiguiente = false,
}: {
  jugada: Jugada;
  grupo: JugadorJQR | null;
  base: Jugada[];
  partidosBase: number;
  modo: Modo;
  indice: Indice;
  /** Jugada anterior (-1) o siguiente (+1) de la lista (teclas J/K y la cuenta atrás). */
  navega?: (d: number) => void;
  marcada?: boolean;
  alternaMarca?: () => void;
  autoSiguiente?: boolean;
}) {
  /*
  | 15/12/2026 (lo de «Gol explicado» traído aquí): en las nuestras, el GPS
  | de la réplica del partido (2 por segundo, ±4 m) para ver a los once a la
  | vez que el vídeo y medir la carrera del que la rompe.
  */
  const { docs: docsGps } = useDocsOpta<[DocReplica]>(
    ...(modo === "nosotros" ? [`condicional:replica:${jugada.partido}`] : []),
  );
  const gps = useMemo(
    () => (docsGps[0]?.partes ? gpsDeJugada(docsGps[0], jugada) : null),
    [docsGps, jugada],
  );
  const [narrar, setNarrar] = useState(false);
  /* Dónde queda la jugada entre todas las de esos partidos (los dos equipos). */
  const notas = useMemo<Notas>(() => {
    const ritmos = base
      .map((b) => b.ritmo)
      .filter((r): r is number => r != null);
    return {
      xt: percentil(
        jugada.xtSuyo,
        base.map((b) => b.xtSuyo),
      ),
      metros: percentil(
        jugada.metros,
        base.map((b) => b.metros),
      ),
      ritmo: jugada.ritmo != null ? percentil(jugada.ritmo, ritmos) : null,
      n: base.length,
      partidos: partidosBase,
    };
  }, [base, jugada, partidosBase]);
  const remate = jugada.final.remate ? jugada.final : null;
  /* La parte del cuerpo sólo está en opta:remates (pesa): se pide al abrir una jugada que acaba en remate. */
  const { docs } = useDocsOpta<[TablaOpta]>(
    ...(remate ? [DOCS_OPTA.remates] : []),
  );
  const cuerpo = useMemo(() => {
    if (!remate || !docs[0]) return null;
    const r = rematesDe(docs[0]).find(
      (x) =>
        x.partido === jugada.partido &&
        x.parte === remate.parte &&
        Math.abs(x.segundo - remate.segundo) <= 1 &&
        x.tiradorId === remate.rematadorId,
    );
    return r?.cuerpo ? (CUERPO[r.cuerpo] ?? null) : null;
  }, [docs, remate, jugada.partido]);

  const fuente = useVideoDeLaParte(jugada.partido, jugada.parte);
  const desdeClip = jugada.t0 - ANTES_S;
  const hastaClip = jugada.tFin + DESPUES_S;

  const sala = useRef<HTMLDivElement>(null);
  const [lento, setLento] = useState(false);
  const [sonido, setSonido] = useState(false);
  const [ajuste, cambiaAjusteGuardado] = useSincronia();
  /*
  | 15/12/2026 (2.ª vuelta, «a trompicones»): el reloj compartido de la sala
  | (useRelojSala): manda el vídeo, se publica a ~30 por segundo y pausar o
  | cambiar la sincronía no hace saltar el vídeo.
  */
  const rel = useRelojSala({
    fuente,
    desde: desdeClip,
    hasta: hastaClip,
    ajuste,
    ritmo: lento ? 0.5 : 1,
    sonido,
  });
  const { enganchaVideo } = rel;
  const t = rel.t;
  const enMarcha = rel.enMarcha;
  const conVideo = rel.conVideo;
  const vuelta = rel.vuelta;
  const salta = (s: number) => {
    setCancelada(false);
    rel.salta(clamp(s, desdeClip, hastaClip), true);
  };
  const alternar = () => {
    setCancelada(false);
    rel.setEnMarcha((m) => !m);
  };
  const repite = () => {
    setCancelada(false);
    rel.otraVez();
  };
  const cambiaAjuste = (d: number) => cambiaAjusteGuardado(d);

  /* Al acabar, la siguiente jugada sola en 3 s (se puede cancelar). */
  const [cancelada, setCancelada] = useState(false);
  const cuentaAtras =
    rel.acabada && !enMarcha && Boolean(navega) && autoSiguiente && !cancelada;
  useEffect(() => {
    if (!cuentaAtras) return;
    const id = window.setTimeout(() => navega?.(1), 3000);
    return () => window.clearTimeout(id);
  }, [cuentaAtras, navega]);

  useTeclasSala({
    Espacio: alternar,
    ArrowRight: () => {
      const h = jugada.hitos.find((x) => x.t > t + 0.3);
      if (h) salta(h.t - 1.5);
    },
    ArrowLeft: () => {
      const hs = jugada.hitos.filter((x) => x.t < t - 2);
      salta(hs.length ? hs[hs.length - 1].t - 1.5 : desdeClip);
    },
    j: () => navega?.(-1),
    k: () => navega?.(1),
    r: repite,
    l: () => setLento((v) => !v),
    m: () => alternaMarca?.(),
  });
  const pantallaCompleta = () => {
    const el = sala.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => {});
  };

  const l = lecturaEn(jugada, t);
  const hito =
    [...jugada.hitos].reverse().find((h) => t >= h.t && t - h.t < 2.4) ?? null;
  const puesto = grupo
    ? grupo.jugadas.findIndex((j) => j.id === jugada.id)
    : -1;
  /* Narrar: la voz del navegador dice cada hito al pasar (un borrador, como en «Gol explicado»). */
  const dicho = useRef<number | null>(null);
  useEffect(() => {
    if (!narrar || !enMarcha || !hito || dicho.current === hito.t) return;
    dicho.current = hito.t;
    di(hito.texto);
  }, [narrar, enMarcha, hito]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  return (
    <div className="min-w-0 space-y-3">
      <div
        ref={sala}
        className="siempre-oscuro relative overflow-hidden rounded-2xl [&:fullscreen]:flex [&:fullscreen]:flex-col [&:fullscreen]:justify-center [&:fullscreen]:rounded-none"
        style={{
          background: "#05080B",
          boxShadow: "0 20px 60px rgba(0,0,0,.45)",
        }}
      >
        <div
          className="relative mx-auto aspect-video w-full"
          style={{ maxWidth: "calc((100vh - 120px) * 16 / 9)" }}
        >
          {conVideo ? (
            <video
              ref={enganchaVideo}
              playsInline
              muted
              preload="auto"
              className="absolute inset-0 h-full w-full object-contain"
              onClick={alternar}
            />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{
                background:
                  "radial-gradient(ellipse at center, #0F3A2A 0%, #05080B 75%)",
              }}
            >
              <div className="w-[88%]">
                <Campo jugada={jugada} t={t} grande />
              </div>
            </div>
          )}
          {!fuente.listo && (
            <div
              className="absolute inset-0 grid place-items-center text-sm"
              style={{ color: "rgba(255,255,255,.6)" }}
            >
              Buscando el vídeo de Opta…
            </div>
          )}
          <Rotulo
            jugada={jugada}
            t={t}
            lectura={l}
            hito={hito}
            conVideo={conVideo}
            gps={gps}
          />
          {cuentaAtras && (
            <div
              className="absolute inset-0 grid place-items-center"
              style={{ background: "rgba(5,8,11,.55)" }}
            >
              <div
                className="jqr-hito flex flex-col items-center gap-2 rounded-xl px-5 py-3"
                style={{ background: "rgba(5,8,11,.9)", color: "#FFFFFF" }}
              >
                <span className="fuente-club text-lg font-bold uppercase sm:text-2xl">
                  Siguiente jugada en 3 s
                </span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => navega?.(1)}
                    className="rounded-full px-3 py-1 text-sm font-bold"
                    style={{ background: AMARILLO, color: "#0B0F14" }}
                  >
                    Ya
                  </button>
                  <button
                    type="button"
                    onClick={() => setCancelada(true)}
                    className="rounded-full border px-3 py-1 text-sm"
                    style={{ borderColor: "rgba(255,255,255,.3)" }}
                  >
                    Quedarme
                  </button>
                </span>
              </div>
            </div>
          )}
          {marcada && (
            <span
              className="pointer-events-none absolute right-3 top-3 rounded-full px-2 py-0.5 text-xs font-bold"
              style={{ background: AMARILLO, color: "#0B0F14" }}
            >
              ★ Para la charla
            </span>
          )}
          {/* La portada: los 2,5 primeros segundos, la cifra clave antes de que arranque la jugada. */}
          {t < desdeClip + 2.6 && fuente.listo && (
            <Portada key={vuelta} jugada={jugada} notas={notas} />
          )}
          {/* El destello del borde en los hitos que cuentan. */}
          {hito && hito.tipo !== "arranca" && hito.tipo !== "final" && (
            <Destello key={`f-${hito.t}`} />
          )}
        </div>
        <TiraMovil jugada={jugada} t={t} lectura={l} conVideo={conVideo} />
        <Curva
          jugada={jugada}
          t={t}
          desde={desdeClip}
          hasta={hastaClip}
          salta={salta}
        />
        <Mandos
          enMarcha={enMarcha}
          alternar={alternar}
          repite={repite}
          lento={lento}
          alternarLento={() => setLento((v) => !v)}
          sonido={sonido}
          alternarSonido={() => setSonido((v) => !v)}
          conVideo={conVideo}
          ajuste={ajuste}
          cambiaAjuste={cambiaAjuste}
          pantallaCompleta={pantallaCompleta}
        />
        <Linea
          jugada={jugada}
          t={t}
          desde={desdeClip}
          hasta={hastaClip}
          salta={salta}
        />
        <ChuletaTeclas
          teclas={[
            ["Espacio", "ver / pausa"],
            ["← →", "hito anterior / siguiente"],
            ["J K", "jugada anterior / siguiente"],
            ["M", "para la charla"],
            ["R", "otra vez"],
            ["L", "cámara lenta"],
          ]}
        />
      </div>
      <p className="text-xs text-white/55">
        {conVideo
          ? ""
          : fuente.sinVideoOpta
            ? "Opta no tiene el vídeo de este partido: la jugada se ve sobre el campo con el reloj de Opta."
            : fuente.listo
            ? "Sin vídeo vigente de este partido (el ordenador del club lo renueva cada 6 h): la jugada se reproduce sobre el campo con el reloj de Opta."
            : ""}
        {grupo &&
          ` ${puesto > 0 ? `La ${puesto + 1}.ª` : "La mejor"} de ${grupo.total} jugadas de ${jugada.jugador}${grupo.partidos > 1 ? ` ${basePartidos(partidosConJugadas(grupo), grupo.partidos)}` : ""}${grupo.total <= TENDENCIA_JUGADAS ? " (pocas: tendencia)" : ""}.`}
      </p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          onClick={() => {
            if (narrar) window.speechSynthesis?.cancel();
            dicho.current = null;
            setNarrar((v) => !v);
          }}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${narrar ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/65"}`}
        >
          <Volume2 size={14} />{" "}
          {narrar ? "Narrando los hitos" : "Narrar los hitos"}
        </button>
        <span className="text-xs text-white/45">
          La voz del navegador, de borrador; para el vestuario, la del
          entrenador.
        </span>
      </div>
      {gps && <SalaGps jugada={jugada} gps={gps} t={t} salta={salta} />}
      <Tarjeta jugada={jugada} cuerpo={cuerpo} notas={notas} rotulo={rotuloPartido(jugada, indice, modo)} modo={modo} indice={indice} />
      <div className="flex flex-wrap items-center gap-2">
        <VideoOpta
          evento={{
            partido: jugada.partido,
            fecha: jugada.fecha,
            parte: remate ? remate.parte : jugada.parte,
            segundo: remate ? remate.segundo : jugada.segundo,
          }}
          etiqueta="Abrir la jugada en el vídeo de Opta"
          descripcion={`${jugada.jugador}, ${minutoTexto(jugada.minuto, jugada.parte)} vs ${jugada.rival}`}
        />
      </div>
    </div>
  );
}

type Lectura = ReturnType<typeof lecturaEn>;

/*
| 16/12/2026 (expertos: «5 s» en el vídeo y «≈ 10 s» en la tarjeta parecían dos
| tiempos): uno solo, con el mismo rótulo en el vídeo y en la tarjeta. En el
| vídeo corre desde que el balón pasa el medio campo y se para en el área (o
| en el remate) con la misma cifra que la tarjeta.
*/
function etiquetaTiempo(j: Jugada) {
  if (!j.desde) return "";
  const hasta = j.desde.hasta === "remate" ? "remate" : "área";
  return j.desde.desdeMedio ? `Medio campo → ${hasta}` : `Campo rival → ${hasta}`;
}
function definicionTiempo(j: Jugada) {
  if (!j.desde) return "";
  const hasta = j.desde.hasta === "remate" ? "el remate" : "que el balón entra en el área";
  return j.desde.desdeMedio
    ? `segundos desde que el balón pasa el medio campo hasta ${hasta} (reloj de Opta)`
    : `segundos desde que arranca, ya en campo rival, hasta ${hasta} (reloj de Opta)`;
}

/** Qué es la jugada: rompe líneas si el balón supera alguna; si no, ruptura hacia el área (25/12/2026, expertos). */
const nombreJugada = (j: Jugada) => (j.lineas ? `Rompe ${j.lineas === 1 ? "una línea" : `${j.lineas} líneas`}` : j.entraArea || j.finEnArea ? "Ruptura hacia el área" : "Ruptura");

/** Los contadores que corren con la jugada (encima del vídeo; en el móvil, debajo). */
function cifrasDe(jugada: Jugada, l: Lectura, t: number) {
  const cifras: { k: string; v: string; marca?: string; vivo: boolean }[] = [
    {
      k: "Metros ganados",
      v: `${Math.round(l.metros)} m`,
      marca: !l.metrosListo && t >= jugada.t0 ? "llevan" : undefined,
      vivo: !l.metrosListo && t >= jugada.t0,
    },
  ];
  /* 25/12/2026 (marketing: «5 s en el vídeo y 9 s en la tarjeta»): mientras corre, «llevan»; al acabar, la cifra final, la misma que la tarjeta. */
  if (jugada.desde)
    cifras.push({
      k: etiquetaTiempo(jugada),
      /* A segundos enteros: el reloj de Opta no da décimas (experto de análisis). */
      v: l.reloj ? `${Math.round(l.reloj.s)} s` : "—",
      marca: l.reloj && !l.reloj.listo ? "llevan" : "≈",
      vivo: Boolean(l.reloj && !l.reloj.listo),
    });
  /* 25/12/2026 (expertos: «rompe líneas con 0 líneas»): sólo si supera alguna. */
  if (jugada.lineas)
    cifras.push({
      k: "Líneas superadas",
      v: String(l.lineas),
      marca: "est.",
      vivo: false,
    });
  if (jugada.regates > 0)
    cifras.push({ k: "Regates ganados", v: String(l.regates), vivo: false });

  return cifras;
}

/** El rótulo de televisión encima del vídeo. Colores fijos: es una pieza de tele, igual en día y en noche. */
function Rotulo({
  jugada,
  t,
  lectura: l,
  hito,
  conVideo,
  gps,
}: {
  jugada: Jugada;
  t: number;
  lectura: Lectura;
  hito: HitoJQR | null;
  conVideo: boolean;
  gps?: GpsJugada | null;
}) {
  const f = jugada.final;
  const cifras = cifrasDe(jugada, l, t);
  /* El GPS sobre el vídeo (sólo las nuestras): un dato a la vez a la derecha y el velocímetro mientras corre. */
  const dato = gps?.lectura && !hito ? rotuloEn(gps.lectura.momentos, t) : null;
  const corriendo = gps?.lectura && t >= jugada.t0 - 4 && t <= jugada.tSuyo + 1;
  /* Un solo rótulo de cierre, abajo: desde el remate (o el final) hasta que acaba el corte. */
  const cierre = l.acabada || hito?.tipo === "remate" || hito?.tipo === "final";

  return (
    <div
      className="pointer-events-none absolute inset-0 select-none"
      style={{ color: "#FFFFFF" }}
    >
      {/* El hito del momento, en grande y de paso. El remate y el final no: van en el único rótulo de cierre, abajo (ronda 2: salían dos a la vez). */}
      {hito && !cierre && (
        <div
          key={`${hito.tipo}-${hito.t}`}
          className="jqr-hito absolute left-1/2 top-[17%] -translate-x-1/2 whitespace-nowrap rounded-md px-3 py-1.5 sm:px-5 sm:py-2.5"
          style={{
            background:
              hito.tipo === "remate" || hito.tipo === "final"
                ? AMARILLO
                : "rgba(5,8,11,.88)",
            color:
              hito.tipo === "remate" || hito.tipo === "final"
                ? "#0B0F14"
                : "#FFFFFF",
            borderLeft: `4px solid ${AMARILLO}`,
          }}
        >
          <p className="fuente-club text-sm font-bold uppercase tracking-wide sm:text-2xl">
            {hito.texto}
          </p>
        </div>
      )}

      {/* Abajo a la izquierda, como un rótulo de tele: el jugador y, debajo, los contadores que corren. El marcador de la retransmisión (arriba) queda a la vista. */}
      {/* 25/12/2026 (marketing: en el móvil tapaban medio vídeo): sólo desde 640 px. */}
      {dato && (
        <div className="hidden sm:block">
          <FichaDatoTV m={dato} />
        </div>
      )}
      {/* Subido del borde (editor de vídeo): margen de seguridad del 5 % y dos cifras como mucho.
          El velocímetro va en el mismo bloque, encima del nombre (16/12/2026): suelto a la
          derecha se apilaba con la ficha del GPS y el campo pequeño. */}
      {/* 25/12/2026 (ronda 2, marketing): en el móvil el nombre salía cortado («65:…»); va en la tarjeta de encima. Al acabar, deja sitio al rótulo de cierre. */}
      <div className={`absolute bottom-[5%] left-[3%] max-w-[64%] space-y-1.5 ${cierre ? "hidden" : "hidden sm:block"}`}>
        {corriendo && conVideo && (
          <div className="hidden w-[min(340px,100%)] sm:block">
            <VelocimetroTV enLinea v={gps!.velEn(t)} punta={gps!.punta} dorsal={jugada.dorsal} nombre={jugada.jugador.split(" ").slice(-1)[0]} />
          </div>
        )}
        <div
          className="flex w-fit max-w-full items-stretch overflow-hidden rounded-lg"
          style={PANEL_TV}
        >
          <div
            className="flex items-center px-2 text-sm font-black tabular-nums sm:px-3 sm:text-2xl"
            style={{ background: AMARILLO, color: "#0B0F14" }}
          >
            {jugada.dorsal || "—"}
          </div>
          <div className="min-w-0 px-2.5 py-0.5 sm:px-3.5 sm:py-1.5">
            <p
              className="whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.2em]"
              style={{ color: AMARILLO }}
            >
              {nombreJugada(jugada)}{" "}
              <span style={{ color: "rgba(255,255,255,.6)" }}>
                · {relojPartido(Math.max(0, t))}
              </span>
            </p>
            <p className="fuente-club truncate text-xs font-bold uppercase leading-tight sm:text-xl">
              {jugada.jugador}
            </p>
          </div>
        </div>
        <div className="hidden gap-1.5 sm:flex">
          {cifras.map((c, i) => (
            <div
              key={c.k}
              className={`${i >= 2 ? "hidden" : ""} min-w-[64px] rounded-lg px-2 py-1 sm:min-w-[104px] sm:px-3 sm:py-1.5`}
              style={{
                ...PANEL_TV,
                borderBottom: `3px solid ${c.vivo ? AMARILLO : "rgba(255,255,255,.18)"}`,
              }}
            >
              <p
                className="text-[8px] font-semibold uppercase tracking-[0.14em] sm:text-[10px]"
                style={{ color: "rgba(255,255,255,.62)" }}
              >
                {c.k}{" "}
                {c.marca && <span style={{ color: AMARILLO }}>{c.marca}</span>}
              </p>
              <p className="fuente-club text-base font-bold tabular-nums leading-tight sm:text-[28px]">
                {c.v}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Abajo a la derecha: el campo pequeño con la estela (con vídeo; sin él, el campo es la pantalla). */}
      {conVideo && (
        <div
          className="absolute bottom-[5%] right-[3%] hidden w-[24%] overflow-hidden rounded-lg sm:block"
          style={{
            border: "1px solid rgba(255,255,255,.14)",
            boxShadow: "0 10px 30px rgba(0,0,0,.5)",
          }}
        >
          <Campo jugada={jugada} t={t} />
        </div>
      )}

      {/* Al acabar: el remate o el final, y el xT, como cierre del rótulo. */}
      {cierre && (
        <div
          className="jqr-hito absolute inset-x-0 bottom-[5%] mx-auto w-fit max-w-[92%] rounded-md px-3 py-1.5 text-center sm:max-w-[48%] sm:px-5 sm:py-2"
          style={{
            background: "rgba(5,8,11,.9)",
            borderTop: `3px solid ${AMARILLO}`,
          }}
        >
          <p
            className="fuente-club text-base font-bold uppercase sm:text-2xl"
            style={{ color: AMARILLO }}
          >
            {f.remate
              ? (f.dePrimeras ? "Remate de primeras" : "Remate") +
                ` · ${f.resultado}`
              : f.texto}
          </p>
          <p
            className="text-[10px] tabular-nums sm:text-sm"
            style={{ color: "rgba(255,255,255,.8)" }}
          >
            {Math.round(jugada.metros)} m · xT suyo {conSigno(jugada.xtSuyo, 2)}
            {f.remate && f.xG != null ? ` · xG ${dec(f.xG)}` : ""}
          </p>
        </div>
      )}
    </div>
  );
}

/** En el móvil el vídeo es pequeño: los contadores y el campo van debajo, no encima. */
function TiraMovil({
  jugada,
  t,
  lectura: l,
  conVideo,
}: {
  jugada: Jugada;
  t: number;
  lectura: Lectura;
  conVideo: boolean;
}) {
  const cifras = cifrasDe(jugada, l, t);
  return (
    <div
      className="flex items-stretch gap-2 px-3 pt-3 sm:hidden"
      style={{ color: "#FFFFFF" }}
    >
      <div className="grid flex-1 grid-cols-2 gap-1.5">
        {cifras.map((c) => (
          <div
            key={c.k}
            className="rounded-md px-2 py-1.5"
            style={{
              background: "rgba(255,255,255,.06)",
              borderBottom: `3px solid ${c.vivo ? AMARILLO : "rgba(255,255,255,.18)"}`,
            }}
          >
            <p
              className="text-[9px] font-semibold uppercase leading-tight tracking-[0.12em]"
              style={{ color: "rgba(255,255,255,.62)" }}
            >
              {c.k}{" "}
              {c.marca && <span style={{ color: AMARILLO }}>{c.marca}</span>}
            </p>
            <p className="fuente-club text-xl font-bold tabular-nums leading-tight">
              {c.v}
            </p>
          </div>
        ))}
      </div>
      {conVideo && (
        <div
          className="w-[40%] shrink-0 self-center overflow-hidden rounded-md"
          style={{ border: "1px solid rgba(255,255,255,.18)" }}
        >
          <Campo jugada={jugada} t={t} />
        </div>
      )}
    </div>
  );
}

function Mandos(p: {
  enMarcha: boolean;
  alternar: () => void;
  repite: () => void;
  lento: boolean;
  alternarLento: () => void;
  sonido: boolean;
  alternarSonido: () => void;
  conVideo: boolean;
  ajuste: number;
  cambiaAjuste: (d: number) => void;
  pantallaCompleta: () => void;
}) {
  const boton =
    "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold";
  const estilo = (activo = false) => ({
    background: activo ? AMARILLO : "rgba(255,255,255,.08)",
    color: activo ? "#0B0F14" : "rgba(255,255,255,.88)",
  });
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-3 pt-3">
      <button
        type="button"
        onClick={p.alternar}
        className={boton}
        style={estilo(true)}
        aria-label={p.enMarcha ? "Pausa" : "Reproducir"}
      >
        {p.enMarcha ? (
          <Pause size={14} aria-hidden />
        ) : (
          <Play size={14} aria-hidden />
        )}
        {p.enMarcha ? "Pausa" : "Ver"}
      </button>
      <button
        type="button"
        onClick={p.repite}
        className={boton}
        style={estilo()}
      >
        <RotateCcw size={14} aria-hidden /> Otra vez
      </button>
      <button
        type="button"
        onClick={p.alternarLento}
        className={boton}
        style={estilo(p.lento)}
        aria-pressed={p.lento}
      >
        <Snail size={14} aria-hidden /> Cámara lenta
      </button>
      {p.conVideo && (
        <button
          type="button"
          onClick={p.alternarSonido}
          className={boton}
          style={estilo()}
          aria-label={p.sonido ? "Quitar el sonido" : "Poner el sonido"}
        >
          {p.sonido ? (
            <Volume2 size={14} aria-hidden />
          ) : (
            <VolumeX size={14} aria-hidden />
          )}
        </button>
      )}
      {p.conVideo && (
        <span
          className="inline-flex items-center gap-1 text-[11px]"
          style={{ color: "rgba(255,255,255,.6)" }}
          title="Si los rótulos van antes o después que la imagen, muévelos medio segundo cada vez (de salida, +1,5 s). Se recuerda en este aparato."
        >
          Sincronía
          <button
            type="button"
            onClick={() => p.cambiaAjuste(-0.5)}
            className="h-8 w-8 rounded-full"
            style={estilo()}
            aria-label="Rótulos medio segundo antes"
          >
            −
          </button>
          <span className="w-11 text-center tabular-nums">
            {p.ajuste > 0 ? "+" : p.ajuste < 0 ? "−" : ""}
            {dec(Math.abs(p.ajuste), 1)} s
          </span>
          <button
            type="button"
            onClick={() => p.cambiaAjuste(0.5)}
            className="h-8 w-8 rounded-full"
            style={estilo()}
            aria-label="Rótulos medio segundo después"
          >
            +
          </button>
        </span>
      )}
      <button
        type="button"
        onClick={p.pantallaCompleta}
        className={`${boton} ml-auto`}
        style={estilo()}
        aria-label="Pantalla completa"
      >
        <Maximize2 size={14} aria-hidden />
      </button>
    </div>
  );
}

const COLOR_HITO: Record<HitoJQR["tipo"], string> = {
  arranca: "#FFFFFF",
  medio: "#9FD3FF",
  linea: "#FF8A8A",
  regate: AMARILLO,
  duelo: AMARILLO,
  area: "#7CF0B2",
  remate: AMARILLO,
  final: "rgba(255,255,255,.7)",
};

/** La línea de tiempo del corte: los hitos en su segundo; se pincha para saltar. */
function Linea({
  jugada,
  t,
  desde,
  hasta,
  salta,
}: {
  jugada: Jugada;
  t: number;
  desde: number;
  hasta: number;
  salta: (s: number) => void;
}) {
  const pos = (s: number) =>
    `${clamp(((s - desde) / Math.max(1, hasta - desde)) * 100, 0, 100)}%`;
  return (
    <div className="px-3 pb-3 pt-2">
      <div
        className="relative h-7 cursor-pointer"
        role="slider"
        aria-label="Momento de la jugada"
        aria-valuemin={0}
        aria-valuemax={Math.round(hasta - desde)}
        aria-valuenow={Math.round(t - desde)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") salta(t + 1);
          if (e.key === "ArrowLeft") salta(t - 1);
        }}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          salta(desde + ((e.clientX - r.left) / r.width) * (hasta - desde));
        }}
      >
        <div
          className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full"
          style={{ background: "rgba(255,255,255,.14)" }}
        />
        <div
          className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full"
          style={{ width: pos(t), background: AMARILLO }}
        />
        {/* El tramo de la jugada, marcado. */}
        <div
          className="absolute top-1/2 h-3 -translate-y-1/2 rounded-sm"
          style={{
            left: pos(jugada.t0),
            width: `calc(${pos(jugada.tFin)} - ${pos(jugada.t0)})`,
            background: "rgba(255,216,77,.16)",
          }}
        />
        {jugada.hitos.map((h, i) => (
          <span
            key={i}
            title={`${relojPartido(h.t)} · ${h.texto}`}
            className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: pos(h.t),
              background: t >= h.t ? COLOR_HITO[h.tipo] : "#05080B",
              border: `2px solid ${COLOR_HITO[h.tipo]}`,
            }}
          />
        ))}
        <span
          className="absolute top-1/2 h-5 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ left: pos(t), background: "#FFFFFF" }}
        />
      </div>
    </div>
  );
}

/** El campo con la estela hasta el segundo `t`. `grande`: la pantalla entera cuando no hay vídeo. */
function Campo({
  jugada,
  t,
  grande = false,
}: {
  jugada: Jugada;
  t: number;
  grande?: boolean;
}) {
  const visibles = jugada.tramos
    .map((tr) => ({ tr, f: fraccion(tr, t) }))
    .filter((v) => v.f > 0);
  /* El aro: donde está ahora el jugador (conduce: va con el balón; pasa o remata: se queda donde lo hizo). */
  let aro = jugada.inicio;
  for (const { tr, f } of visibles)
    if (tr.suyo)
      aro = tr.tipo === "conduccion" ? punto(tr, f) : { x: tr.x1, y: tr.y1 };
  const b = balonEn(jugada.trayecto, t) ?? jugada.inicio;
  const { defensa, medio } = jugada.alturas;
  const hechas = new Set(
    jugada.hitos
      .filter((h) => h.tipo === "linea" && h.t <= t)
      .map((h) => h.texto),
  );

  /* 30/12/2026: como en la tele (el campo dibuja atacando a la derecha al equipo de la jugada). */
  const tele = useComoTele(jugada.partido, jugada.parte, jugada.equipo !== NOMBRE_CASTILLA_DIRECTO);

  return (
    <Cesped
      comoTele={tele}
      etiqueta={`La jugada de ${jugada.jugador}, ${minutoTexto(jugada.minuto, jugada.parte)}`}
      compacto={!grande}
    >
      {(
        [
          [medio, "medio (est.)", "la línea del medio"],
          [defensa, "defensa (est.)", "la línea defensiva"],
        ] as [number | null, string, string][]
      ).map(([h, rotulo, nombre]) => {
        if (h == null) return null;
        const rota = [...hechas].some((x) => x.includes(nombre));
        return (
          <g key={rotulo} opacity={rota ? 0.95 : 0.5}>
            <line
              x1={sx(h)}
              x2={sx(h)}
              y1={0}
              y2={sy(0)}
              stroke={rota ? "#FF5A5A" : "#FF8A8A"}
              strokeWidth={rota ? 5 : 2}
              strokeDasharray="4 8"
            />
            {grande && (
              <text x={sx(h) + 6} y={sy(0) - 8} fontSize={15} fill="#FF8A8A">
                {rota ? `${rotulo} · superada` : rotulo}
              </text>
            )}
          </g>
        );
      })}
      {visibles.map(({ tr, f }, i) => {
        const p = punto(tr, f);
        const col = tr.suyo ? AMARILLO : "rgba(255,255,255,0.6)";
        const ancho = tr.suyo ? (tr.tipo === "conduccion" ? 8 : 4) : 3;
        return (
          <g key={i}>
            {tr.suyo && tr.tipo === "conduccion" && (
              <line
                x1={sx(tr.x1)}
                y1={sy(tr.y1)}
                x2={sx(p.x)}
                y2={sy(p.y)}
                stroke={AMARILLO}
                strokeOpacity={0.25}
                strokeWidth={22}
                strokeLinecap="round"
              />
            )}
            <line
              x1={sx(tr.x1)}
              y1={sy(tr.y1)}
              x2={sx(p.x)}
              y2={sy(p.y)}
              stroke={tr.tipo === "pase" && !tr.ok ? "#FF8A8A" : col}
              strokeWidth={tr.tipo === "remate" ? 5 : ancho}
              strokeLinecap="round"
              strokeDasharray={tr.tipo === "pase" ? "12 9" : undefined}
            />
            {tr.tipo === "remate" && f >= 1 && (
              <circle
                cx={sx(100)}
                cy={sy(50)}
                r={12}
                fill="none"
                stroke={col}
                strokeWidth={5}
              />
            )}
          </g>
        );
      })}
      <circle
        cx={sx(jugada.inicio.x)}
        cy={sy(jugada.inicio.y)}
        r={7}
        fill={AMARILLO}
      />
      <circle
        cx={sx(aro.x)}
        cy={sy(aro.y)}
        r={22}
        fill="none"
        stroke={AMARILLO}
        strokeWidth={5}
      />
      {grande && (
        <text
          x={sx(aro.x)}
          y={sy(aro.y) - 30}
          textAnchor="middle"
          fontSize={20}
          fontWeight={800}
          fill={AMARILLO}
        >
          {jugada.dorsal ? `${jugada.dorsal} · ` : ""}
          {corto(jugada.jugador)}
        </text>
      )}
      <circle
        cx={sx(b.x)}
        cy={sy(b.y)}
        r={grande ? 9 : 13}
        fill="#FFFFFF"
        stroke="#0B0F14"
        strokeWidth={3}
      />
    </Cesped>
  );
}

type Notas = {
  xt: number | null;
  metros: number | null;
  ritmo: number | null;
  n: number;
  partidos: number;
};

const pTexto = (p: number | null) => (p == null ? "" : `P${p}`);
/** El percentil con el color de su tramo (pieza de tele: colores fijos): verde el tercio alto, rojo el bajo, gris en medio. */
const colorP = (p: number | null | undefined) =>
  p == null ? { background: "rgba(255,255,255,.1)", color: "#FFFFFF" } : p >= 67 ? { background: "rgba(47,191,113,.22)", color: "#7CF0B2" } : p <= 33 ? { background: "rgba(229,72,77,.22)", color: "#FF8A8A" } : { background: "rgba(255,255,255,.12)", color: "rgba(255,255,255,.85)" };
/** Los enlaces de la tarjeta (pieza de tele: colores fijos, igual en día y en noche). */
const ENLACE_TV = { background: "rgba(255,255,255,.08)", border: "1px solid rgba(255,255,255,.18)", color: "rgba(255,255,255,.85)" } as const;
const kmh = (v: number | null) => (v == null ? "—" : `≈ ${Math.round(v)} km/h`);

/*
| LA PORTADA (15/12/2026, experto de comunicación): los primeros 2,5 s del
| corte, encima del vídeo que ya corre detrás, el dorsal en grande, el nombre
| y las tres cifras finales. Luego se funde y queda la jugada.
*/
function Portada({ jugada, notas }: { jugada: Jugada; notas: Notas }) {
  return (
    <PortadaTV
      antetitulo={`${nombreJugada(jugada)} · ${jugada.equipo} vs ${jugada.rival} · ${minutoTexto(jugada.minuto, jugada.parte)}`}
      dorsal={jugada.dorsal}
      nombre={jugada.jugador}
      cifras={[
        ["metros", `${Math.round(jugada.metros)} m`],
        ["ritmo", kmh(jugada.ritmo)],
        [
          "amenaza",
          notas.xt != null ? `P${notas.xt}` : conSigno(jugada.xtSuyo),
        ],
      ]}
    />
  );
}

/*
| LA AMENAZA QUE VA SUMANDO (15/12/2026, experto de análisis): el xT suyo
| acumulado, interpolado en cada tramo, con el cursor del vídeo y los hitos.
| Se pincha para saltar.
*/
function Curva({
  jugada,
  t,
  desde,
  hasta,
  salta,
}: {
  jugada: Jugada;
  t: number;
  desde: number;
  hasta: number;
  salta: (s: number) => void;
}) {
  const puntos = useMemo(() => {
    const suyos = jugada.tramos.filter((tr) => tr.suyo);
    const N = 120;
    const ps: [number, number][] = [];
    for (let k = 0; k <= N; k++) {
      const s = desde + ((hasta - desde) * k) / N;
      ps.push([s, suyos.reduce((a, tr) => a + tr.xt * fraccion(tr, s), 0)]);
    }
    return ps;
  }, [jugada, desde, hasta]);
  const ahora = puntos.reduce((a, p) => (p[0] <= t ? p : a), puntos[0]);
  return (
    <CurvaTV
      titulo="Amenaza que va sumando · xT suyo"
      valor={conSigno(ahora?.[1] ?? 0)}
      puntos={puntos}
      t={t}
      desde={desde}
      hasta={hasta}
      marcas={jugada.hitos.map((h) => ({ t: h.t, color: COLOR_HITO[h.tipo] }))}
      salta={salta}
      etiqueta={`xT suyo acumulado en la jugada: llega a ${conSigno(jugada.xtSuyo)}`}
    />
  );
}

/*
| SU HUELLA (15/12/2026, experto de fútbol: «lo primero, antes del vídeo»):
| todas sus jugadas que entran, superpuestas, con por dónde arranca, dónde
| deja el balón, cómo le llega y con quién conecta. Se pincha una flecha para
| verla en vídeo.
*/
function Huella({
  grupo,
  elegida,
  elige,
  modo,
}: {
  grupo: JugadorJQR;
  elegida: Jugada;
  elige: (id: string) => void;
  modo: Modo;
}) {
  const h = useMemo(() => huellaDe(grupo.todas), [grupo]);
  const n = h.n;
  const frases: string[] = [];
  if (h.arranque)
    frases.push(
      `Arranca por el ${h.arranque.carril} en ${h.arranque.veces} de ${n}`.replace(
        "el banda",
        "la banda",
      ),
    );
  if (h.llegada)
    frases.push(`la deja en ${h.llegada.donde} en ${h.llegada.veces} de ${n}`);
  const gat = [
    h.gatillo.robo ? `${h.gatillo.robo} tras robo` : "",
    h.gatillo.pase
      ? `${h.gatillo.pase} de un pase${h.leDa ? ` (${h.leDa.veces} de ${h.leDa.nombre})` : ""}`
      : "",
    h.gatillo.propia ? `${h.gatillo.propia} la gana él` : "",
  ].filter(Boolean);
  const visibles = grupo.todas.slice(0, 16);
  const maxXt = Math.max(0.02, ...visibles.map((j) => Math.abs(j.xtSuyo)));
  /* 15/12/2026 (expertos): en una línea, para que el vídeo quede en el primer pantallazo; el mapa, al abrirla. */
  const [abierta, setAbierta] = useState(false);
  if (!abierta)
    return (
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className="siempre-oscuro flex w-full min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl px-4 py-2.5 text-left text-sm"
        style={{
          background: "#0B0F14",
          border: "1px solid rgba(255,255,255,.1)",
          color: "#FFFFFF",
        }}
        title="Ver su huella en el campo"
      >
        <span
          className="fuente-club shrink-0 text-lg font-bold uppercase"
          style={{ color: AMARILLO }}
        >
          {grupo.dorsal ? `${grupo.dorsal} · ` : ""}
          {grupo.jugador}
        </span>
        <span className="min-w-0" style={{ color: "rgba(255,255,255,.85)" }}>
          {frases.join("; ")}
          {gat.length ? ` · ${gat.join(" · ")}` : ""}
          {h.socio
            ? ` · socio: ${h.socio.nombre} (${h.socio.veces} de ${n})`
            : ""}
        </span>
        <span className="ml-auto shrink-0 text-xs" style={{ color: AMARILLO }}>
          Ver su huella ({n}) ▾
        </span>
      </button>
    );
  return (
    <div
      className="siempre-oscuro overflow-hidden rounded-2xl"
      style={{
        background: "#0B0F14",
        border: "1px solid rgba(255,255,255,.1)",
        color: "#FFFFFF",
      }}
    >
      <div className="grid gap-0 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="relative">
          <Cesped
            etiqueta={`La huella de ${grupo.jugador}: ${n} jugadas`}
            compacto
          >
            {visibles.map((j) => {
              const activa = j.id === elegida.id;
              return (
                <g
                  key={j.id}
                  onClick={() => elige(j.id)}
                  style={{ cursor: "pointer" }}
                  opacity={activa ? 1 : 0.55}
                >
                  <line
                    x1={sx(j.inicio.x)}
                    y1={sy(j.inicio.y)}
                    x2={sx(j.fin.x)}
                    y2={sy(j.fin.y)}
                    stroke="transparent"
                    strokeWidth={40}
                  />
                  <line
                    x1={sx(j.inicio.x)}
                    y1={sy(j.inicio.y)}
                    x2={sx(j.fin.x)}
                    y2={sy(j.fin.y)}
                    stroke={
                      activa
                        ? AMARILLO
                        : j.finEnArea
                          ? "#7CF0B2"
                          : "rgba(255,255,255,.75)"
                    }
                    strokeWidth={4 + (Math.max(0, j.xtSuyo) / maxXt) * 10}
                    strokeLinecap="round"
                  />
                  <circle
                    cx={sx(j.inicio.x)}
                    cy={sy(j.inicio.y)}
                    r={9}
                    fill={activa ? AMARILLO : "#FFFFFF"}
                  />
                  <circle
                    cx={sx(j.fin.x)}
                    cy={sy(j.fin.y)}
                    r={13}
                    fill="none"
                    stroke={activa ? AMARILLO : "#FFFFFF"}
                    strokeWidth={4}
                  />
                </g>
              );
            })}
          </Cesped>
          <p
            className="absolute bottom-2 left-3 text-[10px]"
            style={{ color: "rgba(255,255,255,.55)" }}
          >
            Ataca hacia la derecha · punto: arranca · aro: la deja · grosor: su
            xT
          </p>
        </div>
        <div className="min-w-0 space-y-2.5 p-4">
          <p
            className="text-[10px] font-bold uppercase tracking-[0.22em]"
            style={{ color: AMARILLO }}
          >
            <button
              type="button"
              onClick={() => setAbierta(false)}
              className="float-right text-[11px] normal-case tracking-normal"
              style={{ color: "rgba(255,255,255,.6)" }}
            >
              Plegar ▴
            </button>
            Su huella · {n} jugadas
            {modo === "rival"
              ? ` ${basePartidos(partidosConJugadas(grupo), grupo.partidos)}`
              : " en la jornada"}
          </p>
          <p className="fuente-club text-2xl font-bold uppercase leading-tight">
            {grupo.dorsal ? `${grupo.dorsal} · ` : ""}
            {grupo.jugador}
          </p>
          {frases.length > 0 && (
            <p className="text-sm leading-snug">{frases.join("; ")}.</p>
          )}
          {gat.length > 0 && (
            <p
              className="text-sm leading-snug"
              style={{ color: "rgba(255,255,255,.8)" }}
            >
              <b style={{ color: AMARILLO }}>Cómo le llega:</b>{" "}
              {gat.join(" · ")}.
            </p>
          )}
          {h.socio && (
            <p
              className="text-sm leading-snug"
              style={{ color: "rgba(255,255,255,.8)" }}
            >
              <b style={{ color: AMARILLO }}>Su socio:</b> conecta con{" "}
              {h.socio.nombre} en {h.socio.veces} de {n}.
            </p>
          )}
          <div
            className="flex flex-wrap gap-3 pt-1 text-xs tabular-nums"
            style={{ color: "rgba(255,255,255,.7)" }}
          >
            {h.metrosMediana != null && (
              <span>Mediana {Math.round(h.metrosMediana)} m</span>
            )}
            {h.ritmoMediana != null && (
              <span>Ritmo mediano ≈ {Math.round(h.ritmoMediana)} km/h</span>
            )}
          </div>
          {n < 8 && (
            <p
              className="text-[11px]"
              style={{ color: "rgba(255,255,255,.5)" }}
            >
              Muestra corta ({n} jugadas): tendencia, no regla.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/*
| EL CONJUNTO (25/12/2026, expertos: «la lista son tarjetas de texto; antes del
| vídeo, un campo con todas las rupturas»): cada jugada, del punto donde arranca
| al aro donde la deja; oro si acaba en remate, verde si pisa el área. Se pincha
| para verla.
*/
function Conjunto({ lista, total, elegida, elige }: { lista: Jugada[]; total: number; elegida: Jugada | null; elige: (id: string) => void }) {
  if (!lista.length || total < 2) return null;
  /* La elegida se pinta la última: blanca, gruesa y encima de todas (ronda 3: «la elegida es la que menos se ve»). */
  const visibles = lista.slice(0, 60);
  const activa = elegida ? visibles.find((j) => j.id === elegida.id) ?? null : null;
  const orden = activa ? [...visibles.filter((j) => j.id !== activa.id), activa] : visibles;
  const remates = lista.filter((j) => j.final.remate).length;
  const delMismo = new Set(lista.map((j) => j.jugadorId)).size === 1;
  return (
    <div className="siempre-oscuro overflow-hidden rounded-2xl" style={{ background: "#0B0F14", border: "1px solid rgba(255,255,255,.1)", color: "#FFFFFF" }}>
      <p className="px-3 pt-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em]" style={{ color: AMARILLO }}>
        {delMismo && lista.length < total ? `Las ${lista.length} de ${corto(lista[0].jugador)} (de ${total})` : `Las ${lista.length} jugadas`} · {remates} con remate
      </p>
      <Cesped etiqueta={`${lista.length} jugadas, de dónde arrancan a dónde dejan el balón`} compacto>
        {orden.map((j) => {
          const esLa = activa?.id === j.id;
          /* «#FFFFFE» y no «#FFFFFF»: el modo día pinta de oscuro los trazos #FFFFFF (globals.css) y la elegida debe verse blanca sobre el césped. */
          const col = esLa ? "#FFFFFE" : j.final.remate ? AMARILLO : j.finEnArea || j.entraArea ? "#7CF0B2" : "rgba(255,255,255,.55)";
          return (
            <g key={j.id} onClick={() => elige(j.id)} style={{ cursor: "pointer" }} opacity={activa && !esLa ? 0.6 : 1}>
              <title>{`${j.jugador} · ${minutoTexto(j.minuto, j.parte)} · xT ${conSigno(j.xtSuyo)}${j.final.remate ? ` · ${j.final.resultado.toLowerCase()}` : ""}`}</title>
              <line x1={sx(j.inicio.x)} y1={sy(j.inicio.y)} x2={sx(j.fin.x)} y2={sy(j.fin.y)} stroke="transparent" strokeWidth={36} />
              {esLa && <line x1={sx(j.inicio.x)} y1={sy(j.inicio.y)} x2={sx(j.fin.x)} y2={sy(j.fin.y)} stroke="#0B0F14" strokeWidth={20} strokeLinecap="round" />}
              <line x1={sx(j.inicio.x)} y1={sy(j.inicio.y)} x2={sx(j.fin.x)} y2={sy(j.fin.y)} stroke={col} strokeWidth={esLa ? 13 : 6} strokeLinecap="round" />
              <circle cx={sx(j.inicio.x)} cy={sy(j.inicio.y)} r={esLa ? 13 : 9} fill={col} />
              <circle cx={sx(j.fin.x)} cy={sy(j.fin.y)} r={esLa ? 17 : 13} fill="none" stroke={col} strokeWidth={esLa ? 6 : 4} />
              {j.dorsal && (!delMismo || esLa) && (
                /* Por debajo de 640 px, el dorsal más grande (se lee en el móvil). */
                <text x={sx(j.inicio.x)} y={sy(j.inicio.y) - 18} textAnchor="middle" fontWeight={800} fill={col} stroke="#0B0F14" strokeWidth={5} paintOrder="stroke" className="[font-size:20px] max-sm:[font-size:34px]">
                  {j.dorsal}
                </text>
              )}
            </g>
          );
        })}
      </Cesped>
      <p className="px-3 pb-2.5 pt-1 text-[10px]" style={{ color: "rgba(255,255,255,.6)" }}>
        Atacan hacia la derecha · punto: arranca (con su dorsal) · aro: la deja · <span style={{ color: AMARILLO }}>oro: remate</span> · <span style={{ color: "#7CF0B2" }}>verde: pisa el área</span> · blanca y gruesa: la que se ve
      </p>
    </div>
  );
}

/** La tarjeta de la jugada: las cifras finales (fijas, no corren) y lo que el vídeo no dice. */
function Tarjeta({
  jugada,
  cuerpo,
  notas,
  rotulo,
  modo,
  indice,
}: {
  jugada: Jugada;
  cuerpo: string | null;
  notas: Notas;
  /** «12/12/2026 · J16 · Real Zaragoza». */
  rotulo: string;
  modo: Modo;
  indice?: Indice;
}) {
  const f = jugada.final;
  /* 25/12/2026 (expertos): la amenaza primero (es lo que vale) y cada percentil con el color de su tramo. */
  const datos: { k: string; v: string; nota: string; def?: string; p?: number | null }[] = [
    {
      k: "Amenaza esperada (xT) suya",
      v: conSigno(jugada.xtSuyo),
      nota: pTexto(notas.xt),
      p: notas.xt,
      def: "lo que sube la probabilidad de gol con sus pases y conducciones",
    },
    {
      k: "Metros ganados",
      v: `${Math.round(jugada.metros)} m`,
      nota: pTexto(notas.metros),
      p: notas.metros,
    },
    {
      k: "Ritmo hacia portería",
      v: kmh(jugada.ritmo),
      nota: pTexto(notas.ritmo),
      p: notas.ritmo,
    },
  ];
  if (jugada.desde)
    datos.push({
      k: etiquetaTiempo(jugada),
      v: `≈ ${jugada.desde.s} s`,
      nota: "",
      def: definicionTiempo(jugada),
    });
  /* 25/12/2026 (expertos): «Líneas cruzadas 0» en una pantalla de romper líneas confundía; sólo cuando supera alguna. */
  if (jugada.lineas)
    datos.push({
      k: "Líneas superadas por el balón (est.)",
      v: String(jugada.lineas),
      nota: "",
    });
  if (jugada.regates)
    datos.push({ k: "Regates ganados", v: String(jugada.regates), nota: "" });
  if (jugada.duelos)
    datos.push({
      k: "Duelos aéreos ganados",
      v: String(jugada.duelos),
      nota: "",
    });

  let titular = "";
  let detalle = "";
  if (f.remate) {
    titular = f.dePrimeras ? "Remate de primeras" : "Remate";
    detalle = [
      f.rematadorId !== jugada.jugadorId
        ? `${corto(jugada.jugador)} rompe y asiste; remata ${f.rematador}`
        : `${corto(jugada.jugador)} rompe y remata`,
      cuerpo ?? "",
      f.xG != null ? `goles esperados (xG) ${dec(f.xG)}` : "",
      f.resultado,
    ]
      .filter(Boolean)
      .join(" · ");
  } else titular = f.texto;

  return (
    <div
      className="overflow-hidden rounded-2xl"
      style={{ background: "#0B0F14", color: "#FFFFFF" }}
    >
      <div className="flex items-stretch">
        <div
          className="flex min-w-[64px] items-center justify-center px-3 text-2xl font-black tabular-nums"
          style={{ background: AMARILLO, color: "#0B0F14" }}
        >
          {jugada.dorsal || "—"}
        </div>
        <div className="min-w-0 flex-1 px-4 py-2.5">
          <p className="fuente-club truncate text-xl font-bold uppercase leading-tight tracking-wide">
            {jugada.jugador}
          </p>
          <p className="text-xs" style={{ color: "rgba(255,255,255,0.65)" }}>
            {rotulo} · {minutoTexto(jugada.minuto, jugada.parte)} ·{" "}
            {jugada.gatillo.texto}
            {jugada.socio
              ? ` · ${jugada.socio.como === "remata" ? "remata" : "se la da a"} ${jugada.socio.nombre}`
              : ""}
          </p>
          {/* 16/12/2026 (expertos): a un toque, con el jugador y el partido ya elegidos. */}
          <p className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
            {modo === "nosotros" && (
              <>
                <Link href={fichaDe(jugada.jugador)} className="rounded-full px-2 py-0.5" style={ENLACE_TV} title={`La ficha de ${jugada.jugador} en Individual`}>
                  Su ficha ›
                </Link>
                <Link href={`${fichaDe(jugada.jugador)}&pestana=seguimiento`} className="rounded-full px-2 py-0.5" style={ENLACE_TV} title={`El seguimiento de ${jugada.jugador}`}>
                  Su seguimiento ›
                </Link>
                <Link href={hrefReplica(jugada.partido, jugada.parte, jugada.t0 - 1)} className="rounded-full px-2 py-0.5" style={ENLACE_TV} title="La réplica 2D del partido, en el minuto de la jugada">
                  Este partido en la Réplica 2D ({minutoTexto(jugada.minuto, jugada.parte)}) ›
                </Link>
                {f.remate && f.gol && (
                  <Link href={`/laboratorio/gol-explicado?partido=${encodeURIComponent(jugada.partido)}`} className="rounded-full px-2 py-0.5" style={ENLACE_TV}>
                    Gol explicado ›
                  </Link>
                )}
                {/* 25/12/2026 (expertos): cortarla en Coding con el partido y el minuto puestos. */}
                <Link href={hrefCodingPartido(jugada.fecha, indice?.get(jugada.partido)?.jornada ?? null, { parte: jugada.parte, s: jugada.t0 - ANTES_S })} className="rounded-full px-2 py-0.5" style={ENLACE_TV} title={`El coding del partido: la jugada es el ${minutoTexto(jugada.minuto, jugada.parte)}`}>
                  Cortar en Coding ›
                </Link>
              </>
            )}
            {modo === "rival" && (
              <>
                {/* 25/12/2026 (expertos): del jugador rival, a sus clips, a la ficha de su equipo y a Coding con el rival puesto. */}
                <Link href={`/laboratorio/jugadores-rival?equipo=${encodeURIComponent(jugada.equipo)}&jugador=${encodeURIComponent(jugada.jugador)}`} className="rounded-full px-2 py-0.5" style={ENLACE_TV} title={`Los clips de ${jugada.jugador}`}>
                  Sus clips ›
                </Link>
                {/* 25/12/2026 (ronda 2): la ficha abre al jugador (Plantillas rivales lo busca por nombre) y Coding llega con él elegido. */}
                <Link href={`/rivals?equipo=${encodeURIComponent(jugada.equipo)}&jugador=${encodeURIComponent(jugada.jugador)}`} className="rounded-full px-2 py-0.5" style={ENLACE_TV} title={`La ficha de ${jugada.jugador} en Plantillas rivales`}>
                  Su ficha ›
                </Link>
                <Link href={`/coding?ambito=rival&equipo=${encodeURIComponent(jugada.equipo)}&jugador=${encodeURIComponent(jugada.jugador)}`} className="rounded-full px-2 py-0.5" style={ENLACE_TV} title={`Cortar a ${jugada.jugador} en Coding, con él ya elegido`}>
                  Cortarle en Coding ›
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
      <div
        className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-px"
        style={{ background: "rgba(255,255,255,0.08)" }}
      >
        {datos.map((d) => (
          <div
            key={d.k}
            className="px-4 py-3"
            style={{ background: "#11161D" }}
          >
            <p
              className="text-[10px] font-semibold uppercase tracking-[0.14em]"
              style={{ color: "rgba(255,255,255,0.6)" }}
            >
              {d.k}
            </p>
            <p className="fuente-club mt-0.5 flex items-baseline gap-2 text-2xl font-bold tabular-nums">
              {d.v}
              {d.nota && (
                <span
                  className="rounded px-1.5 py-0.5 text-xs font-bold"
                  style={colorP(d.p)}
                  title={`Percentil entre ${notas.n} jugadas de los dos equipos en ${notas.partidos} ${notas.partidos === 1 ? "partido" : "partidos"}`}
                >
                  {d.nota}
                </span>
              )}
            </p>
            {d.def && (
              <p className="mt-0.5 text-[11px] leading-snug" style={{ color: "rgba(255,255,255,0.6)" }}>
                {d.def}
              </p>
            )}
          </div>
        ))}
      </div>
      {/* 16/12/2026 (expertos): contra qué es el percentil, a la vista, y si es poca base, tendencia. */}
      {(notas.xt != null || notas.metros != null) && (
        <p className="px-4 pt-2 text-[11px] leading-snug" style={{ color: "rgba(255,255,255,0.7)" }}>
          {(() => {
            const p = notas.xt ?? notas.metros ?? 50;
            return `P${p} = percentil ${p}: mejor que el ${p} % de las ${notas.n} jugadas que entran de los dos equipos en `;
          })()}
          {notas.partidos === 1 ? `ese partido (${rotulo})` : `esos ${notas.partidos} partidos`}; más es mejor. Verde, tercio alto; rojo, tercio bajo.
          {notas.n < 30 ? ` Con ${notas.n} jugadas, tendencia.` : ""}
        </p>
      )}
      <div
        className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3"
        style={{ borderTop: `3px solid ${AMARILLO}` }}
      >
        <p
          className="fuente-club text-lg font-bold uppercase"
          style={{ color: AMARILLO }}
        >
          {titular}
        </p>
        {detalle && (
          <p className="text-sm" style={{ color: "rgba(255,255,255,0.8)" }}>
            {detalle}
          </p>
        )}
      </div>
      <details
        className="px-4 pb-3 text-[11px] leading-snug"
        style={{ color: "rgba(255,255,255,0.55)" }}
      >
        <summary className="cursor-pointer">Cómo se cuenta</summary>
        <p className="mt-1">
          P = percentil entre las {notas.n} jugadas que entran de los dos
          equipos en{" "}
          {notas.partidos === 1
            ? "ese partido"
            : `esos ${notas.partidos} partidos`}{" "}
          (más es mejor). Ritmo ≈ metros hacia portería ÷ segundos desde que
          recibe hasta su última acción × 3,6: el avance del balón, no la
          velocidad del jugador. xT suyo: lo que cambia la amenaza esperada con
          sus pases acertados y sus conducciones (rejilla externa de Karun
          Singh, hecha con la Premier; los pases fallados cuentan 0). Líneas: el
          balón pasa la altura mediana de las acciones defensivas de sus
          defensas o sus medios en ese partido, no su posición en esa jugada.
          Los segundos son los del reloj de Opta, sin décimas; sin tracking, la
          trayectoria entre eventos es aproximada.
        </p>
      </details>
    </div>
  );
}

/* ---------------- EL GPS DE LOS NUESTROS EN LA JUGADA (15/12/2026) ---------------- */

type GpsJugada = {
  /** Posiciones de los nuestros en ese instante (segundo de partido). */
  en: (t: number) => { k: string; p: Punto; dorsal: string; suyo: boolean }[];
  /** El rastro del que la rompe entre dos segundos de partido (y su velocidad en cada punto). */
  rastro: (a: number, b: number) => Punto[];
  rastroVel: (a: number, b: number) => (number | null)[];
  punta: number | null;
  recorre: number | null;
  porDelante: number | null;
  hz: number;
  /** 15/12/2026 (expertos): arranque frente al pase, carrera, quién acompaña, vigilancias, y los rótulos para el vídeo. */
  lectura: LecturaRuptura | null;
  /** La velocidad estimada del que rompe en un segundo de partido. */
  velEn: (t: number) => number | null;
};

const metrosEntre = (a: Punto, b: Punto) =>
  Math.hypot((a[0] - b[0]) * 1.05, (a[1] - b[1]) * 0.68);

/**
 * Del documento de la réplica (posiciones de Opta 0-100, atacando a la
 * derecha, como el evento a evento): los once en cada instante, la punta de
 * velocidad del protagonista (≈: diferencia de posiciones a 2 s, GPS ±4 m;
 * lo que pase de 36 km/h se descarta), lo que recorre desde que recibe hasta
 * su última acción y cuántos compañeros van por delante del balón al soltarla.
 */
function gpsDeJugada(doc: DocReplica, j: Jugada): GpsJugada | null {
  const P = doc.partes[String(j.parte)];
  if (!P?.pasos) return null;
  const prep = preparaReplica(doc);
  const clave =
    Object.entries(doc.jugadores).find(([, J]) => J.id === j.jugadorId)?.[0] ??
    Object.entries(doc.jugadores).find(
      ([, J]) => J.nombre === j.jugador,
    )?.[0] ??
    null;
  const paso = (t: number) =>
    Math.max(0, Math.min(P.pasos - 1, Math.round((t - P.ini) * doc.hz)));
  const serie = (k: string) => prep.pos[k]?.[String(j.parte)] ?? [];
  const en = (t: number) => {
    const n = paso(t);
    const out: { k: string; p: Punto; dorsal: string; suyo: boolean }[] = [];
    for (const k of Object.keys(prep.pos)) {
      const p = serie(k)[n];
      if (p)
        out.push({
          k,
          p,
          dorsal: String(doc.jugadores[k]?.dorsal ?? ""),
          suyo: k === clave,
        });
    }
    return out;
  };
  const rastro = (a: number, b: number) => {
    if (!clave) return [];
    const ps: Punto[] = [];
    for (let n = paso(a); n <= paso(b); n++) {
      const p = serie(clave)[n];
      if (p) ps.push(p);
    }
    return ps;
  };
  let punta: number | null = null;
  let recorre: number | null = null;
  if (clave) {
    const sr = serie(clave);
    const a = paso(j.t0);
    const b = paso(j.tSuyo);
    const h = Math.max(1, Math.round(doc.hz));
    for (let n = a; n <= b; n++) {
      const p0 = sr[n - h];
      const p1 = sr[n + h];
      if (!p0 || !p1) continue;
      const v = (metrosEntre(p0, p1) / 2) * 3.6;
      if (v <= 36 && (punta == null || v > punta)) punta = v;
    }
    let d = 0;
    let previo: Punto | null = null;
    for (let n = a; n <= b; n++) {
      const p = sr[n];
      if (p && previo) d += metrosEntre(previo, p);
      if (p) previo = p;
    }
    recorre = previo ? d : null;
  }
  const bal = balonEn(j.trayecto, j.tSuyo);
  const porDelante = bal
    ? en(j.tSuyo).filter((x) => !x.suyo && x.p[0] > bal.x).length
    : null;
  const lectura = clave ? lecturaRuptura(doc, prep.pos, clave, j) : null;
  const velEn = (t: number) => lectura?.vel[paso(t)] ?? null;
  /* Con los mismos huecos que el rastro, para que el color caiga en su tramo. */
  const rastroVel = (a: number, b: number) => {
    if (!clave) return [];
    const vs: (number | null)[] = [];
    for (let n = paso(a); n <= paso(b); n++) if (serie(clave)[n]) vs.push(lectura?.vel[n] ?? null);
    return vs;
  };
  return { en, rastro, rastroVel, punta, recorre, porDelante, hz: doc.hz, lectura, velEn };
}

/** El 2D con el GPS bajo el vídeo: los nuestros, el protagonista en amarillo con su carrera y el balón. */
function SalaGps({
  jugada,
  gps,
  t,
  salta,
}: {
  jugada: Jugada;
  gps: GpsJugada;
  t: number;
  salta: (s: number) => void;
}) {
  const once = gps.en(t);
  const rastro = gps.rastro(jugada.t0, Math.min(t, jugada.tSuyo));
  const b = balonEn(jugada.trayecto, t);
  /* La estela del que rompe, del color de su velocidad (estimada por la posición). */
  const vRastro = gps.rastroVel(jugada.t0, Math.min(t, jugada.tSuyo));
  const acompanan = new Set(gps.lectura?.acompanan ?? []);
  const tele = useComoTele(jugada.partido, jugada.parte);
  return (
    <div
      className="siempre-oscuro overflow-hidden rounded-2xl"
      style={{
        background: "#0B0F14",
        border: "1px solid rgba(255,255,255,.1)",
        color: "#FFFFFF",
      }}
    >
      <div className="grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div
          className="cursor-pointer"
          onClick={() => salta(jugada.t0 - 1)}
          title="Volver al inicio de la jugada"
        >
          <Cesped
            comoTele={tele}
            etiqueta={`Los nuestros por GPS en la jugada de ${jugada.jugador}`}
            compacto
          >
            {rastro.length > 1 && (
              <EstelaVel
                pts={rastro.map(([x, y]) => [sx(x), sy(y)] as [number, number])}
                vs={vRastro}
                ancho={7}
              />
            )}
            {once.map((x) => (
              <g key={x.k}>
                <circle
                  cx={sx(x.p[0])}
                  cy={sy(x.p[1])}
                  r={x.suyo ? 19 : 15}
                  fill={x.suyo ? AMARILLO : "#F4F1EA"}
                  stroke={acompanan.has(x.k) ? "#2FBF71" : "#0B0F14"}
                  strokeWidth={acompanan.has(x.k) ? 4 : 2.5}
                />
                <text
                  x={sx(x.p[0])}
                  y={sy(x.p[1]) + 5.5}
                  textAnchor="middle"
                  fontSize={14}
                  fontWeight={800}
                  fill="#0B0F14"
                >
                  {x.dorsal}
                </text>
              </g>
            ))}
            {b && (
              <circle
                cx={sx(b.x)}
                cy={sy(b.y)}
                r={9}
                fill="#FFFFFF"
                stroke="#0B0F14"
                strokeWidth={2.5}
              />
            )}
          </Cesped>
        </div>
        <div className="space-y-2 p-4">
          <p
            className="text-[10px] font-bold uppercase tracking-[0.22em]"
            style={{ color: AMARILLO }}
          >
            Con el GPS de los nuestros
          </p>
          {gps.lectura ? (
            <FranjaCifras cifras={gps.lectura.cifras} />
          ) : (
            <p className="text-sm" style={{ color: "rgba(255,255,255,.6)" }}>
              No se encuentra a {jugada.jugador} en el GPS de este partido.
            </p>
          )}
          <LeyendaVel estimada />
          <p
            className="text-[11px] leading-snug"
            style={{ color: "rgba(255,255,255,.5)" }}
          >
            Aro verde: le acompañan (pasan la línea del balón por encima de
            21 km/h en los 5 s siguientes). GPS a 2 por segundo (±4 m): la
            velocidad sale de la posición a 2 s y es aproximada.
          </p>
        </div>
      </div>
    </div>
  );
}

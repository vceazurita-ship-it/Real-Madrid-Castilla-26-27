"use client";

/*
|--------------------------------------------------------------------------
| EL ONCE, CON SU ESTADO EMOCIONAL, EN EL CAMPO (29/10/2026)
|--------------------------------------------------------------------------
|
| Lo pidió el analista: el once de la pizarra táctica, «visualmente muchísimo
| más top». Cada titular va con su foto donde juega; el aro dice la media de
| las cuatro dimensiones (se llena de 0 a 10 y toma el color de la escala), la
| flecha cómo ha cambiado y el punto rojo late si ha bajado. Al pulsar a uno,
| el panel de al lado enseña su perfil y su evolución; debajo, el banquillo.
|
| La hoja emocional no guarda historia (una fila por jugador, sobrescrita).
| Para poder dar tendencia, cada vez que la hoja cambia se guarda una foto en
| este aparato (localStorage): la flecha compara con la anterior. Sin foto
| anterior, no hay flecha y no se dice nada.
|
| Quien no tiene registro sale en gris, sin cifra y sin texto de hueco.
*/

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, ArrowUpRight, Pencil, X } from "lucide-react";

import { usePlayers } from "@/hooks/usePlayers";
import { coma } from "@/lib/formatoNumero";
import { getPlayerPhotoSrc } from "@/lib/playerImages";
import { nombrePuesto, posicionDe } from "@/lib/posiciones";
import { chipInk } from "@/lib/theme";
import { nombreVisible } from "@/lib/nombreJugador";
import { EnlacesJugador, NombreJugador } from "@/components/individual/EnlacesJugador";
import estilos from "./campo.module.css";
import type { Player as Ficha } from "@/types/player";

import { AXES, SCALE, SERIES_COLORS, TAREA_POR_EJE, average, bandFor, nombreLargo, type GroupKey, type MetricKey, type Player } from "./modelo";
import { mejorCasado, onceDeLaProximaJornada, type OnceDeLaJornada } from "@/lib/tactics/onceDeLaPizarra";
import { jugadorPedido } from "@/lib/jugador-url";

import { Entrenar } from "@/components/ui/textos-analisis";
import { ESTADO, Heroe, InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
/* ------------------------------------------------------------------ */
/*  HISTORIA EN EL APARATO                                             */
/* ------------------------------------------------------------------ */

type Foto = { dia: string; v: Record<string, number[]> };

const CLAVE_HISTORIA = "emotion:historial:v1";
const MAX_FOTOS = 16;

const notas = (p: Player) => AXES.map((a) => p[a.key]);

function actualizaHistoria(rows: Player[]): Foto[] {
  let historia: Foto[] = [];

  try {
    const crudo = JSON.parse(window.localStorage.getItem(CLAVE_HISTORIA) ?? "[]");

    if (Array.isArray(crudo)) historia = crudo.filter((f) => f && typeof f.dia === "string" && f.v && typeof f.v === "object");
  } catch {
    historia = [];
  }

  if (rows.length === 0) return historia;

  const v = Object.fromEntries(rows.map((r) => [r.jugador, notas(r)]));
  const ultima = historia[historia.length - 1];

  if (ultima && JSON.stringify(ultima.v) === JSON.stringify(v)) return historia;

  const hoy = new Date();
  const dia = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;

  /* Dos cambios el mismo día cuentan como uno: la flecha compara con el día anterior. */
  historia = ultima?.dia === dia ? [...historia.slice(0, -1), { dia, v }] : [...historia, { dia, v }];
  historia = historia.slice(-MAX_FOTOS);

  try {
    window.localStorage.setItem(CLAVE_HISTORIA, JSON.stringify(historia));
  } catch {
    /* Sin almacenamiento no hay tendencia; la pantalla sigue igual. */
  }

  return historia;
}

const media4 = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

const diaCorto = (dia: string) => {
  const [, m, d] = dia.split("-");

  return `${Number(d)}/${Number(m)}`;
};

/* ------------------------------------------------------------------ */
/*  EL ONCE COLOCADO                                                   */
/* ------------------------------------------------------------------ */

/* 05/12/2026: de portería a punta, para ordenar el banquillo por línea. */
function ordenDeLinea(puesto: string): number {
  const p = String(puesto ?? "").trim().toUpperCase();

  if (p === "1" || p === "13" || p.startsWith("PORTER")) return 0;
  if (p.startsWith("CENTRAL") || p === "4" || p === "5") return 1;
  if (p.startsWith("LATERAL") || p.startsWith("CARRILERO") || p === "2" || p === "3") return 2;
  if (p === "6" || p === "8" || p.startsWith("PIVOTE") || p.startsWith("INTERIOR") || p.startsWith("MEDIO")) return 3;
  if (p === "10" || p.startsWith("MEDIAPUNTA")) return 4;
  if (p === "7" || p === "11" || p.startsWith("EXTREMO")) return 5;
  if (p === "9" || p.startsWith("DELANTERO")) return 6;

  return 7;
}

type Colocado = {
  clave: string;
  nombre: string;
  /** Sólo en el banquillo: el puesto dicho con palabras. */
  puesto?: string;
  dorsal: string;
  foto: string;
  largo: number;
  ancho: number;
  dato?: Player;
  /** Media de la foto anterior en la que estaba, para la flecha. */
  previo?: number[];
  serie: { dia: string; media: number }[];
};

/* Por si no hay tablero de onces: el 4-2-3-1 de la pizarra, por puesto de la hoja. */
const HUECOS_POR_PUESTO: { puestos: string[]; largo: number; ancho: number; dorsal: string }[] = [
  { puestos: ["LATERAL I."], largo: 26, ancho: 12, dorsal: "3" },
  { puestos: ["CENTRAL"], largo: 20, ancho: 36, dorsal: "5" },
  { puestos: ["CENTRAL"], largo: 20, ancho: 64, dorsal: "4" },
  { puestos: ["LATERAL D."], largo: 26, ancho: 88, dorsal: "2" },
  { puestos: ["6", "8"], largo: 44, ancho: 38, dorsal: "8" },
  { puestos: ["6", "8"], largo: 44, ancho: 62, dorsal: "6" },
  { puestos: ["11"], largo: 68, ancho: 14, dorsal: "11" },
  { puestos: ["10", "8"], largo: 66, ancho: 50, dorsal: "10" },
  { puestos: ["7"], largo: 68, ancho: 86, dorsal: "7" },
  { puestos: ["9"], largo: 89, ancho: 50, dorsal: "9" },
];

const UMBRAL_FLECHA = 0.25;
const UMBRAL_ALERTA = 0.5;

/*
| Las seis líneas de los radares (30/10/2026), tal y como las pidió el
| analista: portero y defensa (los 5), defensa (los 4), perfil izquierdo
| (lateral y extremo), perfil derecho, medios (6, 8 y 10) y puntas (9, 10 y
| extremos). Un jugador puede estar en varias. El puesto sale de dónde está en
| la pizarra, no de su demarcación en la hoja: si el analista pone a un
| lateral de extremo, su radar es el del extremo.
*/
type LineaCampo = GroupKey;

function lineasDelOnce(titulares: Colocado[]): Record<LineaCampo, Colocado[]> {
  const orden = [...titulares].sort((a, b) => a.largo - b.largo);
  const portero = orden[0] && orden[0].largo < 15 ? orden[0] : null;
  const resto = portero ? orden.slice(1) : orden;
  const atras = resto.slice(0, 4).sort((a, b) => a.ancho - b.ancho);
  const otros = resto.slice(4);

  const puntas = otros.filter((c) => c.largo >= 80);
  const extIzq = otros.filter((c) => !puntas.includes(c) && c.ancho <= 30);
  const extDer = otros.filter((c) => !puntas.includes(c) && c.ancho >= 70);
  const medios = otros.filter((c) => !puntas.includes(c) && !extIzq.includes(c) && !extDer.includes(c));
  const diez = [...medios].sort((a, b) => b.largo - a.largo).find((c) => c.largo >= 55);

  return {
    keeper: portero ? [portero, ...atras] : atras,
    defense: atras,
    leftSide: [...atras.slice(0, 1), ...extIzq],
    rightSide: [...(atras.length === 4 ? atras.slice(3) : []), ...extDer],
    midfield: medios,
    strikers: [...puntas, ...(diez ? [diez] : []), ...extIzq, ...extDer],
  };
}

function cambioDe(c: { dato?: Player; previo?: number[] }) {
  if (!c.dato || !c.previo) return null;

  const ahora = notas(c.dato);
  const delta = media4(ahora) - media4(c.previo);
  const ejeQueCae = AXES.find((_, i) => ahora[i] - (c.previo?.[i] ?? ahora[i]) <= -1);

  return { delta, baja: delta <= -UMBRAL_ALERTA || Boolean(ejeQueCae), ejeQueCae };
}

/* ------------------------------------------------------------------ */
/*  COMPONENTE                                                         */
/* ------------------------------------------------------------------ */

export function CampoEmocional({
  rows,
  loading,
  teamAverage,
  grupos,
  onGruposDelOnce,
  fechaValoracion = null,
  diasValoracion = null,
  onValorar,
}: {
  /** 20/11/2026 (ronda 5): días desde esa valoración (la página lee «hoy» fuera del render). */
  diasValoracion?: number | null;
  /** 17/11/2026 (ronda 20): abre el editor con ese jugador (nombre de la hoja) ya elegido. */
  onValorar?: (nombreHoja: string) => void;
  /** 10/11/2026: la fecha de la última valoración editada (ISO), si la hay. */
  fechaValoracion?: string | null;
  rows: Player[];
  loading: boolean;
  teamAverage: Record<MetricKey, number> | null;
  /** Lo que hay elegido en cada radar de línea (la página lo deja cambiar). */
  grupos: Record<GroupKey, string[]>;
  /** Avisa de las líneas del once de la pizarra para que los radares salgan con ellos elegidos. */
  onGruposDelOnce: (grupos: Record<GroupKey, string[]>, estimados: Player[]) => void;
}) {
  const { players: plantilla } = usePlayers();

  const [once, setOnce] = useState<OnceDeLaJornada | null | undefined>(undefined);
  const [historia, setHistoria] = useState<Foto[]>([]);
  /* 27/11/2026 (análisis, ronda 10): /emotion?jugador=NOMBRE (desde su ficha de
     /individual) abre con él elegido. `undefined` = aún no se ha tocado nada. */
  const [elegidoMano, setElegido] = useState<string | null | undefined>(undefined);
  const [pedido, setPedido] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;

    void Promise.resolve().then(() => {
      if (cancelado) return;
      /* 01/12/2026: también ?nombre= (lib/jugador-url.ts). */
      const q = jugadorPedido(window.location.search).nombre;
      if (q) setPedido(q);
    });

    return () => {
      cancelado = true;
    };
  }, []);
  /* 14/12/2026 (2.ª vuelta, marketing: a 390 px los radares del campo eran
     ilegibles): en el teléfono se abre en «Fichas del once»; los seis radares
     siguen a un toque y en «Perfiles por línea en grande». */
  const [vistaElegida, setVista] = useState<"radares" | "fichas" | null>(null);
  const telefono = useSyncExternalStore(
    (aviso) => {
      const mq = window.matchMedia("(max-width: 639px)");
      mq.addEventListener("change", aviso);
      return () => mq.removeEventListener("change", aviso);
    },
    () => window.matchMedia("(max-width: 639px)").matches,
    () => false,
  );
  const vista = vistaElegida ?? (telefono ? "fichas" : "radares");

  /* El once se lee cada vez que se abre la pantalla: lo cambiado en la pizarra sale al recargar.
     27/11/2026 (ronda 9): el de la PRÓXIMA jornada; si la pizarra sigue con
     el del partido ya jugado, el que propone su mismo motor para el próximo
     (sólo se lee). Espera a la plantilla, que es con la que se coloca. */
  const hayPlantilla = plantilla.length > 0;

  useEffect(() => {
    if (!hayPlantilla) return;

    let cancelado = false;

    onceDeLaProximaJornada(plantilla)
      .then((o) => {
        if (!cancelado) setOnce(o);
      })
      .catch(() => {
        if (!cancelado) setOnce(null);
      });

    return () => {
      cancelado = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se lee una vez, al llegar la plantilla
  }, [hayPlantilla]);

  useEffect(() => {
    if (loading) return;

    let cancelado = false;

    void Promise.resolve().then(() => {
      if (!cancelado) setHistoria(actualizaHistoria(rows));
    });

    return () => {
      cancelado = true;
    };
  }, [rows, loading]);

  const deLaPlantilla = useMemo(
    () => (nombre: string) => mejorCasado<Ficha>([nombre], plantilla, (p) => [p.nombre, p.apodo]),
    [plantilla],
  );

  const conHistoria = useMemo(
    () => (nombre: string) => {
      const fotos = historia.filter((f) => Array.isArray(f.v[nombre]));
      const serie = fotos.map((f) => ({ dia: f.dia, media: media4(f.v[nombre]) }));

      return { serie, previo: fotos.length >= 2 ? fotos[fotos.length - 2].v[nombre] : undefined };
    },
    [historia],
  );

  const { titulares, banquillo } = useMemo(() => {
    const usados = new Set<Player>();
    let colocados: Colocado[] = [];

    if (once) {
      colocados = once.fichas.map((f) => {
        const p = f.nombre ? deLaPlantilla(f.nombre) : undefined;
        const evaluado = f.nombre ? mejorCasado<Player>([f.nombre, p?.nombre ?? "", p?.apodo ?? ""].filter(Boolean), rows, (r) => [r.jugador], usados) : undefined;

        if (evaluado) usados.add(evaluado);

        /* Sin valoración en la hoja: la media de la plantilla, hasta que se evalúe. */
        const dato: Player | undefined =
          evaluado ?? (f.nombre && teamAverage ? { posicion: "", jugador: f.nombre, ...teamAverage, estimado: true } : undefined);

        const h = evaluado ? conHistoria(evaluado.jugador) : { serie: [], previo: undefined };

        return {
          clave: f.id,
          /* El nombre de la plantilla, como en /individual (30/10/2026). */
          nombre: nombreVisible(p?.nombre || f.nombre || (dato?.jugador ?? "")),
          dorsal: f.dorsal,
          foto: getPlayerPhotoSrc(p?.nombre ?? f.nombre, { id: p?.id, fallbackUrl: f.foto || p?.foto }),
          largo: f.largo,
          ancho: f.ancho,
          dato,
          ...h,
        };
      });
    } else if (once === null) {
      /* Sin tablero de onces: los mejor evaluados de cada puesto, en el mismo dibujo. */
      const ordenados = [...rows].sort((a, b) => average(b) - average(a));

      colocados = HUECOS_POR_PUESTO.flatMap((hueco, i) => {
        const dato = ordenados.find((r) => !usados.has(r) && hueco.puestos.includes(posicionDe(r.jugador, r.posicion).trim().toUpperCase()));

        if (!dato) return [];

        usados.add(dato);

        const p = deLaPlantilla(dato.jugador);

        return [
          {
            clave: `puesto-${i}`,
            nombre: nombreVisible(p?.nombre || dato.jugador),
            dorsal: p?.dorsal ? String(p.dorsal) : hueco.dorsal,
            foto: getPlayerPhotoSrc(p?.nombre ?? dato.jugador, { id: p?.id, fallbackUrl: p?.foto }),
            largo: hueco.largo,
            ancho: hueco.ancho,
            dato,
            ...conHistoria(dato.jugador),
          },
        ];
      });
    }

    /* 05/12/2026 (marketing): el banquillo, ordenado por línea (de portería a
       punta) y, dentro de cada una, por media; con el puesto bajo el nombre. */
    const puestoDe = (r: Player) => posicionDe(r.jugador, r.posicion);
    const suplentes: Colocado[] = rows
      .filter((r) => !usados.has(r))
      .sort((a, b) => ordenDeLinea(puestoDe(a)) - ordenDeLinea(puestoDe(b)) || average(b) - average(a))
      .map((r) => {
        const p = deLaPlantilla(r.jugador);

        return {
          clave: `banco-${r.jugador}`,
          nombre: nombreVisible(p?.nombre || r.jugador),
          puesto: nombrePuesto(puestoDe(r)),
          dorsal: p?.dorsal ? String(p.dorsal) : "",
          foto: getPlayerPhotoSrc(p?.nombre ?? r.jugador, { id: p?.id, fallbackUrl: p?.foto }),
          largo: 0,
          ancho: 0,
          dato: r,
          ...conHistoria(r.jugador),
        };
      });

    return { titulares: colocados, banquillo: suplentes };
  }, [once, rows, deLaPlantilla, conHistoria, teamAverage]);

  const todos = useMemo(() => [...titulares, ...banquillo], [titulares, banquillo]);
  const pedidoClave = useMemo(() => {
    if (!pedido) return null;
    const conDato = todos.filter((c) => c.dato && !c.dato.estimado);
    return mejorCasado([pedido], conDato, (c) => [c.nombre, c.dato?.jugador])?.clave ?? null;
  }, [pedido, todos]);
  const elegido = elegidoMano !== undefined ? elegidoMano : pedidoClave;
  const seleccionado = todos.find((c) => c.clave === elegido && c.dato) ?? null;

  /* Las líneas del once de la pizarra, con el nombre de la hoja emocional. */
  const lineas = useMemo(() => lineasDelOnce(titulares), [titulares]);

  const gruposDelOnce = useMemo(() => {
    if (!once) return null;

    const nombres = (cs: Colocado[]) => cs.flatMap((c) => (c.dato ? [c.dato.jugador] : []));
    const g: Record<GroupKey, string[]> = {
      keeper: nombres(lineas.keeper),
      leftSide: nombres(lineas.leftSide),
      defense: nombres(lineas.defense),
      rightSide: nombres(lineas.rightSide),
      midfield: nombres(lineas.midfield),
      strikers: nombres(lineas.strikers),
    };

    if (!Object.values(g).some((v) => v.length > 0)) return null;

    const estimados = titulares.flatMap((c) => (c.dato?.estimado ? [c.dato] : []));

    return { g, estimados };
  }, [once, lineas, titulares]);

  /* Se avisa sólo cuando cambia de verdad: así no pisa lo que se elija a mano. */
  const firmaOnce = gruposDelOnce ? JSON.stringify(gruposDelOnce) : "";

  useEffect(() => {
    if (!firmaOnce) return;
    const { g, estimados } = JSON.parse(firmaOnce) as { g: Record<GroupKey, string[]>; estimados: Player[] };
    onGruposDelOnce(g, estimados);
  }, [firmaOnce, onGruposDelOnce]);

  const porNombre = useMemo(() => new Map(todos.flatMap((c) => (c.dato ? [[c.dato.jugador, c] as const] : []))), [todos]);

  const cargando = loading || once === undefined;

  /* En el teléfono el perfil cae debajo del banquillo: al pulsar a un jugador se baja hasta él. */
  const panel = useRef<HTMLDivElement | null>(null);

  const elige = (clave: string | null) => {
    setElegido(clave);

    if (clave && window.matchMedia("(max-width: 1023px)").matches) {
      window.setTimeout(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    }
  };

  return (
    <section className="mb-8" aria-label="El once con su estado emocional">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[.25em] text-white/40">
            {once ? (once.delTablero ? "Once de la pizarra táctica" : "Once propuesto para el próximo partido") : "Once por puesto"}
          </p>

          <p className="mt-1 text-sm text-white/60">
            {once
              ? once.partido
                ? `${once.delTablero ? "Pizarra" : "Mismo motor que la pizarra"} · ${once.partido.rival} · ${diaCorto(once.partido.fecha)}`
                : once.escena || "Tablero «Once 4-2-3-1»"
              : once === null
                ? "Los mejor evaluados de cada puesto, en 4-2-3-1"
                : "Leyendo la pizarra"}
            {/* 10/12/2026 (marketing): del once al análisis de su rival, ya elegido. */}
            {once?.partido?.rival && (
              <Link
                href={`/rivals?equipo=${encodeURIComponent(once.partido.rival)}`}
                className="ml-2 inline-flex items-center gap-0.5 text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline"
                data-export-hide
              >
                Análisis de {once.partido.rival} <ArrowUpRight size={12} aria-hidden />
              </Link>
            )}
          </p>
          {once && !once.delTablero && (
            <p className="mt-0.5 text-[12px] text-white/55">
              {`La pizarra aún tiene el once${once.rivalDelTablero ? ` ante ${once.rivalDelTablero}` : " del partido anterior"}; se pone al día al abrirla.`}
            </p>
          )}
          {/* 20/11/2026 (ronda 5, juez de análisis): las notas del campo son
              de una fecha, no de hoy; se dice encima del campo y, pasados 14
              días, en ámbar. */}
          {/* 27/11/2026 (los dos jueces, ronda 11): caducada, la fecha ya va en
              el aviso de arriba; aquí no se repite. */}
          {fechaValoracion && !(diasValoracion !== null && diasValoracion >= 14) && (
            <p
              className={`mt-1 inline-flex flex-wrap items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                diasValoracion !== null && diasValoracion >= 14
                  ? "border-amber-500/50 bg-amber-500/10 text-amber-300"
                  : "border-white/10 text-white/60"
              }`}
            >
              Notas de la valoración del {diaCorto(fechaValoracion.slice(0, 10))}
              {diasValoracion !== null && diasValoracion > 0 && ` · hace ${diasValoracion} ${diasValoracion === 1 ? "día" : "días"}`}
              {diasValoracion !== null && diasValoracion >= 14 && " · puede haber cambiado"}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
        {/* 17/12/2026 (estilo visual común): la vista del campo con Segmentos del kit. */}
        <Segmentos
          etiqueta="Qué se ve en el campo"
          valor={vista}
          onCambia={(v) => setVista(v)}
          opciones={[
            { k: "radares", t: "Radares por línea" },
            { k: "fichas", t: "Fichas del once" },
          ]}
        />

        {/* 17/11/2026 (ronda 20): un solo botón para cambiar el once (antes
            «Cambiar jugadores» y «Cambiar el once en la pizarra» a la vez);
            quién entra en cada radar se elige en «Perfiles por línea». */}
        <Link
          href="/pizarra-tactica"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-1.5 text-xs font-medium text-white/65 transition hover:border-white/25 hover:text-white"
        >
          {once ? (once.delTablero ? "Cambiar el once en la pizarra" : "Fijar este once en la pizarra") : "Poner el once en la pizarra"}
          <ArrowUpRight size={13} />
        </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_360px]">
        {/* 27/11/2026 (análisis, ronda 11): con la valoración caducada, los
            gráficos en gris hasta renovarla.
            05/12/2026 (análisis): el once es la primera lectura y va en color;
            el aviso de la cabecera ya dice la fecha y lo atenuado es el resto. */}
        <div className="min-w-0">
          {vista === "radares" ? (
            <RadaresEnCampo
              grupos={grupos}
              lineas={lineas}
              porNombre={porNombre}
              teamAverage={teamAverage}
              cargando={cargando}
              elegido={elegido}
              onElegir={elige}
            />
          ) : (
            <Campo titulares={titulares} cargando={cargando} elegido={elegido} onElegir={elige} />
          )}

          <Leyenda radares={vista === "radares"} plantilla={rows.length} anterior={historia.length > 1 ? historia[historia.length - 2].dia : null} />

          {banquillo.length > 0 && (
            <Banquillo suplentes={banquillo} elegido={elegido} onElegir={elige} />
          )}
        </div>

        <div ref={panel} className="min-w-0 scroll-mt-32">
          <PanelLateral
            seleccionado={seleccionado}
            titulares={titulares}
            teamAverage={teamAverage}
            fecha={fechaValoracion}
            caducada={diasValoracion !== null && diasValoracion >= 14}
            vieja={diasValoracion !== null && diasValoracion > 30}
            onCerrar={() => setElegido(null)}
            onElegir={elige}
            onValorar={onValorar}
          />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  EL CAMPO                                                           */
/* ------------------------------------------------------------------ */

/*
| Campo de aire tecnológico (30/10/2026): noche azul con rejilla, líneas de
| neón, barrido de escáner y esquinas de visor. Es el mismo de día y de noche
| (`siempre-oscuro`): es un lienzo, no un fondo de la app.
*/
/* 17/11/2026 (ronda 20): de día, campo claro (variables de campo.module.css; de noche, el respaldo de siempre). */
const LINEA = { stroke: "var(--ce-linea, rgba(98,232,255,.62))", fill: "none", strokeWidth: 0.3 } as const;
const BRILLO = { filter: "var(--ce-brillo, drop-shadow(0 0 2px rgba(54,218,255,.85)) drop-shadow(0 0 6px rgba(54,218,255,.35)))" };

/** Las líneas de un campo de 105 × 68, tumbado (atacando a la derecha). */
function LineasTumbado({ desde = "sm:block" }: { desde?: string }) {
  return (
    <svg viewBox="0 0 105 68" preserveAspectRatio="none" className={`absolute inset-0 hidden h-full w-full ${desde}`} style={BRILLO} aria-hidden>
      <rect x="1.5" y="1.5" width="102" height="65" style={LINEA} />
      <line x1="52.5" y1="1.5" x2="52.5" y2="66.5" style={LINEA} />
      <circle cx="52.5" cy="34" r="9.15" style={LINEA} />
      <circle cx="52.5" cy="34" r="0.6" style={{ ...LINEA, fill: "var(--ce-linea, rgba(98,232,255,.9))" }} />
      <rect x="1.5" y="13.85" width="16.5" height="40.3" style={LINEA} />
      <rect x="1.5" y="24.85" width="5.5" height="18.3" style={LINEA} />
      <rect x="87" y="13.85" width="16.5" height="40.3" style={LINEA} />
      <rect x="98" y="24.85" width="5.5" height="18.3" style={LINEA} />
      <path d="M18 26.7 A9.15 9.15 0 0 1 18 41.3" style={LINEA} />
      <path d="M87 26.7 A9.15 9.15 0 0 0 87 41.3" style={LINEA} />
    </svg>
  );
}

/** El mismo campo de pie (atacando hacia arriba), para el móvil. */
function LineasDePie({ hasta = "sm:hidden" }: { hasta?: string }) {
  return (
    <svg viewBox="0 0 68 105" preserveAspectRatio="none" className={`absolute inset-0 h-full w-full ${hasta}`} style={BRILLO} aria-hidden>
      <rect x="1.5" y="1.5" width="65" height="102" style={LINEA} />
      <line x1="1.5" y1="52.5" x2="66.5" y2="52.5" style={LINEA} />
      <circle cx="34" cy="52.5" r="9.15" style={LINEA} />
      <rect x="13.85" y="1.5" width="40.3" height="16.5" style={LINEA} />
      <rect x="24.85" y="1.5" width="18.3" height="5.5" style={LINEA} />
      <rect x="13.85" y="87" width="40.3" height="16.5" style={LINEA} />
      <rect x="24.85" y="98" width="18.3" height="5.5" style={LINEA} />
      <path d="M26.7 18 A9.15 9.15 0 0 0 41.3 18" style={LINEA} />
      <path d="M26.7 87 A9.15 9.15 0 0 1 41.3 87" style={LINEA} />
    </svg>
  );
}

const ESQUINA = `pointer-events-none absolute h-5 w-5 border-[#E4C977]/80 ${estilos.esquina}`;

/** El lienzo: con `libre` el alto lo da el contenido (los radares), sin proporción fija. */
function CampoTecnologico({ children, libre = false }: { children: React.ReactNode; libre?: boolean }) {
  return (
    <div
      className={`${estilos.campo} relative w-full overflow-hidden rounded-[28px] ${libre ? "" : "aspect-[68/108] sm:aspect-[105/66]"}`}
      style={{
        background: `var(--ce-fondo, ${[
          "radial-gradient(70% 55% at 50% 50%, rgba(54,218,255,.13), transparent 70%)",
          "radial-gradient(40% 40% at 100% 0%, rgba(182,107,255,.14), transparent 70%)",
          "linear-gradient(rgba(98,232,255,.055) 1px, transparent 1px) 0 0 / 100% 22px",
          "linear-gradient(90deg, rgba(98,232,255,.055) 1px, transparent 1px) 0 0 / 22px 100%",
          "linear-gradient(160deg, #020B15 0%, #05182A 50%, #030E1A 100%)",
        ].join(", ")})`,
        boxShadow: "var(--ce-sombra, inset 0 0 0 1px rgba(98,232,255,.18), inset 0 0 90px rgba(0,0,0,.6), 0 24px 60px rgba(0,0,0,.35))",
      }}
    >
      <LineasTumbado desde={libre ? "xl:block" : "sm:block"} />
      <LineasDePie hasta={libre ? "xl:hidden" : "sm:hidden"} />

      {/* Barrido de escáner */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 h-28 motion-reduce:hidden"
        style={{ background: "linear-gradient(180deg, transparent, rgba(54,218,255,.08) 70%, rgba(98,232,255,.2) 98%, transparent)", animation: "scan 7s linear infinite", opacity: "var(--ce-barrido-opacidad, 1)" }}
      />

      <span aria-hidden className={`${ESQUINA} left-3 top-3 border-l-2 border-t-2`} />
      <span aria-hidden className={`${ESQUINA} right-3 top-3 border-r-2 border-t-2`} />
      <span aria-hidden className={`${ESQUINA} bottom-3 left-3 border-b-2 border-l-2`} />
      <span aria-hidden className={`${ESQUINA} bottom-3 right-3 border-b-2 border-r-2`} />

      {children}
    </div>
  );
}

function Girando() {
  return (
    <div className="absolute inset-0 grid place-items-center">
      <span className="h-10 w-10 animate-spin rounded-full border-2 border-transparent" style={{ borderTopColor: "var(--ce-linea, rgba(98,232,255,.9))" }} />
    </div>
  );
}

/** Dónde va cada ficha: tumbado en el portátil, de pie en el móvil. */
const sitioDe = (c: Colocado) =>
  ({
    "--hx": `${c.largo}%`,
    "--hy": `${c.ancho}%`,
    "--vx": `${c.ancho}%`,
    /* 27/12/2026 (fútbol y marketing: en el móvil el portero quedaba tapado por los centrales y cortado
       por el borde): de pie, el largo se comprime al 6-91 % (más aire entre portero y defensa y margen
       abajo) y el campo es algo más alto. */
    "--vy": `${Math.min(91, Math.max(8, 6 + (100 - c.largo) * 0.85))}%`,
  }) as React.CSSProperties;

const COLOCA = "absolute left-[var(--vx)] top-[var(--vy)] -translate-x-1/2 -translate-y-1/2 sm:left-[var(--hx)] sm:top-[var(--hy)]";

function Campo({
  titulares,
  cargando,
  elegido,
  onElegir,
}: {
  titulares: Colocado[];
  cargando: boolean;
  elegido: string | null;
  onElegir: (clave: string | null) => void;
}) {
  /* 27/12/2026 (los tres jueces: en el móvil los nombres se pisaban): en el teléfono, el apellido en una
     línea; si dos titulares lo comparten, con la inicial del nombre («S. Martínez»). */
  const ultimo = (n: string) => n.trim().split(/\s+/).at(-1) ?? n;
  const cortos = new Map(
    titulares.map((c) => {
      const partes = c.nombre.trim().split(/\s+/);
      const repetido = titulares.filter((o) => ultimo(o.nombre) === ultimo(c.nombre)).length > 1;
      return [c.clave, partes.length < 2 ? c.nombre : repetido ? `${partes[0][0]}. ${partes.at(-1)}` : partes.at(-1)!] as const;
    }),
  );
  return (
    <CampoTecnologico>
      {cargando && titulares.length === 0 && <Girando />}

      {titulares.map((c) => (
        <div key={c.clave} className={`${COLOCA} transition-all duration-500`} style={sitioDe(c)}>
          <FichaJugador c={c} corto={cortos.get(c.clave)} elegido={elegido === c.clave} onElegir={onElegir} />
        </div>
      ))}
    </CampoTecnologico>
  );
}

/* ------------------------------------------------------------------ */
/*  LOS RADARES, CADA UNO EN SU ZONA DEL CAMPO (30/10/2026)            */
/* ------------------------------------------------------------------ */

/*
| Cada línea en su sitio. En pantalla ancha, tumbado: portero y defensa,
| defensa, medios y puntas de atrás adelante, con el perfil izquierdo arriba y
| el derecho abajo. En pantallas estrechas, de pie (puntas arriba). Los
| jugadores son los del once de la pizarra; se cambian más abajo,
| en «Perfiles por línea». Quien aún no tiene valoración entra con la
| media de la plantilla, en trazo discontinuo, hasta que se valore.
*/
/*
| En el teléfono (01/11/2026) los seis van en un carrusel de tarjetas anchas,
| con su índice encima: en dos columnas de 170 px los radares se quedaban
| en un sello y las cifras de los ejes no se leían. Desde `sm`, el campo de
| siempre.
*/
const ZONAS: { clave: LineaCampo; titulo: string; sitio: string; tumbada?: boolean }[] = [
  { clave: "strikers", titulo: "Puntas", sitio: "sm:col-span-2 sm:row-start-1 xl:col-span-1 xl:col-start-4 xl:row-start-2" },
  { clave: "leftSide", titulo: "Perfil izquierdo", sitio: "sm:col-start-1 sm:row-start-2 xl:col-span-2 xl:col-start-2 xl:row-start-1", tumbada: true },
  { clave: "rightSide", titulo: "Perfil derecho", sitio: "sm:col-start-2 sm:row-start-2 xl:col-span-2 xl:col-start-2 xl:row-start-3", tumbada: true },
  { clave: "midfield", titulo: "Medios", sitio: "sm:col-span-2 sm:row-start-3 xl:col-span-1 xl:col-start-3 xl:row-start-2" },
  { clave: "defense", titulo: "Defensa", sitio: "sm:col-start-1 sm:row-start-4 xl:col-start-2 xl:row-start-2" },
  { clave: "keeper", titulo: "Portero y defensa", sitio: "sm:col-start-2 sm:row-start-4 xl:col-start-1 xl:row-start-2" },
];


type Evaluado = Colocado & { dato: Player };
const evaluado = (c: Colocado): c is Evaluado => Boolean(c.dato);

function RadaresEnCampo({
  grupos,
  lineas,
  porNombre,
  teamAverage,
  cargando,
  elegido,
  onElegir,
}: {
  grupos: Record<GroupKey, string[]>;
  lineas: Record<LineaCampo, Colocado[]>;
  porNombre: Map<string, Colocado>;
  teamAverage: Record<MetricKey, number> | null;
  cargando: boolean;
  elegido: string | null;
  onElegir: (clave: string | null) => void;
}) {
  const zonas = ZONAS.map((z) => {
    const elegidos = grupos[z.clave];
    const delOnce = lineas[z.clave].filter((c) => !c.dato || elegidos.includes(c.dato.jugador));
    const anadidos = elegidos.flatMap((n) => {
      const c = porNombre.get(n);
      return c && !delOnce.includes(c) ? [c] : [];
    });

    return { ...z, jugadores: [...delOnce, ...anadidos] };
  }).filter((z) => z.jugadores.length > 0);

  /* Carrusel del teléfono: qué tarjeta se ve, para el índice de arriba. */
  const pista = useRef<HTMLDivElement | null>(null);
  const fila = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(0);

  /* 01/12/2026 (S23): los seis botones van en una fila que se desplaza; el
     encendido se trae a la vista sin mover la página. */
  const centraBoton = (i: number) => {
    const caja = fila.current;
    const boton = caja?.children[i] as HTMLElement | undefined;
    if (!caja || !boton) return;
    caja.scrollTo({ left: boton.offsetLeft - (caja.clientWidth - boton.offsetWidth) / 2, behavior: "smooth" });
  };

  const alDeslizar = () => {
    const el = pista.current;
    if (!el || el.children.length === 0) return;

    const primera = el.children[0] as HTMLElement;
    const centro = el.scrollLeft + el.clientWidth / 2;
    const paso = primera.offsetWidth + 12;
    const i = Math.max(0, Math.min(zonas.length - 1, Math.round((centro - primera.offsetLeft - primera.offsetWidth / 2) / paso)));
    if (i !== visible) centraBoton(i);
    setVisible(i);
  };

  const irA = (i: number) => {
    const tarjeta = pista.current?.children[i] as HTMLElement | undefined;
    if (!tarjeta || !pista.current) return;

    pista.current.scrollTo({ left: tarjeta.offsetLeft - (pista.current.clientWidth - tarjeta.offsetWidth) / 2, behavior: "smooth" });
    centraBoton(i);
    setVisible(i);
  };

  return (
    <CampoTecnologico libre>
      {/* 06/12/2026 (análisis y marketing): fuera los puntos de luz de cada
          titular bajo los radares: sin leyenda, se leían como puntos sueltos. */}

      {cargando && zonas.length === 0 ? (
        <div className="relative h-[420px]">
          <Girando />
        </div>
      ) : (
        <>
          {/* Índice del carrusel: «1 de 6» arriba y las seis líneas en una sola fila
              que se desplaza (01/12/2026, S23: antes, dos renglones de chips). */}
          <p className="relative px-6 pt-4 text-[11px] tabular-nums sm:hidden" style={{ color: "var(--ce-tinta-apagada, rgba(226,246,255,.6))" }} aria-live="polite">
            <span className="font-semibold">{visible + 1} de {zonas.length}</span> · desliza para ver el resto
          </p>
          <div ref={fila} className="sin-barra relative flex gap-1.5 overflow-x-auto overscroll-x-contain px-3 pt-2 sm:hidden" role="tablist" aria-label="Radares por línea">
            {zonas.map((z, i) => (
              <button
                key={z.clave}
                type="button"
                role="tab"
                aria-selected={visible === i}
                onClick={() => irA(i)}
                className="shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-semibold transition"
                style={
                  visible === i
                    ? { background: "#C8A96B", color: "#0B0F14" }
                    : { border: "1px solid var(--ce-tab-borde, rgba(98,232,255,.3))", color: "var(--ce-tab-tinta, rgba(226,246,255,.75))" }
                }
              >
                {z.titulo}
              </button>
            ))}
          </div>

          <div
            ref={pista}
            onScroll={alDeslizar}
            className="relative flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain p-3 sin-barra sm:grid sm:snap-none sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:p-5 xl:grid-cols-4"
          >
            {zonas.map((z, i) => (
              <div key={z.clave} className={`w-full shrink-0 snap-center sm:w-auto ${z.sitio}`} aria-label={`${z.titulo}, ${i + 1} de ${zonas.length}`}>
                <RadarLinea titulo={z.titulo} jugadores={z.jugadores} teamAverage={teamAverage} tumbada={z.tumbada} elegido={elegido} onElegir={onElegir} />
              </div>
            ))}
          </div>

        </>
      )}
    </CampoTecnologico>
  );
}

/* Cuatro ejes en rombo: arriba, derecha, abajo, izquierda. */
/* 08/12/2026 (analista: «hay cosas que se ven mal»): los ejes de los lados van centrados encima de su vértice y un poco hacia fuera; escritos hacia dentro, «Ejecutar» y «Controlar» chocaban en el centro («Ejecutantrolar»). Así el lienzo sigue estrecho y el rombo es mayor. */
const R = 44;
const punto = (i: number, v: number) => {
  const ang = (-90 + i * 90) * (Math.PI / 180);
  const r = (Math.max(0, Math.min(10, v)) / 10) * R;
  return [Math.cos(ang) * r, Math.sin(ang) * r] as const;
};
const poligono = (valores: number[]) => valores.map((v, i) => punto(i, v).join(",")).join(" ");

const NEUTRO = "#62E8FF";
/* 28/11/2026 (análisis y marketing, estilo): con menos de 3 evaluados la línea
   no lleva el color de su nivel, va en gris (tendencia). */
const GRIS_TENDENCIA = "#8A97A6";

function RadarLinea({
  titulo,
  jugadores,
  teamAverage,
  tumbada = false,
  elegido,
  onElegir,
}: {
  titulo: string;
  jugadores: Colocado[];
  teamAverage: Record<MetricKey, number> | null;
  tumbada?: boolean;
  elegido: string | null;
  onElegir: (clave: string | null) => void;
}) {
  const evaluados = jugadores.filter(evaluado);
  const mediaEje = evaluados.length > 0 ? AXES.map((a) => evaluados.reduce((s, c) => s + c.dato[a.key], 0) / evaluados.length) : null;
  const media = mediaEje ? media4(mediaEje) : null;
  const banda = media !== null ? bandFor(media) : null;
  const corta = evaluados.length > 0 && evaluados.length < 3;
  const tono = corta ? GRIS_TENDENCIA : banda?.tone ?? NEUTRO;
  /* 28/11/2026 (los tres jueces, estilo): el radar se abre en grande al pulsarlo. */
  const [ampliado, setAmpliado] = useState(false);
  useEffect(() => {
    if (!ampliado) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAmpliado(false);
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [ampliado]);
  const resaltado = evaluados.find((c) => c.clave === elegido);
  /* 14/12/2026 (2.ª vuelta, análisis): con 2 jugadores (perfil izquierdo y
     derecho) no se pinta media de grupo: cada eje, con la barra de cada uno.
     El radar sigue (seis radares, petición del analista). */
  const barras = corta ? (
    <div className="space-y-2" aria-label={`${titulo}: cada jugador por eje`}>
      {AXES.map((a) => {
        const ref = teamAverage?.[a.key];
        return (
          <div key={a.key} className="min-w-0">
            <p className="text-[12px] leading-none" style={{ color: "var(--ce-tinta-suave, rgba(236,248,255,.85))" }}>{a.corto}</p>
            {evaluados.map((c, i) => {
              const color = SERIES_COLORS[i % SERIES_COLORS.length];
              const v = c.dato[a.key];
              return (
                <div key={c.clave} className="mt-1 grid grid-cols-[minmax(0,5.5rem)_minmax(0,1fr)_2rem] items-center gap-1.5 text-[11px]">
                  {/* 17/12/2026 (estilo visual común, fútbol: «nombres en cian y violeta no se leen en modo día»): el nombre en tinta; el color, en el punto. */}
                  <span className="flex min-w-0 items-center gap-1" style={{ color: "var(--ce-tinta, rgba(240,250,255,.95))" }}>
                    <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
                    <span className="truncate">{c.nombre}</span>
                  </span>
                  <span className="relative h-1.5 rounded-full" style={{ background: "var(--ce-rejilla, rgba(98,232,255,.22))" }}>
                    <span className="block h-full rounded-full" style={{ width: `${Math.min(100, v * 10)}%`, background: color }} />
                    {ref !== undefined && (
                      <span
                        className="absolute -top-0.5 h-2.5 w-[2px] rounded-full"
                        style={{ left: `calc(${Math.min(100, ref * 10)}% - 1px)`, background: "var(--ce-media-plantilla, rgba(228,201,119,.9))" }}
                        title={`Media de la plantilla en ${a.corto.toLowerCase()}: ${coma(ref)}`}
                      />
                    )}
                  </span>
                  <span className="text-right font-bold tabular-nums" style={{ color: "var(--ce-tinta, rgba(240,250,255,.95))" }}>{coma(v)}</span>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  ) : mediaEje ? (
    <div className="space-y-1.5" aria-label={`Media de ${titulo} por eje`}>
      {AXES.map((a, i) => {
        const tonoEje = corta ? GRIS_TENDENCIA : bandFor(mediaEje[i]).tone;
        const ref = teamAverage?.[a.key];

        return (
          <div key={a.key} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-[12px] leading-none">
              <span className="whitespace-nowrap" style={{ color: "var(--ce-tinta-suave, rgba(236,248,255,.85))" }}>{a.corto}</span>
              <span className="whitespace-nowrap font-bold tabular-nums" style={{ color: chipInk(tonoEje) }}>{coma(mediaEje[i])}</span>
            </div>
            <div className="relative mt-1 h-1.5 rounded-full" style={{ background: "var(--ce-rejilla, rgba(98,232,255,.22))" }}>
              <div className="h-full rounded-full" style={{ width: `${Math.min(100, mediaEje[i] * 10)}%`, background: tonoEje }} />
              {ref !== undefined && (
                <span
                  className="absolute -top-0.5 h-2.5 w-[2px] rounded-full"
                  style={{ left: `calc(${Math.min(100, ref * 10)}% - 1px)`, background: "var(--ce-media-plantilla, rgba(228,201,119,.9))" }}
                  title={`Media de la plantilla en ${a.corto.toLowerCase()}: ${coma(ref)}`}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  ) : null;

  /* El eje más bajo de la línea: con media de grupo, el suyo; con dos jugadores, el más bajo de uno de ellos. */
  const bajo = (() => {
    if (mediaEje && !corta) {
      const i = mediaEje.indexOf(Math.min(...mediaEje));
      return `${AXES[i].corto.toLowerCase()} ${coma(mediaEje[i])}`;
    }
    if (corta) {
      const filas = evaluados.flatMap((c) => AXES.map((a) => ({ c, a, v: c.dato[a.key] })));
      const peor = filas.sort((x, y) => x.v - y.v)[0];
      return peor ? `${peor.c.nombre}, ${peor.a.corto.toLowerCase()} ${coma(peor.v)}` : null;
    }
    return null;
  })();
  const plegable = barras ? (
    <details className="group mt-2">
      <summary className="cursor-pointer list-none text-[11px] font-semibold [&::-webkit-details-marker]:hidden" style={{ color: "var(--ce-titulo, #9FE9FF)" }}>
        <span aria-hidden className="mr-1 inline-block transition group-open:rotate-90">›</span>
        {corta ? "Por eje, cada jugador" : "Por eje"}
      </summary>
      <div className="mt-2">{barras}</div>
    </details>
  ) : null;

  const lienzo = (clase: string, grande = false) => (
  <svg viewBox="-90 -61 180 122" style={{ opacity: corta && !grande ? 0.6 : 1 }} className={`mx-auto w-full ${clase}`} role="img" aria-label={`Radar de ${titulo}`}>
    {[2.5, 5, 7.5, 10].map((v) => (
      <polygon
        key={v}
        points={poligono([v, v, v, v])}
        style={{ fill: v === 10 ? "rgba(54,218,255,.04)" : "none", stroke: "var(--ce-rejilla, rgba(98,232,255,.22))" }}
        strokeWidth={v === 10 ? 0.6 : 0.4}
        strokeDasharray={v === 10 ? undefined : "1.5 1.5"}
      />
    ))}
    {AXES.map((a, i) => {
      const [x, y] = punto(i, 10);
      return <line key={a.key} x1={0} y1={0} x2={x} y2={y} style={{ stroke: "var(--ce-eje, rgba(98,232,255,.2))" }} strokeWidth={0.4} />;
    })}

    {teamAverage && (
      <polygon points={poligono(AXES.map((a) => teamAverage[a.key]))} fill="none" style={{ stroke: "var(--ce-media-plantilla, rgba(228,201,119,.9))" }} strokeWidth={0.9} strokeDasharray="2 1.6" />
    )}

    {mediaEje && evaluados.length > 1 && !corta && <polygon points={poligono(mediaEje)} fill={`${tono}26`} stroke="none" />}

    {evaluados.map((c, i) => {
      const color = SERIES_COLORS[i % SERIES_COLORS.length];
      return (
        <polygon
          key={c.clave}
          points={poligono(AXES.map((a) => c.dato[a.key]))}
          fill={evaluados.length === 1 ? `${color}33` : "none"}
          stroke={color}
          strokeWidth={resaltado === c ? 1.9 : 1.25}
          strokeDasharray={c.dato.estimado ? "2.5 1.8" : undefined}
          strokeLinejoin="round"
          opacity={resaltado && resaltado !== c ? 0.25 : 1}
          style={{ filter: `var(--ce-sin-brillo, drop-shadow(0 0 2.5px ${color}))`, transition: "opacity .3s" }}
        />
      );
    })}

    {!corta && mediaEje?.map((v, i) => {
      const [x, y] = punto(i, v);
      return <circle key={AXES[i].key} cx={x} cy={y} r={1.5} fill={tono} style={{ filter: `var(--ce-sin-brillo, drop-shadow(0 0 2px ${tono}))` }} />;
    })}

    {AXES.map((a, i) => {
      const [x, y] = punto(i, 10);
      /* 06/12/2026 (marketing): letra de 11,5 (antes 9,6). Los ejes de los
         lados se escriben hacia dentro, encima de su raya (como el radar
         grande de «Perfiles por línea»), para que la letra crezca sin
         salirse del lienzo. */
      const lado = i === 1 || i === 3;
      const dx = i === 1 ? 14 : i === 3 ? -14 : 0;
      /* 27/11/2026 (marketing, ronda 11): las cifras salen del radar a las
         barras de debajo, en 12 px; en el lienzo, sólo el nombre del eje. */
      const dy = i === 0 ? -4 : i === 2 ? 11 : -7;
      return (
        <text
          key={a.key}
          x={x + dx}
          y={y + dy}
          textAnchor="middle"
          paintOrder="stroke"
          strokeWidth={lado ? 2.4 : 0}
          /* 08/11/2026: 8,6 sobre 180 de lienzo y 248 px de ancho mínimo
             en escritorio: ~11,8 px, legible a 1440 (antes ~10). */
          /* 17/11/2026 (ronda 19): un punto más y más blanco; en modo
             día el tablero sigue oscuro y los ejes se leían flojos. */
          fontSize={12}
          fontWeight={700}
          /* El halo va en `style`: como atributo, var() no se resuelve. */
          style={{ fill: "var(--ce-tinta, rgba(240,250,255,.95))", stroke: "var(--ce-tarjeta-solida, rgba(3,12,22,.9))" }}
        >
          {a.corto}
          {/* Ampliado, con su cifra: en los lados, en un segundo renglón para no salirse. */}
          {grande && mediaEje && !corta ? (
            i === 1 || i === 3 ? (
              <tspan x={x + dx} dy={13}>{coma(mediaEje[i])}</tspan>
            ) : (
              ` ${coma(mediaEje[i])}`
            )
          ) : null}
        </text>
      );
    })}
  </svg>
  );

  return (
    <div
      className={`flex h-full flex-col gap-2 rounded-2xl p-3 backdrop-blur-md ${tumbada ? "xl:flex-row xl:items-center xl:gap-4" : ""}`}
      style={{
        background: "var(--ce-tarjeta, linear-gradient(160deg, rgba(4,18,32,.86), rgba(3,10,20,.78)))",
        border: `1px solid ${tono}${banda ? "55" : "33"}`,
        boxShadow: `var(--ce-tarjeta-sombra, inset 0 1px 0 rgba(255,255,255,.06), 0 0 28px ${tono}22)`,
      }}
    >
      <div className={`min-w-0 ${tumbada ? "xl:w-[180px] xl:shrink-0" : ""}`}>
        <div className="flex items-baseline justify-between gap-2">
          {/* 16/11/2026 (jueces): sin recorte; «PORTERO Y DEFEN…» se cortaba. */}
          <p className="min-w-0 break-words text-[11px] font-semibold uppercase leading-tight tracking-[.12em]" style={{ color: "var(--ce-titulo, #9FE9FF)" }}>
            {titulo}
          </p>
          {media !== null && !corta && (
            /* 17/11/2026 (ronda 19): con menos de 3 jugadores, la cifra
               grande lleva «tendencia» y va atenuada, como su radar. */
            <p
              /* 27/11/2026 (marketing, ronda 11): la nota de la línea, en grande. */
              className="shrink-0 text-2xl font-bold tabular-nums leading-none"
              style={{ color: chipInk(tono), textShadow: `var(--ce-sin-brillo, 0 0 12px ${tono}99)`, opacity: evaluados.length < 3 ? 0.75 : 1 }}
              title={evaluados.length < 3 ? "Tendencia: menos de 3 jugadores" : undefined}
            >
              {coma(media)}
              {evaluados.length < 3 && <span className="ml-1 align-middle text-[11px] font-semibold uppercase tracking-[.1em]">tend.</span>}
            </p>
          )}
        </div>

        {/* 07/11/2026: con menos de 3 evaluados no se pone nivel (ÉLITE,
            ALTA…): es tendencia, y se dice así. */}
        {banda && (
          <p
            className="mt-0.5 text-[11px] font-semibold uppercase tracking-[.18em]"
            style={{ color: evaluados.length < 3 ? "var(--ce-tinta-suave, rgba(236,248,255,.85))" : chipInk(tono) }}
          >
            {/* 16/11/2026: una valoración por jugador; con menos de 25, tendencia. */}
            {evaluados.length < 3 ? `tendencia · ${evaluados.length} ${evaluados.length === 1 ? "jugador" : "jugadores"}` : `${banda.label} · ${evaluados.length} jug. · tendencia`}
          </p>
        )}

        {/* 27/12/2026 (análisis y fútbol: seis cajas de letra diminuta con los mismos jugadores repetidos):
            en cada caja, el radar, la nota y el eje más bajo; las barras por eje, al tocar «Por eje». */}
        {bajo && (
          <p className="mt-1 text-[12px] leading-snug" style={{ color: "var(--ce-tinta-suave, rgba(236,248,255,.85))" }}>
            Lo más bajo: <span className="font-bold" style={{ color: "var(--ce-tinta, rgba(240,250,255,.95))" }}>{bajo}</span>
          </p>
        )}

        {tumbada && (
          <div className="mt-2 hidden xl:block">
            <Nombres jugadores={jugadores} evaluados={evaluados} elegido={elegido} onElegir={onElegir} />
            {plegable}
          </div>
        )}
      </div>

      {/* 01/11/2026: lienzo más ancho y los ejes de los lados en dos renglones
          (nombre y cifra): «Controlar 8,3» y «Ejecutar 9,0» se cortaban por el borde. */}
      {/* 28/11/2026 (estilo): el radar es un botón que lo abre en grande. */}
      <button
        type="button"
        onClick={() => setAmpliado(true)}
        title={`Ampliar el radar de ${titulo.toLowerCase()}`}
        aria-label={`Ampliar el radar de ${titulo.toLowerCase()}`}
        className="block w-full cursor-zoom-in rounded-xl"
      >
        {lienzo(tumbada ? "max-w-[300px] sm:max-w-[280px] xl:max-w-[320px]" : "max-w-[320px] sm:max-w-[320px]")}
      </button>

      {/* 27/11/2026 (análisis y marketing, ronda 11): debajo del radar, cada eje
          en barra con su cifra a 12 px y la raya dorada de la media de la
          plantilla; con dos jugadores se lee mejor que el rombo, sobre todo en
          el móvil. El radar se queda (petición del analista). Tumbada, en
          pantalla ancha, va en la columna del título. */}
      <div className={tumbada ? "xl:hidden" : ""}>
        <Nombres jugadores={jugadores} evaluados={evaluados} elegido={elegido} onElegir={onElegir} />
        {plegable}
      </div>

      {ampliado && typeof document !== "undefined" && createPortal(
        <div
          className="modal-veil fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Radar de ${titulo.toLowerCase()}, ampliado`}
          onClick={() => setAmpliado(false)}
          data-export-hide
        >
          <div
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-4 sm:p-6"
            style={{ background: "var(--ce-tarjeta, linear-gradient(160deg, rgba(4,18,32,.97), rgba(3,10,20,.95)))", border: `1px solid ${tono}66` }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold uppercase tracking-[.12em]" style={{ color: "var(--ce-titulo, #9FE9FF)" }}>{titulo}</p>
                <p className="mt-0.5 text-xs" style={{ color: "var(--ce-tinta-apagada, rgba(226,246,255,.6))" }}>
                  {media !== null && !corta ? `Media ${coma(media)} · ` : ""}n = {evaluados.length} {evaluados.length === 1 ? "jugador" : "jugadores"}
                  {corta ? " · tendencia, en gris" : ""} · raya dorada: media de la plantilla
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAmpliado(false)}
                aria-label="Cerrar"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border"
                style={{ borderColor: "var(--ce-tab-borde, rgba(98,232,255,.3))", color: "var(--ce-tinta, rgba(240,250,255,.95))" }}
              >
                <X size={16} />
              </button>
            </div>
            {lienzo("max-w-[560px]", true)}
            {barras && <div className="mt-3">{barras}</div>}
            <div className="mt-3">
              <Nombres jugadores={jugadores} evaluados={evaluados} elegido={elegido} onElegir={onElegir} />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function Nombres({
  jugadores,
  evaluados,
  elegido,
  onElegir,
}: {
  jugadores: Colocado[];
  evaluados: Evaluado[];
  elegido: string | null;
  onElegir: (clave: string | null) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {jugadores.map((c) => {
        const i = evaluados.indexOf(c as Evaluado);

        if (!c.dato || i < 0) {
          return (
            <span
              key={c.clave}
              className="inline-flex max-w-full items-center rounded-full px-2.5 py-1 text-[11px] font-semibold sm:px-2 sm:py-[3px]"
              style={{ border: "1px dashed var(--ce-chip-borde, rgba(255,255,255,.22))", color: "var(--ce-tinta-apagada, rgba(234,248,255,.45))" }}
            >
              <span className="truncate">{c.nombre}</span>
            </span>
          );
        }

        const color = SERIES_COLORS[i % SERIES_COLORS.length];
        const activo = elegido === c.clave;
        const media = average(c.dato);
        return (
          <button
            key={c.clave}
            type="button"
            onClick={() => onElegir(activo ? null : c.clave)}
            aria-pressed={activo}
            title={c.dato.estimado ? "Sin valoración todavía: lleva la media de la plantilla" : undefined}
            className="inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold transition hover:brightness-125 sm:px-2 sm:py-[3px]"
            style={{
              background: activo ? `${color}33` : "var(--ce-chip, rgba(255,255,255,.05))",
              border: `1px ${c.dato.estimado ? "dashed" : "solid"} ${activo ? color : `${color}55`}`,
              color: "var(--ce-tinta, #EAF8FF)",
            }}
          >
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color, boxShadow: `0 0 6px ${color}` }} />
            <span className="truncate">{c.nombre}</span>
            <span className="font-mono tabular-nums" style={{ color: c.dato.estimado ? "var(--ce-tinta-apagada, rgba(234,248,255,.5))" : "var(--ce-tinta, #EAF8FF)" }}>
              {c.dato.estimado ? "media" : coma(media)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function FichaJugador({
  c,
  elegido,
  onElegir,
  pequena = false,
  corto,
}: {
  /** En el campo, el nombre corto que se ve en el teléfono (una línea). */
  corto?: string;
  c: Colocado;
  elegido: boolean;
  onElegir: (clave: string | null) => void;
  pequena?: boolean;
}) {
  const media = c.dato ? average(c.dato) : null;
  const tono = media !== null ? bandFor(media).tone : null;
  const cambio = cambioDe(c);
  const lleno = media !== null ? Math.max(0, Math.min(100, media * 10)) : 0;

  const tam = pequena ? "h-11 w-11 sm:h-12 sm:w-12" : "h-11 w-11 sm:h-14 sm:w-14 xl:h-[68px] xl:w-[68px]";

  return (
    <button
      type="button"
      disabled={!c.dato}
      onClick={() => onElegir(elegido ? null : c.clave)}
      aria-pressed={elegido}
      aria-label={media !== null ? `${c.nombre}: ${coma(media)} de media` : c.nombre}
      className={`group flex flex-col items-center gap-1 outline-none transition ${c.dato ? "cursor-pointer" : "cursor-default"} ${elegido ? "scale-110" : c.dato ? "hover:scale-105" : ""}`}
    >
      <span className="relative block">
        {cambio?.baja && (
          <span className="absolute -inset-1.5 animate-ping rounded-full" style={{ background: "rgba(255,77,94,.35)" }} aria-hidden />
        )}

        {/* El aro: se llena con la media (0-10) y toma el color de la escala. */}
        <span
          className={`relative block rounded-full p-[3px] ${tam}`}
          style={{
            background: tono ? `conic-gradient(${tono} ${lleno}%, rgba(255,255,255,.16) 0)` : "rgba(255,255,255,.22)",
            boxShadow: elegido
              ? `0 0 0 2px #E4C977, 0 0 26px ${tono ?? "#E4C977"}`
              : tono
                ? `0 0 18px ${tono}80, 0 6px 16px rgba(0,0,0,.45)`
                : "0 6px 16px rgba(0,0,0,.35)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={c.foto}
            alt=""
            loading="lazy"
            className="h-full w-full rounded-full object-cover object-top"
            style={{ background: "#0B1622", filter: c.dato ? undefined : "grayscale(1) opacity(.7)" }}
          />
        </span>

        {media !== null && tono && (
          <span
            className="absolute -bottom-1 -right-2 min-w-[26px] rounded-full px-1.5 py-[1px] text-center text-[11px] font-bold tabular-nums leading-[17px] sm:text-xs"
            style={{ background: tono, color: "#04101C", boxShadow: "0 2px 8px rgba(0,0,0,.45)" }}
          >
            {coma(media)}
          </span>
        )}

        {cambio && Math.abs(cambio.delta) >= UMBRAL_FLECHA && (
          <span
            className="absolute -right-2 -top-1 grid h-5 w-5 place-items-center rounded-full"
            style={{ background: cambio.delta > 0 ? "#3BEA9A" : "#FF4D5E", color: "#04101C", boxShadow: "0 2px 6px rgba(0,0,0,.4)" }}
            title={`${cambio.delta > 0 ? "+" : ""}${coma(cambio.delta)} desde la última vez`}
          >
            {cambio.delta > 0 ? <ArrowUp size={12} strokeWidth={3} /> : <ArrowDown size={12} strokeWidth={3} />}
          </span>
        )}

        {c.dorsal && (
          <span
            className="absolute -left-2 -top-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold"
            style={{ background: "#F5F7FA", color: "#04101C", boxShadow: "0 2px 6px rgba(0,0,0,.35)" }}
          >
            {c.dorsal}
          </span>
        )}
      </span>

      <span
        /* 07/11/2026: hasta dos renglones; «Álvaro Lez…» se cortaba en el móvil.
           08/12/2026: la pastilla oscura, sólo sobre el campo; en el banquillo
           salía un recuadro negro en los nombres de dos renglones. */
        className={`line-clamp-2 max-w-[84px] break-words rounded-lg px-2 py-[2px] text-center text-[12px] font-semibold leading-tight sm:max-w-[100px] ${pequena ? "text-white sm:text-[12px]" : "sm:text-[11px]"} ${corto ? "max-sm:hidden" : ""}`}
        style={pequena ? undefined : { background: "rgba(3,8,17,.72)", color: "#F5F7FA" }}
      >
        {c.nombre}
      </span>
      {corto && (
        <span className="max-w-[84px] truncate whitespace-nowrap rounded-lg px-1.5 py-[1px] text-center text-[11px] font-semibold leading-tight sm:hidden" style={{ background: "rgba(3,8,17,.72)", color: "#F5F7FA" }} title={c.nombre}>
          {corto}
        </span>
      )}
      {c.puesto && (
        <span className="-mt-0.5 max-w-[100px] text-center text-[11px] leading-tight text-white/55 [overflow-wrap:anywhere]">
          {c.puesto}
        </span>
      )}
    </button>
  );
}

function Leyenda({ radares = false, plantilla = 0, anterior = null }: { radares?: boolean; plantilla?: number; anterior?: string | null }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/60">
      {/* 07/11/2026: la escala dicha en el propio gráfico. */}
      <span className="font-semibold text-white/75">Escala de 0 a 10: más es mejor</span>

      {radares && (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-0 w-5 border-t-2 border-dashed" style={{ borderColor: "#E4C977" }} />
          media de la plantilla{plantilla > 0 ? ` (${plantilla} jugadores evaluados)` : ""}
          {/* 27/12/2026 (fútbol): «n = … · raya: media de la plantilla», un solo ⓘ común para los seis radares. */}
          <InfoTip etiqueta="Cómo se leen los seis radares">
            Cada radar es una línea del once de la pizarra. La nota grande es la media de sus jugadores valorados (n = los que tiene cada caja: con menos de 3, tendencia, en gris). Con 2 jugadores no hay media de grupo: cada uno lleva su barra en «Por eje». La raya dorada discontinua es la media de la plantilla. Pulsa un radar para verlo en grande.
          </InfoTip>
        </span>
      )}

      {radares && (
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-6 rounded-full border border-dashed border-white/40" />
          trazo discontinuo: aún sin valorar, lleva la media de la plantilla
        </span>
      )}

      {SCALE.map((band) => (
        <span key={band.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: band.tone }} />
          <span className="font-medium uppercase tracking-[.1em]">{band.label}</span>
          <span className="text-white/35">{band.min > 0 ? `≥ ${coma(band.min)}` : `< ${coma(SCALE[SCALE.length - 2].min)}`}</span>
        </span>
      ))}

      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="grid h-4 w-4 place-items-center rounded-full" style={{ background: "#3BEA9A", color: "#04101C" }}>
          <ArrowUp size={10} strokeWidth={3} />
        </span>
        <span aria-hidden className="grid h-4 w-4 place-items-center rounded-full" style={{ background: "#FF4D5E", color: "#04101C" }}>
          <ArrowDown size={10} strokeWidth={3} />
        </span>
        cambio desde la evaluación anterior{anterior ? ` (la que vio este aparato el ${diaCorto(anterior)})` : ""}
      </span>

      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="h-2.5 w-2.5 animate-pulse rounded-full" style={{ background: "#FF4D5E" }} />
        alerta: baja medio punto o un eje cae un punto
      </span>
    </div>
  );
}

function Banquillo({
  suplentes,
  elegido,
  onElegir,
}: {
  suplentes: Colocado[];
  elegido: string | null;
  onElegir: (clave: string | null) => void;
}) {
  return (
    <div className="mt-4 rounded-[22px] border border-white/10 bg-[#08131F]/70 px-3 pb-3 pt-2.5 [:root[data-theme=light]_&]:border-slate-300 [:root[data-theme=light]_&]:bg-white/80">
      <p className="mb-2 text-[11px] uppercase tracking-[.2em] text-white/55">Banquillo · {suplentes.length} evaluados fuera del once · por línea</p>
      {/* 08/11/2026: el número blanco de cada ficha es el dorsal; sin rótulo se leía como nota. */}
      <p className="-mt-1 mb-2 text-[11px] text-white/45">El círculo blanco es el dorsal; la nota emocional va en el aro. Pulsa uno para ver su perfil, con su ficha y su seguimiento a un toque.</p>

      {/* 20/11/2026 (ronda 4, marketing): en cuadrícula, cada nombre bajo su foto y sin pisar al de al lado. */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(92px,1fr))] justify-items-center gap-x-2 gap-y-3 sm:grid-cols-[repeat(auto-fill,minmax(108px,1fr))]">
        {suplentes.map((c) => (
          <FichaJugador key={c.clave} c={c} pequena elegido={elegido === c.clave} onElegir={onElegir} />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  PANEL LATERAL                                                      */
/* ------------------------------------------------------------------ */

const TARJETA =
  "rounded-[28px] border border-white/10 bg-[#08131F]/85 p-5 [:root[data-theme=light]_&]:border-slate-300 [:root[data-theme=light]_&]:bg-white";

function PanelLateral({
  seleccionado,
  titulares,
  teamAverage,
  fecha,
  caducada = false,
  vieja = false,
  onCerrar,
  onElegir,
  onValorar,
}: {
  onValorar?: (nombreHoja: string) => void;
  seleccionado: Colocado | null;
  titulares: Colocado[];
  teamAverage: Record<MetricKey, number> | null;
  fecha: string | null;
  caducada?: boolean;
  vieja?: boolean;
  onCerrar: () => void;
  onElegir: (clave: string | null) => void;
}) {
  if (seleccionado?.dato) return <PerfilJugador c={seleccionado} dato={seleccionado.dato} teamAverage={teamAverage} onCerrar={onCerrar} onValorar={onValorar} />;

  return <LecturaDelOnce titulares={titulares} teamAverage={teamAverage} fecha={fecha} caducada={caducada} vieja={vieja} onElegir={onElegir} onValorar={onValorar} />;
}

function LecturaDelOnce({
  titulares,
  teamAverage,
  fecha,
  caducada = false,
  vieja = false,
  onElegir,
  /* 14/12/2026: «Valorar» sale del «A confirmar» (un solo botón); sigue en el perfil y en «Editar valoraciones». */
  onValorar: _onValorar,
}: {
  titulares: Colocado[];
  teamAverage: Record<MetricKey, number> | null;
  fecha: string | null;
  /** 27/11/2026 (análisis, ronda 10): valoración de hace 14 días o más. */
  caducada?: boolean;
  /** 14/12/2026 (2.ª vuelta, análisis): de hace más de 30 días: las cifras, atenuadas. */
  vieja?: boolean;
  onElegir: (clave: string | null) => void;
  onValorar?: (nombreHoja: string) => void;
}) {
  /* 17/11/2026 (ronda 19): la lectura habla sólo de quien tiene valoración
     propia. Quien lleva la media de la plantilla (estimado) sigue en el campo
     y en los seis radares (petición del analista), pero no cuenta aquí. */
  const evaluados = titulares.filter((c): c is Colocado & { dato: Player } => Boolean(c.dato && !c.dato.estimado));

  if (evaluados.length === 0) {
    return (
      <aside className={TARJETA}>
        <p className="text-[11px] uppercase tracking-[.2em] text-white/55">Lectura del once</p>
        <p className="mt-3 text-sm leading-relaxed text-white/60">Pulsa un jugador del campo o del banquillo para ver su perfil emocional.</p>
      </aside>
    );
  }

  const media = evaluados.reduce((a, c) => a + average(c.dato), 0) / evaluados.length;
  const porEje = AXES.map((axis) => ({ axis, valor: evaluados.reduce((a, c) => a + c.dato[axis.key], 0) / evaluados.length })).sort((a, b) => a.valor - b.valor);
  const flojo = porEje[0];
  const alertas = evaluados.filter((c) => cambioDe(c)?.baja);
  /* 17/11/2026 (ronda 19): «Ejes más bajos» y «Jugadores foco» repetían
     nombres. Un solo bloque por jugador: los tres más bajos en el eje a
     trabajar y quien tenga algún eje por debajo de 6,5, cada uno con su eje
     más bajo. */
  const bajos = [
    ...new Map(
      [
        ...[...evaluados].sort((a, b) => a.dato[porEje[0].axis.key] - b.dato[porEje[0].axis.key]).slice(0, evaluados.length > 3 ? 3 : 0),
        ...[...evaluados].sort((a, b) => Math.min(...notas(a.dato)) - Math.min(...notas(b.dato))).filter((c) => Math.min(...notas(c.dato)) < 6.5),
      ].map((c) => [c.clave, c] as const),
    ).values(),
  ].slice(0, 5);
  const tono = bandFor(media).tone;

  return (
    <aside className={TARJETA}>
      {/* 27/12/2026 (fútbol y marketing: «7,3 a» y «1/11» partidos en dos renglones, y apagado): el título
          con la fecha UNA vez en una Pastilla, la cifra en el Heroe del kit y con su opacidad normal. */}
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[.2em] text-[#C8A96B]">Lectura del once</p>
        {fecha && (
          <Pastilla color={caducada ? ESTADO.medio : ESTADO.bien} titulo={vieja ? "Valoración de hace más de 30 días: a revisar" : undefined}>
            del {diaCorto(fecha.slice(0, 10))}{caducada ? " · a revisar" : ""}
          </Pastilla>
        )}
      </div>

      <div className="mt-3">
        <Heroe
          etiqueta="Media del once"
          valor={<span className="whitespace-nowrap">{coma(media)}</span>}
          delta={
            <>
              <Pastilla color={tono}>{bandFor(media).label}</Pastilla>
              {evaluados.length < 3 ? <Pastilla color={ESTADO.neutro}>tendencia</Pastilla> : null}
            </>
          }
          pie={`${evaluados.length === titulares.length ? `los ${titulares.length}` : `${evaluados.length} de ${titulares.length}`} titulares valorados · una valoración por jugador`}
        />
      </div>

      <div className="mt-5 space-y-2.5">
        {AXES.map((axis) => {
          const valor = porEje.find((e) => e.axis.key === axis.key)?.valor ?? 0;

          return <BarraEje key={axis.key} titulo={axis.corto} valor={valor} />;
        })}
      </div>

      <p className="mt-5 text-sm leading-relaxed text-white/70">
        {/* 14/12/2026 (análisis): caducada, no se presenta como actual. */}
        <span className="font-semibold text-white">
          {caducada ? `Eje más bajo el ${fecha ? diaCorto(fecha.slice(0, 10)) : "día de la valoración"}, a confirmar` : "A trabajar"}: {nombreLargo(flojo.axis).toLowerCase()}
        </span>{" "}
        ({coma(flojo.valor)}), que se entrena en {flojo.axis.moment.toLowerCase()}.
      </p>

      {/* 07/11/2026: que «A trabajar» acabe en una tarea, con qué se cuenta
          y el objetivo (la media de la plantilla en ese eje). */}
      {/* 27/11/2026 (análisis, ronda 10): con la valoración caducada no es una
          orden sino una propuesta a confirmar con la valoración nueva. */}
      <Entrenar>
      <div className={`mt-3 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[13px] leading-relaxed text-white/75 ${caducada ? "border-dashed" : ""}`}>
        <p className="text-[11px] font-semibold uppercase tracking-[.2em] text-[#C8A96B]">
          {caducada ? "Qué entrenamos · propuesta, a confirmar al valorar de nuevo" : "Qué entrenamos"}
        </p>
        <p className="mt-1">
          <span className="font-semibold text-white">Tarea:</span> {TAREA_POR_EJE[flojo.axis.key].tarea}.
        </p>
        <p>
          <span className="font-semibold text-white">Se cuenta:</span> {TAREA_POR_EJE[flojo.axis.key].seCuenta}.
        </p>
        {/* 10/12/2026 (fútbol): se compara ya redondeado a un decimal, que es
            lo que se ve; si la media de la plantilla no es mayor, el objetivo
            es el umbral del siguiente nivel de la escala de esta pantalla
            (nunca «de 6,5 a 6,5»). */}
        {(() => {
          const once = Math.round(flojo.valor * 10) / 10;
          const plantillaEje = teamAverage ? Math.round(teamAverage[flojo.axis.key] * 10) / 10 : null;
          const siguiente = [...SCALE].reverse().find((b) => b.min > once) ?? null;
          const porPlantilla = plantillaEje !== null && plantillaEje > once;
          if (!porPlantilla && !siguiente) return null;
          return (
            <p>
              <span className="font-semibold text-white">Objetivo:</span> llevar el once de {coma(once)} a{" "}
              {porPlantilla ? (
                <>{coma(plantillaEje!)} en {flojo.axis.corto.toLowerCase()}, la media de la plantilla.</>
              ) : (
                <>{coma(siguiente!.min)} en {flojo.axis.corto.toLowerCase()}, el umbral de {siguiente!.label} de la escala.</>
              )}
              {/* 27/11/2026 (análisis, ronda 10): de dónde sale la cifra del objetivo. */}
              <span className="block text-xs text-white/55">
                {coma(once)}: media en {flojo.axis.corto.toLowerCase()} de los {evaluados.length} titulares valorados;{" "}
                {porPlantilla
                  ? `${coma(plantillaEje!)}: la de todos los evaluados de la plantilla`
                  : `${coma(siguiente!.min)}: donde empieza ${siguiente!.label} en la escala de colores de esta pantalla${plantillaEje !== null ? ` (la plantilla está en ${coma(plantillaEje)})` : ""}`}
                {fecha && !caducada ? `, valoración del ${diaCorto(fecha.slice(0, 10))}` : ""}.
              </span>
            </p>
          );
        })()}
        {/* 28/11/2026 (análisis y marketing, estilo): de la propuesta a la semana, a un toque. */}
        <Link href="/microcycles" className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline" data-export-hide>
          Meter la tarea en la semana (Microciclos) <ArrowUpRight size={12} aria-hidden />
        </Link>
      </div>
      </Entrenar>

      {alertas.length > 0 && (
        <div className="mt-4 rounded-2xl px-3 py-2.5" style={{ background: "rgba(255,77,94,.1)", boxShadow: "inset 0 0 0 1px rgba(255,77,94,.35)" }}>
          <p className="text-[11px] font-semibold uppercase tracking-[.2em]" style={{ color: chipInk("#FF4D5E") }}>
            Han bajado
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {alertas.map((c) => (
              <button key={c.clave} type="button" onClick={() => onElegir(c.clave)} className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-white/80 hover:text-white">
                {c.nombre} {coma(cambioDe(c)?.delta ?? 0)}
              </button>
            ))}
          </div>
        </div>
      )}

      {bajos.length > 0 && (
        <div className="mt-4">
          {/* 17/11/2026 (ronda 20): la base dicha en el rótulo (una valoración por jugador = tendencia). */}
          {/* 27/11/2026 (análisis, ronda 11): con una valoración cada uno no
              es una carencia sino algo a confirmar; cada uno con lo que se
              cuenta y su objetivo (la media de la plantilla en ese eje). */}
          {/* 14/12/2026 (2.ª vuelta, análisis: no ordenar como carencia): por nombre, sin
              orden de trabajo; (marketing) con la fecha de su valoración y un solo botón. */}
          {/* 27/12/2026 (marketing: «1 evaluación, del 1/11 · a confirmar» se repetía 5 veces): dicho una vez
              en el título; cada fila en una línea: nombre (a su ficha), eje y nota (a su perfil) y «Registrar». */}
          <p className="text-[11px] uppercase tracking-[.2em] text-white/55">
            A confirmar · su eje más bajo{fecha ? ` el ${diaCorto(fecha.slice(0, 10))}` : ""}
            {bajos.every((c) => !c.previo) ? " · 1 evaluación cada uno" : ""}
          </p>
          <div className="mt-2 space-y-1">
            {[...bajos].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map((c) => {
              const v = notas(c.dato);
              const i = v.indexOf(Math.min(...v));
              const ref = teamAverage ? teamAverage[AXES[i].key] : null;

              return (
                <div key={c.clave} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-white/10 px-3 py-1 text-xs">
                  <NombreJugador jugador={{ nombre: c.nombre }} className="min-w-0 font-semibold text-white/85">
                    {c.nombre}
                  </NombreJugador>
                  <button
                    type="button"
                    onClick={() => onElegir(c.clave)}
                    title={`Ver el perfil de ${c.nombre}${ref !== null ? ` · plantilla en ${AXES[i].corto.toLowerCase()}: ${coma(ref)}` : ""}`}
                    className="whitespace-nowrap tabular-nums underline-offset-2 hover:underline"
                    style={{ color: chipInk(bandFor(v[i]).tone) }}
                  >
                    {AXES[i].corto} {coma(v[i])}
                  </button>
                  {ref !== null && ref > v[i] ? <span className="whitespace-nowrap tabular-nums text-white/50">plantilla {coma(ref)}</span> : null}
                  <span className="ml-auto">
                    <EnlacesJugador jugador={{ nombre: c.nombre }} destinos={["registrar"]} />
                  </span>
                </div>
              );
            })}
          </div>
          <ul className="mt-2 space-y-0.5 text-[11px] leading-snug text-white/55">
            {[...new Set(bajos.map((c) => { const v = notas(c.dato); return v.indexOf(Math.min(...v)); }))].map((i) => (
              <li key={AXES[i].key}>
                <span className="font-semibold text-white/70">{AXES[i].corto}, se cuenta:</span> {TAREA_POR_EJE[AXES[i].key].seCuenta}.
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

/** Abre «Editar valoraciones» con el jugador ya elegido. */
function BotonValorar({ onClick, nombre, largo = "Valorar" }: { onClick: () => void; nombre: string; largo?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${largo}: ${nombre}`}
      title={`Editar su valoración emocional · ${nombre}`}
      data-export-hide
      className="inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded-full border border-[#C8A96B]/50 bg-[#C8A96B]/15 px-2 py-0.5 text-[11px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/25"
    >
      <Pencil size={12} aria-hidden />
      {largo}
    </button>
  );
}

function BarraEje({ titulo, valor, referencia, anterior }: { titulo: string; valor: number; referencia?: number; anterior?: number }) {
  const tono = bandFor(valor).tone;
  const delta = anterior !== undefined ? valor - anterior : 0;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-white/65">{titulo}</span>
        <span className="tabular-nums">
          {Math.abs(delta) >= 0.5 && (
            <span className="mr-1.5 text-[11px]" style={{ color: chipInk(delta > 0 ? "#3BEA9A" : "#FF4D5E") }}>
              {delta > 0 ? "+" : ""}
              {coma(delta)}
            </span>
          )}
          <span className="font-semibold" style={{ color: chipInk(tono) }}>
            {coma(valor)}
          </span>
        </span>
      </div>

      <div className="relative mt-1 h-2 w-full rounded-full bg-white/10">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, valor * 10)}%`, background: tono }} />

        {referencia !== undefined && (
          <span
            className="absolute -top-1 h-4 w-[2px] rounded-full"
            style={{ left: `calc(${Math.min(100, referencia * 10)}% - 1px)`, background: "rgb(var(--rmcf-ink-rgb) / .75)" }}
            title={`Media de la plantilla: ${coma(referencia)}`}
          />
        )}
      </div>
    </div>
  );
}

function PerfilJugador({
  c,
  dato,
  teamAverage,
  onCerrar,
  onValorar,
}: {
  c: Colocado;
  dato: Player;
  teamAverage: Record<MetricKey, number> | null;
  onCerrar: () => void;
  onValorar?: (nombreHoja: string) => void;
}) {
  const media = average(dato);
  const tono = bandFor(media).tone;
  const cambio = cambioDe(c);
  const v = notas(dato);
  const flojo = AXES[v.indexOf(Math.min(...v))];
  const fuerte = AXES[v.indexOf(Math.max(...v))];

  return (
    <aside className={TARJETA}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="block h-16 w-16 shrink-0 rounded-full p-[3px]" style={{ background: `conic-gradient(${tono} ${media * 10}%, rgba(127,127,127,.25) 0)` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.foto} alt="" className="h-full w-full rounded-full object-cover object-top" style={{ background: "#0B1622" }} />
          </span>

          <div className="min-w-0">
            <p className="truncate text-lg font-semibold text-white">{c.nombre}</p>
            <p className="truncate text-xs text-white/50">
              {c.dorsal ? `${c.dorsal} · ` : ""}
              {dato.jugador !== c.nombre ? `${dato.jugador} · ` : ""}
              {dato.estimado ? "Media de la plantilla hasta que se valore" : bandFor(media).label}
              {dato.editado ? " · editado aquí" : ""}
            </p>
          </div>
        </div>

        <button type="button" onClick={onCerrar} aria-label="Cerrar el perfil" className="rounded-full border border-white/10 p-1.5 text-white/55 transition hover:text-white">
          <X size={14} />
        </button>
      </div>

      {/* 16/11/2026 (jueces): de su perfil emocional a lo que lo completa, con él elegido. */}
      <EnlacesJugador
        jugador={{ nombre: c.nombre }}
        /* 20/11/2026 (ronda 5, jueces): también su Comparativa y su Dashboard Seguimiento, ya elegidos. */
        destinos={["ficha", "dashboard", "registrar", "valoraciones", "comparativa"]}
        className="mt-3"
      />
      {onValorar && (
        <div className="mt-1.5">
          <BotonValorar onClick={() => onValorar(dato.jugador)} nombre={c.nombre} largo={dato.estimado ? "Valorar por primera vez" : "Valorar de nuevo"} />
        </div>
      )}

      <div className="mt-4 flex items-end gap-3">
        <span className="text-5xl font-semibold tabular-nums leading-none" style={{ color: chipInk(tono) }}>
          {coma(media)}
        </span>

        {cambio && Math.abs(cambio.delta) >= 0.05 && (
          <span className="inline-flex items-center gap-1 pb-1 text-sm font-semibold" style={{ color: chipInk(cambio.delta > 0 ? "#3BEA9A" : "#FF4D5E") }}>
            {cambio.delta > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
            {cambio.delta > 0 ? "+" : ""}
            {coma(cambio.delta)}
          </span>
        )}
      </div>

      <div className="mt-5 space-y-2.5">
        {AXES.map((axis, i) => (
          <BarraEje key={axis.key} titulo={nombreLargo(axis)} valor={v[i]} referencia={teamAverage?.[axis.key]} anterior={c.previo?.[i]} />
        ))}
      </div>

      {teamAverage && <p className="mt-2 text-[11px] text-white/55">La raya es la media de la plantilla.</p>}

      {c.serie.length >= 2 && <Evolucion serie={c.serie} />}

      <p className="mt-5 text-sm leading-relaxed text-white/70">
        {fuerte.key !== flojo.key ? (
          <>
            Su fuerte es <span className="font-semibold text-white">{nombreLargo(fuerte).toLowerCase()}</span> ({coma(dato[fuerte.key])}); a trabajar,{" "}
            <span className="font-semibold text-white">{nombreLargo(flojo).toLowerCase()}</span> ({coma(dato[flojo.key])}), que se entrena en {flojo.moment.toLowerCase()}.
          </>
        ) : (
          <>Perfil parejo: {coma(media)} en las cuatro dimensiones.</>
        )}
        {cambio?.ejeQueCae ? ` Ojo: ${nombreLargo(cambio.ejeQueCae).toLowerCase()} ha caído un punto o más.` : ""}
      </p>
    </aside>
  );
}

function Evolucion({ serie }: { serie: { dia: string; media: number }[] }) {
  const W = 300;
  const H = 70;
  const P = 8;
  const x = (i: number) => P + (i / Math.max(1, serie.length - 1)) * (W - P * 2);
  const y = (m: number) => P + (1 - Math.max(0, Math.min(10, m)) / 10) * (H - P * 2);
  const ultimo = serie[serie.length - 1];

  return (
    <div className="mt-5">
      <p className="text-[11px] uppercase tracking-[.2em] text-white/55">Evolución de la media</p>

      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-[70px] w-full" role="img" aria-label={serie.map((s) => `${diaCorto(s.dia)}: ${coma(s.media)}`).join(", ")}>
        <polyline
          points={serie.map((s, i) => `${x(i)},${y(s.media)}`).join(" ")}
          style={{ fill: "none", stroke: chipInk(bandFor(ultimo.media).tone), strokeWidth: 2.5, strokeLinejoin: "round", strokeLinecap: "round" }}
        />
        {serie.map((s, i) => (
          <circle key={`${s.dia}-${i}`} cx={x(i)} cy={y(s.media)} r={3.5} style={{ fill: bandFor(s.media).tone }} />
        ))}
      </svg>

      <div className="flex justify-between text-[11px] tabular-nums text-white/55">
        <span>{diaCorto(serie[0].dia)}</span>
        <span>{diaCorto(ultimo.dia)}</span>
      </div>
    </div>
  );
}

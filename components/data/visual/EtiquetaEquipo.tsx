"use client";

/*
| ESCUDO, NOMBRE O LOS DOS EN TODOS LOS GRÁFICOS (30/11/2026)
|
| El analista: «mejora todos los visualizadores de la página poniendo los
| escudos o con nombres a elegir según quiera uno». Una sola preferencia para
| toda la web (se recuerda en este aparato y cambia a la vez en todos los
| gráficos abiertos):
|
| - «Ambos» (por defecto): escudo y nombre.
| - «Escudo»: sólo el escudo; el nombre queda en el título (ratón) y para el
|   lector de pantalla. Si un equipo no tiene escudo, sale su nombre: nunca un
|   hueco.
| - «Nombre»: sólo el texto, como antes.
|
| Piezas: `useModoEquipo` (la preferencia), `EtiquetaEquipo` (HTML),
| `EtiquetaEquipoSvg` (dentro de un <svg>), `SelectorModoEquipo` (el mando, en
| MarcoGrafico, InterruptorNombres o donde lo pida un gráfico) y
| `useEscudoDe` (el buscador de escudos, una petición por pestaña).
*/

import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Shield } from "lucide-react";

import { buscadorDeEscudos, traeEscudos, type Escudos } from "@/lib/data-analisis/escudos";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";

export type ModoEquipo = "ambos" | "escudo" | "nombre";

const CLAVE = "graficos:etiqueta-equipo";
const EVENTO = "graficos-etiqueta-equipo";
const VALIDOS: ModoEquipo[] = ["ambos", "escudo", "nombre"];

function lee(): ModoEquipo {
  try {
    const v = window.localStorage.getItem(CLAVE) as ModoEquipo | null;
    return v && VALIDOS.includes(v) ? v : "ambos";
  } catch {
    return "ambos";
  }
}

function suscribe(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener("storage", aviso);
  };
}

/** La preferencia de toda la web: escudo, nombre o los dos. */
export function useModoEquipo(): [ModoEquipo, (m: ModoEquipo) => void] {
  const modo = useSyncExternalStore(suscribe, lee, () => "ambos" as ModoEquipo);
  const pon = (m: ModoEquipo) => {
    try {
      window.localStorage.setItem(CLAVE, m);
    } catch {
      /* sin almacenamiento: dura lo que la página */
    }
    window.dispatchEvent(new Event(EVENTO));
  };
  return [modo, pon];
}

/** El buscador de escudos (nombre → url por el proxy, o null). Una petición por pestaña. */
export function useEscudoDe() {
  const [lista, setLista] = useState<Escudos>([]);
  useEffect(() => {
    let vivo = true;
    void traeEscudos().then((e) => {
      if (vivo) setLista(e);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return useMemo(() => buscadorDeEscudos(lista), [lista]);
}

/** El nombre sin el «Real», «C.D.»… de delante, para cuando el sitio aprieta. */
/* 14/12/2026 (jueces): también las siglas de detrás y las de Cataluña («Algeciras CF» → «Algeciras», «UE Sant Andreu» → «Sant Andreu»). */
export const nombreCorto = (nombre: string) =>
  nombre
    .replace(/^(Real|Club|C\.?D\.?|U\.?D\.?|U\.?E\.?|C\.?E\.?|S\.?D\.?|F\.?C\.?|C\.?F\.?|R\.?C\.?D\.?|S\.?S\.?|A\.?D\.?|C\.?P\.?)\s+/i, "")
    .replace(/\s+(C\.?F\.?|F\.?C\.?|S\.?A\.?D\.?)$/i, "")
    .trim() || nombre;

function Imagen({ src, lado, onFallo }: { src: string; lado: number; onFallo: () => void }) {
  /* eslint-disable-next-line @next/next/no-img-element -- escudo pequeño por el proxy del mismo origen (se exporta a PNG/PDF) */
  return <img src={src} alt="" width={lado} height={lado} loading="lazy" onError={onFallo} className="shrink-0 object-contain" style={{ width: lado, height: lado }} />;
}

/*
| ADÓNDE LLEVA UN EQUIPO (01/12/2026, navegación 2.ª ronda): un solo criterio,
| el de Scout de la liga y el histórico colectivo. Un rival de nuestro grupo
| va a su ficha de rival (Plantillas rivales, con el rival en curso en la
| dirección); el Castilla y los de fuera del grupo, a «Un equipo de un
| vistazo» de Data análisis.
*/
export type EnlaceEquipo = "grupo" | "fuera";

const ES_CASTILLA = /castilla/i;

/** La dirección del detalle de un equipo. `grupo` = es de nuestro grupo de liga. */
export function hrefEquipo(nombre: string, enlace: EnlaceEquipo): string {
  if (enlace === "grupo" && !ES_CASTILLA.test(nombre)) return conRivalEnUrl("/rivals", { equipo: nombre });
  return `/data-analisis?area=equipo&equipo=${encodeURIComponent(nombre)}`;
}

/** Lo que dice el título del enlace. */
export const tituloEnlaceEquipo = (nombre: string, enlace: EnlaceEquipo) =>
  enlace === "grupo" && !ES_CASTILLA.test(nombre) ? `${nombre} · abrir su ficha de rival` : `${nombre} · abrir sus datos de equipo`;

/**
 * Un equipo en un gráfico o una tabla, según la preferencia.
 * `escudo`: url ya resuelta; si no se pasa, se busca por el nombre (null = no tiene).
 */
export function EtiquetaEquipo({
  nombre,
  escudo,
  lado = 16,
  corto = false,
  color,
  className = "",
  textoClassName = "",
  modo: modoFijo,
  enlace,
}: {
  nombre: string;
  escudo?: string | null;
  lado?: number;
  /**
   * Opcional (01/12/2026): el equipo se vuelve un enlace a su detalle
   * (`hrefEquipo`). Sin él, una etiqueta quieta, como siempre.
   */
  enlace?: EnlaceEquipo;
  /** Quita el «Real», «C.D.»… del texto. */
  corto?: boolean;
  color?: string;
  className?: string;
  textoClassName?: string;
  /** Para forzar un modo en un sitio concreto (p. ej. una exportación). */
  modo?: ModoEquipo;
}) {
  const [preferido] = useModoEquipo();
  const modo = modoFijo ?? preferido;
  const buscado = useEscudoDe();
  const [roto, setRoto] = useState(false);
  const url = roto ? null : escudo === undefined ? buscado(nombre) : escudo;
  const texto = corto ? nombreCorto(nombre) : nombre;
  const conEscudo = modo !== "nombre" && Boolean(url);
  const conNombre = modo !== "escudo" || !url;
  const estilo: CSSProperties | undefined = color ? { color } : undefined;
  const dentro = (
    <>
      {conEscudo && url && <Imagen src={url} lado={lado} onFallo={() => setRoto(true)} />}
      {conNombre ? <span className={`min-w-0 truncate ${textoClassName}`}>{texto}</span> : <span className="sr-only">{nombre}</span>}
    </>
  );
  if (enlace)
    return (
      <Link
        href={hrefEquipo(nombre, enlace)}
        title={tituloEnlaceEquipo(nombre, enlace)}
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex min-w-0 items-center gap-1.5 underline-offset-2 transition hover:text-[#C8A96B] hover:underline ${className}`}
        style={estilo}
      >
        {dentro}
      </Link>
    );
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 ${className}`} title={nombre} style={estilo}>
      {dentro}
    </span>
  );
}

/**
 * Lo mismo dentro de un <svg>: el escudo y/o el texto anclados en (x, y).
 * `anchor` es el del texto: «end» pone el escudo a la derecha del nombre
 * (pegado al eje), «start» a la izquierda.
 */
export function EtiquetaEquipoSvg({
  x,
  y,
  nombre,
  escudo,
  anchor = "end",
  lado = 14,
  fontSize = 11,
  color,
  fontWeight,
  corto = false,
  modo: modoFijo,
}: {
  x: number;
  y: number;
  nombre: string;
  escudo?: string | null;
  anchor?: "start" | "middle" | "end";
  lado?: number;
  fontSize?: number;
  color?: string;
  fontWeight?: number | string;
  corto?: boolean;
  modo?: ModoEquipo;
}) {
  const [preferido] = useModoEquipo();
  const modo = modoFijo ?? preferido;
  const buscado = useEscudoDe();
  const url = escudo === undefined ? buscado(nombre) : escudo;
  const texto = corto ? nombreCorto(nombre) : nombre;
  const conEscudo = modo !== "nombre" && Boolean(url);
  const conNombre = modo !== "escudo" || !url;
  const hueco = 4;
  /* «end»: el escudo pegado al eje y el nombre a su izquierda; «start», al revés; «middle», el escudo encima del nombre. */
  const apilado = anchor === "middle" && conEscudo && conNombre;
  const ex = anchor === "end" ? x - lado : anchor === "start" ? x : x - lado / 2;
  const ey = apilado ? y - (lado + fontSize + 2) / 2 : y - lado / 2;
  const tx = conEscudo ? (anchor === "end" ? x - lado - hueco : anchor === "start" ? x + lado + hueco : x) : x;
  const ty = apilado ? ey + lado + 2 + fontSize / 2 : y;
  return (
    <g>
      <title>{nombre}</title>
      {conEscudo && url && <image href={url} x={ex} y={ey} width={lado} height={lado} preserveAspectRatio="xMidYMid meet" />}
      {conNombre && (
        <text x={tx} y={ty} textAnchor={anchor} dominantBaseline="middle" fontSize={fontSize} fontWeight={fontWeight} style={{ fill: color ?? "rgb(var(--rmcf-ink-rgb) / 0.75)" }}>
          {texto}
        </text>
      )}
    </g>
  );
}

const OPCIONES: { v: ModoEquipo; t: string; d: string }[] = [
  { v: "ambos", t: "Ambos", d: "Escudo y nombre" },
  { v: "escudo", t: "Escudo", d: "Sólo el escudo (el nombre, al pasar el ratón)" },
  { v: "nombre", t: "Nombre", d: "Sólo el nombre" },
];

/** El mando: Escudo · Nombre · Ambos. Vale para todos los gráficos a la vez. */
export function SelectorModoEquipo({ className = "" }: { className?: string }) {
  const [modo, pon] = useModoEquipo();
  return (
    <div role="group" aria-label="Cómo se ven los equipos" title="Cómo se ven los equipos en todos los gráficos (se recuerda en este aparato)" className={`inline-flex items-center gap-0.5 rounded-full border border-[rgb(var(--rmcf-ink-rgb)/0.10)] bg-white/[0.03] p-0.5 text-[12px] ${className}`} data-export-hide>
      <Shield className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-[rgb(var(--rmcf-ink-rgb)/0.45)]" aria-hidden />
      {OPCIONES.map((o) => (
        <button
          key={o.v}
          type="button"
          aria-pressed={modo === o.v}
          title={o.d}
          onClick={() => pon(o.v)}
          className={`min-h-[30px] rounded-full px-2.5 transition-colors ${modo === o.v ? "bg-white/15 font-semibold text-[rgb(var(--rmcf-ink-rgb))]" : "text-[rgb(var(--rmcf-ink-rgb)/0.60)] hover:text-[rgb(var(--rmcf-ink-rgb))]"}`}
        >
          {o.t}
        </button>
      ))}
    </div>
  );
}

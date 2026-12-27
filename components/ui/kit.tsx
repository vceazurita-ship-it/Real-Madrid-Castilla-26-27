"use client";

/*
|--------------------------------------------------------------------------
| KIT VISUAL DE LA PLATAFORMA (nació en el Condicional el 16/12/2026; común a
| toda la app desde el 17/12/2026, petición del analista: «debe ser denominador
| común para todas las secciones»). Reglas: docs/estilo-visual.md.
|--------------------------------------------------------------------------
|
| El analista: «mejora mucho más la claridad, el estilo, que sea muchísimo más
| visual, impactante y tecnológico y no tanto texto». Los jueces (revisión visual):
| «se lee como un informe, no como un panel: un titular de una línea con una cifra
| héroe y un gráfico por bloque; todo lo demás, en un ⓘ».
|
| LA REGLA (todas las pantallas la cumplen):
|   · Cada bloque = <Bloque titulo cifra? info?> + UNA frase de conclusión (≤ 15
|     palabras) + el gráfico. Reglas, bases, definiciones y notas → `info` (el ⓘ).
|   · Cifras protagonistas con <Heroe>: etiqueta en versalitas, número tabular
|     grande (Geist Mono), cambio en NEUTRO para la carga (más no es mejor; el color
|     sólo donde más es claramente mejor o peor) y micrográfico de la temporada.
|   · Decisiones con <Pastilla> (punto de color + texto en tinta: se lee en los dos
|     temas; nunca texto de color sobre fondo claro).
|   · Filtros con <Segmentos>, un solo estilo en toda el área.
|   · Nada de párrafos de pie: ≤ 3 frases visibles por pantalla de escritorio.
*/

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

import { tinta } from "@/components/data/graficas";

export const ORO_CP = "#C8A96B";
/** Los cuatro estados del área (semáforo del lunes, comprobaciones…). Siempre con texto o icono al lado. */
export const ESTADO = {
  alto: "#E8772E",
  medio: "#E5B23A",
  bien: "#1B9E77",
  bajo: "#4F8FE8",
  mal: "#D9534F",
  neutro: "#8A94A3",
} as const;
export type ClaveEstado = keyof typeof ESTADO;

/* ------------------------------------------------------------------ */
/*  ⓘ: la explicación, fuera del flujo                                 */
/* ------------------------------------------------------------------ */

/** Un ⓘ que abre la explicación al pasar el ratón, al enfocar o al tocar (móvil). Esc o tocar fuera, cierra. */
export function InfoTip({ children, etiqueta = "Cómo se lee", lado = "abajo" }: { children: ReactNode; etiqueta?: string; lado?: "abajo" | "arriba" }) {
  const [abierto, setAbierto] = useState(false);
  /* Dónde cae el globo: centrado, o pegado al lado del icono si no cabe (móvil, iconos en el borde). */
  const [alinea, setAlinea] = useState<"centro" | "izq" | "der">("centro");
  const ref = useRef<HTMLSpanElement>(null);
  /* Cuándo se abrió: en el móvil el toque trae hover y foco emulados justo antes del clic, que si no lo cerraría al instante. */
  const abiertoEn = useRef(0);
  const id = useId();
  const abre = () => {
    if (!abierto) abiertoEn.current = performance.now();
    const r = ref.current?.getBoundingClientRect();
    if (r) {
      const medio = Math.min(340, window.innerWidth * 0.8) / 2;
      const cx = r.left + r.width / 2;
      setAlinea(cx - medio < 8 ? "izq" : cx + medio > window.innerWidth - 8 ? "der" : "centro");
    }
    setAbierto(true);
  };
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", esc);
    };
  }, [abierto]);
  return (
    <span ref={ref} className="relative inline-flex align-middle" onMouseEnter={abre} onMouseLeave={() => setAbierto(false)}>
      <button
        type="button"
        aria-label={etiqueta}
        aria-expanded={abierto}
        aria-describedby={abierto ? id : undefined}
        onClick={() => (abierto ? performance.now() - abiertoEn.current > 400 && setAbierto(false) : abre())}
        onFocus={abre}
        onBlur={() => setAbierto(false)}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-white/45 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]"
      >
        <Info size={14} />
      </button>
      {abierto && (
        <span
          id={id}
          role="tooltip"
          className={`absolute z-50 w-[min(340px,80vw)] rounded-xl ${alinea === "izq" ? "left-0" : alinea === "der" ? "right-0" : "left-1/2 -translate-x-1/2"} border border-white/15 bg-[#121820] p-3 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-white/80 shadow-2xl ${lado === "abajo" ? "top-7" : "bottom-7"}`}
        >
          {children}
        </span>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Bloque: titular de una línea, ⓘ y el gráfico                       */
/* ------------------------------------------------------------------ */

export function Bloque({ titulo, frase, info, accion, children, id, className = "" }: { titulo: string; frase?: ReactNode; info?: ReactNode; accion?: ReactNode; children: ReactNode; id?: string; className?: string }) {
  return (
    <section id={id} className={`min-w-0 scroll-mt-28 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{titulo}</h3>
        {info && <InfoTip etiqueta={`Cómo se lee: ${titulo}`}>{info}</InfoTip>}
        {accion && <div className="ml-auto flex items-center gap-2">{accion}</div>}
      </div>
      {frase && <p className="mt-1.5 text-base font-semibold leading-snug text-white sm:text-lg">{frase}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  Héroe: una cifra grande con su cambio y la temporada               */
/* ------------------------------------------------------------------ */

export type PuntoMini = { v: number | null; actual?: boolean; color?: string; titulo?: string };

/** Micrográfico de barras de la temporada: la jornada abierta en oro, raya en la media. Sin ejes: es un gesto, no un gráfico de lectura. */
export function Micro({ serie, media, alto = 30, ancho = 120, etiqueta }: { serie: PuntoMini[]; media?: number | null; alto?: number; ancho?: number; etiqueta?: string }) {
  const vs = serie.map((s) => s.v).filter((v): v is number => v != null && Number.isFinite(v));
  if (vs.length < 2) return null;
  const max = Math.max(...vs, media ?? -Infinity);
  const min = Math.min(0, ...vs);
  const span = max - min || 1;
  const w = ancho / serie.length;
  const y = (v: number) => alto - ((v - min) / span) * (alto - 2);
  return (
    <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} className="block max-w-full" role="img" aria-label={etiqueta ?? "La temporada, partido a partido"}>
      {/* 27/12/2026 (/match-plans): un 0 con color propio (una derrota) se pinta como un tope de 3 px, para que no parezca que falta la barra. */}
      {/* 16/12/2026 (3.ª vuelta, análisis: «en “Sin vs con” las barras negativas no se entienden»): con valores negativos, cada barra sale de la raya del cero (hacia abajo, las negativas). */}
      {min < 0 && <line x1={0} x2={ancho} y1={y(0)} y2={y(0)} stroke={tinta(0.35)} strokeWidth={1} />}
      {serie.map((s, i) =>
        s.v == null ? null : (
          <rect key={i} x={i * w + 1} y={min < 0 ? Math.min(y(s.v), y(0)) : s.v === 0 && s.color ? alto - 3 : y(s.v)} width={Math.max(1.5, w - 2)} height={min < 0 ? Math.max(1, Math.abs(y(0) - y(s.v))) : s.v === 0 && s.color ? 3 : alto - y(s.v)} rx={1} fill={s.color ?? (s.actual ? ORO_CP : tinta(0.22))}>
            {s.titulo && <title>{s.titulo}</title>}
          </rect>
        ),
      )}
      {media != null && <line x1={0} x2={ancho} y1={y(media)} y2={y(media)} stroke={tinta(0.6)} strokeWidth={1} strokeDasharray="3 2" />}
    </svg>
  );
}

/** Cambio frente a la referencia, en una pastilla. `sentido` null = carga (neutro); "mas"/"menos" = colorea bueno/malo. */
/** `decimales` (27/12/2026, /game-model): 1 para «−7,3 pt»; por defecto, entero. */
export function Delta({ pct, puntos, sentido = null, sufijo, decimales = 0 }: { pct?: number | null; puntos?: number | null; sentido?: "mas" | "menos" | null; sufijo?: string; decimales?: number }) {
  const v = pct ?? puntos;
  if (v == null || !Number.isFinite(v)) return null;
  const f = 10 ** decimales;
  const r = Math.round(v * f) / f;
  const bueno = sentido && r !== 0 ? (sentido === "mas" ? r > 0 : r < 0) : null;
  const color = bueno == null ? tinta(0.7) : bueno ? ESTADO.bien : ESTADO.alto;
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-white/85">
      <span style={{ color }} aria-hidden>
        {r > 0 ? "▲" : r < 0 ? "▼" : "="}
      </span>
      {r > 0 ? "+" : r < 0 ? "−" : ""}
      {Math.abs(r).toLocaleString("es-ES", { minimumFractionDigits: decimales, maximumFractionDigits: decimales })}
      {pct != null ? " %" : " pt"}
      {sufijo ? <span className="font-sans font-normal text-white/55">{sufijo}</span> : null}
    </span>
  );
}

export function Heroe({
  etiqueta,
  valor,
  unidad,
  delta,
  serie,
  media,
  info,
  pie,
  grande = false,
}: {
  etiqueta: string;
  valor: ReactNode;
  unidad?: string;
  delta?: ReactNode;
  serie?: PuntoMini[];
  media?: number | null;
  info?: ReactNode;
  /** Una línea corta, como mucho («de 93 a 122 en la temporada»). */
  pie?: ReactNode;
  grande?: boolean;
}) {
  return (
    <div className="relative flex min-w-0 flex-col gap-1.5 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4">
      <div className="flex items-start gap-1">
        <span className="line-clamp-2 min-w-0 break-words font-mono text-[10px] font-bold uppercase leading-tight tracking-[0.08em] text-white/50 sm:tracking-[0.2em]">{etiqueta}</span>
        {info && <InfoTip etiqueta={`Cómo se lee: ${etiqueta}`}>{info}</InfoTip>}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={`font-mono font-bold leading-none tabular-nums tracking-tight text-white ${grande ? "text-5xl sm:text-6xl" : "text-4xl sm:text-[44px]"}`}>{valor}</span>
        {unidad && <span className="font-mono text-sm text-white/55">{unidad}</span>}
      </div>
      {delta && <div className="flex flex-wrap items-center gap-1.5">{delta}</div>}
      {serie && serie.length > 1 && (
        <div className="mt-auto pt-1">
          <Micro serie={serie} media={media} ancho={160} />
        </div>
      )}
      {pie && <p className="line-clamp-2 break-words text-[11px] leading-snug text-white/50">{pie}</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Anillo, pastilla, segmentos y barra con banda                      */
/* ------------------------------------------------------------------ */

/** Anillo de progreso con la cifra dentro. `pct` de 0 a 100 (se recorta); `max` para marcas por encima del 100. */
export function Anillo({ pct, color, dentro, tam = 72, grosor = 7, etiqueta }: { pct: number; color: string; dentro: ReactNode; tam?: number; grosor?: number; etiqueta: string }) {
  const r = (tam - grosor) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative shrink-0" style={{ width: tam, height: tam }} role="img" aria-label={etiqueta}>
      <svg width={tam} height={tam} viewBox={`0 0 ${tam} ${tam}`} className="-rotate-90">
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={tinta(0.1)} strokeWidth={grosor} />
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={color} strokeWidth={grosor} strokeLinecap="round" strokeDasharray={`${(p / 100) * c} ${c}`} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold tabular-nums text-white">{dentro}</div>
    </div>
  );
}

/** Pastilla de estado o decisión: punto de color + texto en tinta (legible en los dos temas). */
export function Pastilla({ color, children, titulo, fuerte = false }: { color: string; children: ReactNode; titulo?: string; fuerte?: boolean }) {
  return (
    <span
      title={titulo}
      className={`inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${fuerte ? "text-white" : "text-white/85"}`}
      style={{ borderColor: `${color}66`, background: `${color}1F` }}
    >
      <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Selector segmentado: el único estilo de filtro del área. */
export function Segmentos<T extends string>({ valor, onCambia, opciones, etiqueta, pequeño = false }: { valor: T; onCambia: (v: T) => void; opciones: { k: T; t: ReactNode; n?: number; off?: boolean }[]; etiqueta: string; pequeño?: boolean }) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className="inline-flex max-w-full overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-0.5 [scrollbar-width:none]">
      {opciones.map((o) => {
        const on = valor === o.k;
        return (
          <button
            key={o.k}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={o.off}
            onClick={() => onCambia(o.k)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] font-medium transition-colors disabled:opacity-35 ${pequeño ? "min-h-[30px] px-2.5 text-[11px]" : "min-h-[34px] px-3 text-xs"} ${on ? "bg-[#C8A96B]/20 text-white shadow-[inset_0_0_0_1px_rgba(200,169,107,0.55)]" : "text-white/60 hover:text-white"}`}
          >
            {o.t}
            {o.n != null && <span className="font-mono text-[10px] tabular-nums text-white/45">{o.n}</span>}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Barra de % frente a su referencia (100 %), con la banda «en su nivel» sombreada.
 * La escala va de 0 a `tope` % (por defecto 200): lo que pasa del tope se marca con una flecha.
 */
/** `raya` (27/12/2026, /identidad-posicional): color de la raya de referencia (100); con él va a 2 px, visible en modo día. */
export function BarraBanda({ pct, color, bajo = 80, alto = 120, tope = 200, alto_px = 8, titulo, raya }: { pct: number | null; color: string; bajo?: number; alto?: number; tope?: number; alto_px?: number; titulo?: string; raya?: string }) {
  if (pct == null) return <div className="h-2" />;
  const x = (v: number) => `${(Math.min(v, tope) / tope) * 100}%`;
  return (
    <div className="relative w-full rounded-full bg-white/[0.06]" style={{ height: alto_px }} title={titulo}>
      <div className="absolute inset-y-0 rounded-full bg-white/[0.08]" style={{ left: x(bajo), width: `calc(${x(alto)} - ${x(bajo)})` }} />
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: x(pct), background: color }} />
      {raya ? (
        <div className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full" style={{ left: x(100), background: raya }} />
      ) : (
        <div className="absolute -inset-y-0.5 w-px bg-white/60" style={{ left: x(100) }} />
      )}
      {pct > tope && <span className="absolute -right-1 -top-1 text-[10px] leading-none text-white/70">›</span>}
    </div>
  );
}

/** Fondo de una celda de mapa de calor por % frente a su referencia (diverge en 100). Texto siempre en tinta. */
export function fondoCalor(pct: number | null, { bajo = 80, alto = 120 } = {}) {
  if (pct == null) return undefined;
  if (pct > alto) return `${ESTADO.alto}${pct > 150 ? "55" : "33"}`;
  if (pct < bajo) return `${ESTADO.bajo}${pct < 60 ? "55" : "33"}`;
  return `${ESTADO.bien}22`;
}

/* ------------------------------------------------------------------ */
/*  Desplegable: un botón (icono o «Ir a ▾») que abre un menú          */
/*  (añadido 16/12/2026, cabecera común: «Ir a ▾» y ↻)                  */
/* ------------------------------------------------------------------ */

/** Botón que abre un panel flotante (menú de enlaces o acciones). Esc, tocar fuera o elegir, cierra. `children` recibe `cierra`. */
export function Desplegable({ boton, etiqueta, children, lado = "derecha", ancho = 280, className = "" }: { boton: ReactNode; etiqueta: string; children: (cierra: () => void) => ReactNode; lado?: "derecha" | "izquierda"; ancho?: number; className?: string }) {
  /* El panel va en position:fixed, colocado junto al botón (17/12/2026): dentro de una tabla
     con desplazamiento (ranking de Valoraciones, listas) un panel absoluto quedaba recortado.
     Se cierra al desplazar la página o cambiar el tamaño, que lo dejarían descolocado. */
  const [sitio, setSitio] = useState<{ top?: number; bottom?: number; left?: number; right?: number } | null>(null);
  const abierto = sitio != null;
  const ref = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const setAbierto = (v: boolean) => {
    if (!v) return setSitio(null);
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    const arriba = window.innerHeight - r.bottom < 260 && r.top > window.innerHeight - r.bottom;
    const ancho_ = Math.min(ancho, window.innerWidth - 24);
    const v_ = arriba ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 };
    setSitio(lado === "derecha" ? { ...v_, right: Math.max(12, window.innerWidth - r.right) } : { ...v_, left: Math.min(Math.max(12, r.left), window.innerWidth - ancho_ - 12) });
  };
  useEffect(() => {
    if (!abierto) return;
    const cierra = () => setSitio(null);
    const fuera = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !panel.current?.contains(t)) cierra();
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") cierra();
    };
    const desplaza = (e: Event) => {
      if (panel.current && e.target instanceof Node && panel.current.contains(e.target)) return;
      cierra();
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", desplaza, true);
    window.addEventListener("resize", cierra);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", desplaza, true);
      window.removeEventListener("resize", cierra);
    };
  }, [abierto]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={etiqueta}
        title={etiqueta}
        aria-expanded={abierto}
        aria-haspopup="menu"
        onClick={() => setAbierto(!abierto)}
        className={`inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-xs font-semibold text-white/80 transition hover:bg-white/[0.07] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B] ${abierto ? "border-[#C8A96B]/60" : ""} ${className}`}
      >
        {boton}
      </button>
      {abierto &&
        /* Al body: una barra con backdrop-blur o transform haría de marco del position:fixed. */
        createPortal(
        <div ref={panel} role="menu" style={{ width: `min(${ancho}px, calc(100vw - 24px))`, ...sitio, maxHeight: "min(70vh, 520px)" }} className="fixed z-[70] overflow-y-auto rounded-xl border border-white/15 bg-[#121820] p-1.5 text-sm shadow-2xl">
          {children(() => setSitio(null))}
        </div>,
          document.body,
        )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Fila que se desliza con fundido en los bordes                      */
/*  (añadido 16/12/2026, segunda vuelta visual: chips de jornadas que  */
/*  se cortaban en el borde derecho sin aviso)                         */
/* ------------------------------------------------------------------ */

/** Una fila horizontal que se desliza; el borde por el que queda contenido se funde (máscara: vale en los dos temas). */
export function FilaConFundido({ children, etiqueta, className = "" }: { children: ReactNode; etiqueta: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [lados, setLados] = useState({ izq: false, der: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mide = () => {
      const izq = el.scrollLeft > 2;
      const der = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setLados((s) => (s.izq === izq && s.der === der ? s : { izq, der }));
    };
    mide();
    el.addEventListener("scroll", mide, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(mide);
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", mide);
      ro?.disconnect();
    };
  }, []);
  const mascara = `linear-gradient(to right, ${lados.izq ? "transparent 0, #000 28px" : "#000 0"}, ${lados.der ? "#000 calc(100% - 40px), transparent 100%" : "#000 100%"})`;
  return (
    <div ref={ref} role="group" aria-label={etiqueta} className={`flex min-w-0 max-w-full gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none] ${className}`} style={{ maskImage: mascara, WebkitMaskImage: mascara }}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Mapa de calor suave (17/12/2026, el analista: «quedan mejor tipo   */
/*  mapa de calor y no como pixelado»)                                 */
/* ------------------------------------------------------------------ */

/**
 * Envuelve, dentro de un <svg>, las celdas de un mapa de calor por rejilla (rects con
 * su opacidad o color) y las difumina con un filtro gaussiano recortado al rectángulo
 * del campo: misma información, sin cuadros. `celda` = lado de la celda en unidades del
 * viewBox (el desenfoque es ~0,7 celdas). Las líneas del campo van FUERA, encima.
 */
export function CalorSuave({ x = 0, y = 0, ancho, alto, celda, children, fuerza = 0.7 }: { x?: number; y?: number; ancho: number; alto: number; celda: number; children: ReactNode; fuerza?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <>
      <defs>
        <clipPath id={`cs-c-${id}`}>
          <rect x={x} y={y} width={ancho} height={alto} rx={4} />
        </clipPath>
        <filter id={`cs-f-${id}`} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation={Math.max(1, celda * fuerza)} />
        </filter>
      </defs>
      <g clipPath={`url(#cs-c-${id})`}>
        <g filter={`url(#cs-f-${id})`}>{children}</g>
      </g>
    </>
  );
}

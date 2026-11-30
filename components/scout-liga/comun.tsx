"use client";

/*
|--------------------------------------------------------------------------
| SCOUT DE LA LIGA · LO COMÚN DE LAS DOS PANTALLAS (29/11/2026)
|--------------------------------------------------------------------------
|
| Los datos (una descarga por pestaña, compartida por /scout-liga y
| /scout-liga-equipos), el marco, la tira que salta de una a otra, el sello de
| la fuente, el percentil pintado y el radar. Colores: los de DATA
| (`components/data/graficas`): verde/naranja validados para daltonismo, oro
| para el Castilla, tinta del tema para el resto; nada fijo que se pierda en
| modo día.
*/

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Shield, UsersRound } from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { ORO, colorPercentil, tinta, useEscudos } from "@/components/data/graficas";
import { useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { DOCS_OPTA, traeOpta, type TablaOpta } from "@/lib/opta";
import type { FilaJugador, FilaPartido } from "@/lib/data-analisis/leer";
import { montaScout, type CrudoScout, type Scout } from "@/lib/scout-liga/monta";
import type { Fuente } from "@/lib/scout-liga/jugadores";

/* ------------------------------------------------------------------ */
/*  DATOS                                                              */
/* ------------------------------------------------------------------ */

type RespuestaWy = { ok?: boolean; jugadores?: FilaJugador[]; partidos?: FilaPartido[]; leidoEn?: string };

let enVuelo: Promise<CrudoScout> | null = null;

/** Una sola descarga por pestaña: las dos pantallas la comparten al saltar de una a otra. */
function traeCrudo(): Promise<CrudoScout> {
  enVuelo ??= Promise.all([
    fetch("/api/data-analisis?scout=1")
      .then((r) => (r.ok ? (r.json() as Promise<RespuestaWy>) : null))
      .catch(() => null),
    traeOpta<TablaOpta>(DOCS_OPTA.jugadores),
    traeOpta<TablaOpta>(DOCS_OPTA.equipos),
    traeOpta<TablaOpta>(DOCS_OPTA.partidos),
  ])
    .then(([wy, opJugadores, opEquipos, opPartidos]) => {
      const conWy = wy?.jugadores?.length ? { jugadores: wy.jugadores, partidos: wy.partidos ?? [], leidoEn: wy.leidoEn } : null;
      if (!conWy && !opJugadores) throw new Error("sin datos");
      return { wy: conWy, opJugadores, opEquipos, opPartidos };
    })
    .catch((e) => {
      enVuelo = null;
      throw e;
    });
  return enVuelo;
}

export function useScout() {
  const [crudo, setCrudo] = useState<CrudoScout | null>(null);
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    traeCrudo()
      .then((c) => {
        if (!vivo) return;
        setCrudo(c);
        setFallo(false);
      })
      .catch(() => {
        if (vivo) setFallo(true);
      });
    return () => {
      vivo = false;
    };
  }, [intento]);

  const scout = useMemo<Scout | null>(() => (crudo ? montaScout(crudo) : null), [crudo]);

  return { scout, fallo, reintenta: () => setIntento((n) => n + 1) };
}

/* ------------------------------------------------------------------ */
/*  MARCO Y NAVEGACIÓN                                                 */
/* ------------------------------------------------------------------ */

export function Marco({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        {/* 29/11/2026: en el móvil nada ensancha la página (la fila de avisos y la cinta de secciones se deslizan por dentro). */}
        <section className="flex min-w-0 flex-1 flex-col overflow-x-clip">
          <Topbar />
          <div className="min-w-0 overflow-x-clip px-4 py-6 sm:px-6 lg:px-10">{children}</div>
        </section>
      </div>
    </main>
  );
}

/** La tira que une las dos secciones. */
export function NavScout({ actual }: { actual: "jugadores" | "equipos" }) {
  const item = (clave: "jugadores" | "equipos", href: string, texto: string, Icono: typeof UsersRound) => {
    const activo = clave === actual;
    return (
      <Link
        href={href}
        aria-current={activo ? "page" : undefined}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${activo ? "bg-[#C8A96B] text-black" : "text-white/60 hover:bg-white/[0.06] hover:text-white"}`}
      >
        <Icono size={13} aria-hidden />
        {texto}
      </Link>
    );
  };
  return (
    <nav aria-label="Secciones del scout de la liga" className="inline-flex shrink-0 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
      {item("jugadores", "/scout-liga", "Jugadores", UsersRound)}
      {item("equipos", "/scout-liga-equipos", "Equipos", Shield)}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/*  PIEZAS                                                             */
/* ------------------------------------------------------------------ */

/**
 * El ancho de un contenedor para los gráficos SVG (30/11/2026). Antes, sólo
 * con ResizeObserver en un efecto: en las capturas (pestaña sin pintar) el
 * observador no llegaba a avisar y el «Mapa de estilos» se quedaba en 0 de
 * ancho, sin gráfico. Ahora se mide al montar (ref de función) y el
 * observador sólo sigue los cambios; el gráfico, además, se dibuja con un
 * ancho de reserva si aún no hay medida.
 */
export function useAncho() {
  const [ancho, setAncho] = useState(0);
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    setAncho(Math.round(el.getBoundingClientRect().width));
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, ancho] as const;
}

/** «menos es mejor», junto a una métrica cuyo percentil va invertido. */
export function MenosEsMejor() {
  return (
    <span className="shrink-0 text-[10px] text-white/45" title="Menos es mejor: el percentil ya está invertido (P90 = de los que menos)">
      (menos es mejor)
    </span>
  );
}

const PUNTO_FUENTE: Record<Fuente, string> = { wyscout: "#8B7CF6", opta: "#14B8A6" };

/** El sello de la fuente: «WY» (Wyscout) u «Opta». El punto ayuda; manda el texto. */
export function SelloFuente({ fuente }: { fuente: Fuente }) {
  return (
    <span
      title={fuente === "wyscout" ? "Dato de Wyscout" : "Dato de Opta"}
      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-white/70"
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: PUNTO_FUENTE[fuente] }} />
      {fuente === "wyscout" ? "WY" : "Opta"}
    </span>
  );
}

const mezcla = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/** Un percentil escrito y pintado (el color nunca va solo). */
export function ChipP({ p, grande = false }: { p: number; grande?: boolean }) {
  const color = colorPercentil(p);
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-md font-bold tabular-nums ${grande ? "px-2 py-0.5 text-sm" : "px-1.5 py-0.5 text-[11px]"}`}
      style={{ background: mezcla(color, 20), color }}
    >
      P{p}
    </span>
  );
}

/** El índice en un anillo (0-100). */
export function Anillo({ valor, tam = 46, rotulo }: { valor: number; tam?: number; rotulo?: string }) {
  const r = tam / 2 - 4;
  const c = 2 * Math.PI * r;
  const color = colorPercentil(valor);
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: tam, height: tam }} title={rotulo}>
      <svg width={tam} height={tam} viewBox={`0 0 ${tam} ${tam}`} aria-hidden className="-rotate-90">
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" strokeWidth={4} style={{ stroke: tinta(0.12) }} />
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" strokeWidth={4} strokeLinecap="round" strokeDasharray={`${(c * valor) / 100} ${c}`} style={{ stroke: color }} />
      </svg>
      <span className="absolute text-[13px] font-bold tabular-nums text-white">{valor}</span>
    </span>
  );
}

/** Barra horizontal 0-100 con su número. */
export function BarraNota({ valor, color }: { valor: number; color?: string }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span className="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full" style={{ background: tinta(0.08) }}>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(2, valor)}%`, background: color ?? colorPercentil(valor) }} />
        <span aria-hidden className="absolute inset-y-0 left-1/2 w-px" style={{ background: tinta(0.25) }} />
      </span>
      <span className="w-7 shrink-0 text-right text-[11px] font-semibold tabular-nums text-white/75">{valor}</span>
    </span>
  );
}

/**
 * El escudo de un equipo (o nada, si no hay). Respeta la preferencia
 * Escudo · Nombre · Ambos (30/11/2026): en «Nombre» no se pinta. Donde va
 * pegado al nombre del equipo, mejor `EtiquetaEquipo`, que además lo quita en
 * «Escudo».
 */
export function Escudo({ equipo, tam = 18 }: { equipo: string; tam?: number }) {
  const escudoDe = useEscudos();
  const [modo] = useModoEquipo();
  const url = escudoDe(equipo);
  if (!url || modo === "nombre") return null;
  /* eslint-disable-next-line @next/next/no-img-element -- escudos por el proxy del mismo origen, como en DATA */
  return <img src={url} alt="" width={tam} height={tam} className="shrink-0 object-contain" style={{ width: tam, height: tam }} />;
}

/** Radar pequeño: un eje por métrica, 0-100 (el percentil). */
export function Radar({ ejes, tam = 220, color = ORO }: { ejes: { nombre: string; valor: number; fuente?: Fuente }[]; tam?: number; color?: string }) {
  if (ejes.length < 3) return null;
  const margen = 120;
  const total = tam + margen * 2;
  const c = total / 2;
  const r = tam / 2;
  const punto = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / ejes.length;
    return [c + Math.cos(a) * r * (v / 100), c + Math.sin(a) * r * (v / 100)] as const;
  };
  const poligono = ejes.map((e, i) => punto(i, Math.max(4, e.valor)).join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${total} ${total}`} className="mx-auto block h-auto w-full max-w-[420px]" role="img" aria-label={`Radar: ${ejes.map((e) => `${e.nombre} P${e.valor}`).join(", ")}`}>
      {[25, 50, 75, 100].map((g) => (
        <polygon key={g} points={ejes.map((_, i) => punto(i, g).join(",")).join(" ")} fill="none" strokeWidth={g === 50 ? 1.2 : 0.8} strokeDasharray={g === 50 ? "3 3" : undefined} style={{ stroke: tinta(g === 50 ? 0.3 : 0.12) }} />
      ))}
      {ejes.map((_, i) => {
        const [x, y] = punto(i, 100);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} strokeWidth={0.6} style={{ stroke: tinta(0.12) }} />;
      })}
      <polygon points={poligono} strokeWidth={2} style={{ fill: mezcla(color, 28), stroke: color }} />
      {ejes.map((e, i) => {
        const [x, y] = punto(i, Math.max(4, e.valor));
        return <circle key={`p${i}`} cx={x} cy={y} r={3} style={{ fill: colorPercentil(e.valor) }} />;
      })}
      {ejes.map((e, i) => {
        const [x, y] = punto(i, 118);
        const ancla = Math.abs(x - c) < 8 ? "middle" : x > c ? "start" : "end";
        const corto = e.nombre.length > 17 ? `${e.nombre.slice(0, 16)}…` : e.nombre;
        return (
          <text key={`t${i}`} x={x} y={y} textAnchor={ancla} dominantBaseline="middle" fontSize={13} style={{ fill: tinta(0.7) }}>
            {corto}
            <tspan fontWeight={700} dx={4} style={{ fill: colorPercentil(e.valor) }}>
              {e.valor}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}

/** «28 nov», para los sellos de hasta cuándo llega cada fuente. */
export const fechaCorta = (iso: string) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : "");

/** Una cifra grande de la franja de arriba. */
export function Cifra({ valor, texto }: { valor: ReactNode; texto: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
      <p className="text-xl font-bold tabular-nums text-white sm:text-2xl">{valor}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-white/50">{texto}</p>
    </div>
  );
}

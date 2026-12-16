"use client";

/*
|--------------------------------------------------------------------------
| PARTIDOS: COMPARAR LOS PARTIDOS DE LA TEMPORADA (16/12/2026)
|--------------------------------------------------------------------------
|
| El analista: «crea una subsección de comparación de partidos super completa y
| clara dentro del área de condicional».
|
| Cinco bloques, de lo general a lo concreto:
|   1. La temporada, jornada a jornada: una métrica (a elegir) en cada partido,
|      con el resultado en el color del punto, la media y el partido abierto.
|   2. La tabla: todos los partidos con sus cifras, ordenable por cualquier
|      columna, cada cifra marcada si se separa de la media (▲/▼) y con casilla
|      para llevarlo al cara a cara.
|   3. Cara a cara: de 2 a 4 partidos, métrica a métrica con barras, sus fases del
|      juego y lo que más los separa, dicho en una frase.
|   4. Según el resultado y el campo: la media de ganados, empatados y perdidos, y
|      de casa y fuera, frente a la de todos.
|   5. De dónde sale cada cifra.
|
| Datos: SÓLO el índice (condicional:indice, fila.comparativa, ≈1,5 KB por
| partido, lib/condicional-partidos.ts): nada de bajar los partidos enteros.
| Población: jugadores de campo con GPS fiable; por minuto = metros totales entre
| minutos totales. La media de la temporada es la media de los partidos (cada
| partido pesa lo mismo). Con menos de 3 partidos en un grupo, «tendencia».
*/

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";

import { MEJOR, PEOR, tinta } from "@/components/data/graficas";
import { hrefVista } from "@/components/condicional/utiles";
import { fmt as fmtLib, type FilaIndice, type PartidoCondicional } from "@/lib/condicional";
import type { ResumenComparativa } from "@/lib/condicional-partidos";

const fmt = (n: number | null | undefined, dec = 0) => (n == null || !Number.isFinite(n) ? "—" : fmtLib(n, dec));
const ORO = "#C8A96B";
/* Los partidos del cara a cara, en orden fijo (el primero, oro: el partido abierto). */
const SERIE = [ORO, "#4F8FE8", "#9B7FE6", "#3FB8AF"];
const MIN_GRUPO = 3;
/* Se marca ▲/▼ en la tabla si la cifra se separa de la media más de esto (en %). */
const UMBRAL_MARCA = 6;

type Fila = FilaIndice & { comparativa?: ResumenComparativa };
type Partido = { f: Fila; c: ResumenComparativa; res: "G" | "E" | "P" | null; casa: boolean | null };

/* ------------------------------------------------------------------ */
/*  LAS MÉTRICAS                                                       */
/* ------------------------------------------------------------------ */

type Grupo = "Ritmo" | "Partes" | "El juego" | "Momentos" | "Presión" | "Acciones" | "Catapult" | "Opta";
type Metrica = {
  k: string;
  t: string;
  largo: string;
  u: string;
  dec: number;
  grupo: Grupo;
  /** "mas": más es mejor · "menos": menos es mejor · null: depende del partido (no se colorea como bueno o malo). */
  sentido: "mas" | "menos" | null;
  val: (x: Partido) => number | null;
  /** Va en la tabla (las demás, sólo en el gráfico y en el cara a cara). */
  tabla?: boolean;
};
const pctDe = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? Math.round((a / b) * 100) : null);
const sinCon = (c: ResumenComparativa) => {
  const s = c.momentos.sinBalon?.mMin;
  const k = c.momentos.conBalon?.mMin;
  return s != null && k ? Math.round(((s - k) / k) * 100) : null;
};
const caida2 = (c: ResumenComparativa) => (c.partes[1] && c.partes[2] && c.partes[1].mMin ? Math.round(((c.partes[2].mMin - c.partes[1].mMin) / c.partes[1].mMin) * 100) : null);

const METRICAS: Metrica[] = [
  { k: "mMin", t: "Metros/min", largo: "Metros por minuto y jugador de campo", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.mMin, tabla: true },
  { k: "hsrMin", t: "HSR/min", largo: "HSR: metros por minuto a más de 19,8 km/h", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.hsrMin, tabla: true },
  { k: "hmldMin", t: "HMLD/min", largo: "HMLD: metros por minuto con potencia metabólica de más de 25,5 W/kg", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.hmldMin, tabla: true },
  { k: "explMin", t: "Explosiva/min", largo: "Distancia explosiva: HMLD por debajo de 19,8 km/h (arrancar, cambiar de ritmo)", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.explMin },
  { k: "sprints90", t: "Sprints/90′", largo: "Sprints (más de 25,2 km/h 1 s o más) por jugador cada 90′", u: "", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.sprints90, tabla: true },
  { k: "accdec", t: "Acel.+fren./10′", largo: "Aceleraciones y frenadas de más de 3 m/s² por jugador cada 10′", u: "", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.acc10 + x.c.dec10, tabla: true },
  { k: "pico5", t: "Pico 5′", largo: "Los 5 minutos de más ritmo del equipo (m/min por jugador)", u: "m/min", dec: 0, grupo: "Ritmo", sentido: null, val: (x) => x.c.pico5?.mMin ?? null, tabla: true },
  { k: "vmax", t: "Punta", largo: "La velocidad más alta del partido (el más rápido)", u: "km/h", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.vmax },
  { k: "p1", t: "1.ª parte", largo: "Metros por minuto y jugador en la 1.ª parte", u: "m/min", dec: 0, grupo: "Partes", sentido: null, val: (x) => x.c.partes[1]?.mMin ?? null },
  { k: "p2", t: "2.ª parte", largo: "Metros por minuto y jugador en la 2.ª parte", u: "m/min", dec: 0, grupo: "Partes", sentido: null, val: (x) => x.c.partes[2]?.mMin ?? null },
  { k: "caida2", t: "2.ª frente a 1.ª", largo: "Cuánto cambia el ritmo de la 2.ª parte frente a la 1.ª (negativo = se cae)", u: "%", dec: 0, grupo: "Partes", sentido: "mas", val: (x) => caida2(x.c), tabla: true },
  { k: "caida15", t: "Últimos 15′", largo: "Ritmo de los últimos 15′ frente a los primeros 15′ (negativo = se cae)", u: "%", dec: 0, grupo: "Partes", sentido: "mas", val: (x) => x.c.partes.caida15 },
  { k: "enJuego", t: "Balón en juego", largo: "Minutos con el balón en juego", u: "′", dec: 0, grupo: "El juego", sentido: null, val: (x) => x.c.enJuegoMin, tabla: true },
  { k: "posesion", t: "Posesión", largo: "Parte del tiempo en juego con el balón nuestro", u: "%", dec: 0, grupo: "El juego", sentido: null, val: (x) => x.c.posesion, tabla: true },
  { k: "robos", t: "Robos", largo: "Recuperaciones en juego (posesión nueva de 3 s o más)", u: "", dec: 0, grupo: "El juego", sentido: "mas", val: (x) => x.c.robos },
  { k: "perdidas", t: "Pérdidas", largo: "Pérdidas en juego (posesión nueva del rival de 3 s o más)", u: "", dec: 0, grupo: "El juego", sentido: "menos", val: (x) => x.c.perdidas },
  { k: "conBalon", t: "Con balón", largo: "Metros por minuto con el balón nuestro", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.conBalon?.mMin ?? null },
  { k: "sinBalon", t: "Sin balón", largo: "Metros por minuto con el balón del rival", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.sinBalon?.mMin ?? null },
  { k: "sinCon", t: "Sin frente a con", largo: "Cuánto más corremos sin balón que con él (lo ideal, cerca de 0 o por debajo)", u: "%", dec: 0, grupo: "Momentos", sentido: "menos", val: (x) => sinCon(x.c), tabla: true },
  { k: "transDef", t: "Tras perder (HMLD)", largo: "Carga alta (HMLD/min) en los 10 s tras perder", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.transDef?.hmldMin ?? null },
  { k: "transOf", t: "Tras robar", largo: "Metros por minuto en los 10 s tras robar", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.transOf?.mMin ?? null },
  { k: "ataqueOrg", t: "Ataque organizado", largo: "Metros por minuto en ataque organizado", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.ataqueOrg?.mMin ?? null },
  { k: "defensaOrg", t: "Defensa organizada", largo: "Metros por minuto en defensa organizada", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.defensaOrg?.mMin ?? null },
  { k: "dosEncima", t: "2+ encima", largo: "Pérdidas con 2 o más de los nuestros encima en 5 s", u: "%", dec: 0, grupo: "Presión", sentido: "mas", val: (x) => pctDe(x.c.tp?.dosEncima, x.c.tp?.perdidas), tabla: true },
  { k: "robo8", t: "Robo en 8 s", largo: "Pérdidas que recuperamos en 8 s o menos", u: "%", dec: 0, grupo: "Presión", sentido: "mas", val: (x) => pctDe(x.c.tp?.robo8, x.c.tp?.perdidas), tabla: true },
  { k: "R", t: "Rupturas", largo: "Carreras a más de 19,8 km/h hacia delante, a la espalda", u: "", dec: 0, grupo: "Acciones", sentido: null, val: (x) => x.c.acciones?.R ?? null, tabla: true },
  { k: "Rok", t: "Rupturas con pase", largo: "Rupturas en las que le buscan o recibe", u: "", dec: 0, grupo: "Acciones", sentido: "mas", val: (x) => x.c.acciones?.Rok ?? null },
  { k: "P", t: "Repliegues", largo: "Carreras a más de 19,8 km/h hacia nuestra portería sin balón", u: "", dec: 0, grupo: "Acciones", sentido: null, val: (x) => x.c.acciones?.P ?? null, tabla: true },
  { k: "Q", t: "Presiones", largo: "Carreras a más de 19,8 km/h hacia el que tiene el balón", u: "", dec: 0, grupo: "Acciones", sentido: null, val: (x) => x.c.acciones?.Q ?? null },
  { k: "C", t: "Conducciones", largo: "Carreras a más de 19,8 km/h con el balón", u: "", dec: 0, grupo: "Acciones", sentido: null, val: (x) => x.c.acciones?.C ?? null },
  { k: "area", t: "Llegadas al área", largo: "Carreras a alta intensidad que acaban en el área rival", u: "", dec: 0, grupo: "Acciones", sentido: "mas", val: (x) => x.c.acciones?.area ?? null },
  { k: "catM", t: "Metros/min (Catapult)", largo: "Distancia oficial de Catapult por minuto y jugador de campo (Excel de los preparadores)", u: "m/min", dec: 1, grupo: "Catapult", sentido: null, val: (x) => x.c.catapult?.mMin ?? null },
  { k: "catPl", t: "Player Load/min", largo: "Player Load oficial de Catapult por minuto y jugador", u: "", dec: 2, grupo: "Catapult", sentido: null, val: (x) => x.c.catapult?.plMin ?? null, tabla: true },
  { k: "cat21", t: "Más de 21 km/h", largo: "Metros por minuto a más de 21 km/h (zonas de Catapult)", u: "m/min", dec: 1, grupo: "Catapult", sentido: null, val: (x) => x.c.catapult?.hsr21Min ?? null },
  { k: "catAcc", t: "Acel.+fren. >3 (Catapult)", largo: "Aceleraciones y frenadas de más de 3 m/s² cada 10′ por jugador (Catapult)", u: "", dec: 1, grupo: "Catapult", sentido: null, val: (x) => (x.c.catapult ? x.c.catapult.acc10 + x.c.catapult.dec10 : null) },
  { k: "catFc", t: "FC media", largo: "Frecuencia cardiaca media (Catapult), ponderada por minutos", u: "lpm", dec: 0, grupo: "Catapult", sentido: null, val: (x) => x.c.catapult?.fcMedia ?? null },
  { k: "xg", t: "xG", largo: "Goles esperados a favor (Opta)", u: "", dec: 2, grupo: "Opta", sentido: "mas", val: (x) => x.c.opta?.xg ?? null, tabla: true },
  { k: "xga", t: "xG en contra", largo: "Goles esperados en contra (Opta)", u: "", dec: 2, grupo: "Opta", sentido: "menos", val: (x) => x.c.opta?.xga ?? null, tabla: true },
  { k: "ppda", t: "PPDA", largo: "Pases que deja dar el rival por cada acción defensiva nuestra (Opta; menos = presión más alta)", u: "", dec: 1, grupo: "Opta", sentido: "menos", val: (x) => x.c.opta?.ppda ?? null },
];
const GRUPOS: Grupo[] = ["Ritmo", "Partes", "El juego", "Momentos", "Presión", "Acciones", "Catapult", "Opta"];
const met = (k: string) => METRICAS.find((m) => m.k === k)!;
const conU = (m: Metrica, v: number | null) => (v == null ? "—" : `${m.k === "caida2" || m.k === "caida15" || m.k === "sinCon" ? (v > 0 ? "+" : "") : ""}${fmt(v, m.dec)}${m.u === "%" ? " %" : m.u === "′" ? "′" : m.u ? ` ${m.u}` : ""}`);

/* ------------------------------------------------------------------ */
/*  LOS PARTIDOS                                                       */
/* ------------------------------------------------------------------ */

const resultado = (f: FilaIndice): Partido["res"] => {
  const a = f.goles?.nuestros;
  const b = f.goles?.suyos;
  return a == null || b == null ? null : a > b ? "G" : a < b ? "P" : "E";
};
const COLOR_RES: Record<"G" | "E" | "P", string> = { G: MEJOR, E: "#8A94A3", P: PEOR };
const TEXTO_RES: Record<"G" | "E" | "P", string> = { G: "Ganado", E: "Empatado", P: "Perdido" };
const etiqueta = (f: { jornada: number | null; rival: string }) => `${f.jornada ? `J${f.jornada} · ` : ""}${f.rival}`;
const marcador = (f: FilaIndice) => `${f.goles?.nuestros ?? "?"}-${f.goles?.suyos ?? "?"}`;
const media = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

type Filtro = "todos" | "casa" | "fuera" | "G" | "E" | "P" | "ult5";
const FILTROS: { k: Filtro; t: string }[] = [
  { k: "todos", t: "Todos" },
  { k: "ult5", t: "Últimos 5" },
  { k: "casa", t: "En casa" },
  { k: "fuera", t: "Fuera" },
  { k: "G", t: "Ganados" },
  { k: "E", t: "Empatados" },
  { k: "P", t: "Perdidos" },
];

export function VistaPartidos({ p, todos }: { p: PartidoCondicional; todos: FilaIndice[] }) {
  const partidos = useMemo<Partido[]>(
    () =>
      (todos as Fila[])
        .filter((f) => f.comparativa)
        .map((f) => ({ f, c: f.comparativa!, res: resultado(f), casa: f.campo ? /home|casa|local/i.test(f.campo) : null }))
        .sort((a, b) => String(a.f.fecha).localeCompare(String(b.f.fecha))),
    [todos],
  );
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const vistos = useMemo(() => {
    if (filtro === "todos") return partidos;
    if (filtro === "ult5") return partidos.slice(-5);
    if (filtro === "casa") return partidos.filter((x) => x.casa === true);
    if (filtro === "fuera") return partidos.filter((x) => x.casa === false);
    return partidos.filter((x) => x.res === filtro);
  }, [partidos, filtro]);
  /* El cara a cara: el partido abierto y el anterior con GPS, para empezar. */
  const iAbierto = partidos.findIndex((x) => x.f.partido === p.partido);
  const [elegidos, setElegidos] = useState<string[] | null>(null);
  const cara = elegidos ?? [p.partido, partidos[iAbierto - 1]?.f.partido ?? partidos[iAbierto + 1]?.f.partido].filter((x): x is string => Boolean(x));
  const alterna = (id: string) => {
    const ya = cara.includes(id);
    if (ya) setElegidos(cara.filter((x) => x !== id));
    else setElegidos(cara.length >= 4 ? [...cara.slice(1), id] : [...cara, id]);
  };
  const faltan = todos.length - partidos.length;

  if (partidos.length < 2)
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-white/70">
        Para comparar partidos hacen falta al menos dos jornadas con GPS y su resumen. {partidos.length === 1 ? "Ahora sólo hay una." : "Todavía no hay ninguna."}
      </div>
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A96B]">Comparar partidos</p>
          <p className="mt-1 text-sm text-white/70">
            {partidos.length} partidos con GPS · {partidos.filter((x) => x.res === "G").length} ganados, {partidos.filter((x) => x.res === "E").length} empatados y {partidos.filter((x) => x.res === "P").length} perdidos
            {faltan > 0 ? ` · ${faltan} sin resumen todavía` : ""}. El abierto, <b className="text-white">{etiqueta(p)}</b>, va en oro.
          </p>
        </div>
        <div role="radiogroup" aria-label="Qué partidos" className="flex flex-wrap gap-1.5">
          {FILTROS.map((o) => {
            const n = o.k === "todos" ? partidos.length : o.k === "ult5" ? Math.min(5, partidos.length) : o.k === "casa" ? partidos.filter((x) => x.casa === true).length : o.k === "fuera" ? partidos.filter((x) => x.casa === false).length : partidos.filter((x) => x.res === o.k).length;
            return (
              <button
                key={o.k}
                type="button"
                role="radio"
                aria-checked={filtro === o.k}
                disabled={!n}
                onClick={() => setFiltro(o.k)}
                className={`min-h-[34px] rounded-full border px-3 text-xs font-medium disabled:opacity-40 ${filtro === o.k ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/60 hover:border-white/25"}`}
              >
                {o.t} <span className="tabular-nums text-white/45">{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      <Evolucion partidos={vistos} todos={partidos} abierto={p.partido} />
      <Tabla partidos={vistos} abierto={p.partido} cara={cara} alterna={alterna} />
      <CaraACara partidos={partidos} cara={cara} alterna={alterna} />
      <PorGrupos partidos={partidos} />
      <details className="rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-sm text-white/65">
        <summary className="cursor-pointer text-white/80">De dónde sale cada cifra ▾</summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed">
          <li>GPS: el 10 Hz de Catapult de cada partido, repartido por momentos del juego con Opta y Hudl (los relojes se comprueban en cada partido; los que no pasan no están). Sólo jugadores de campo con GPS fiable; el portero, aparte.</li>
          <li>Por minuto = metros totales entre minutos totales de todos ellos. Sprints y aceleraciones, por jugador cada 90′ o cada 10′, para que un partido con más cambios no cuente más.</li>
          <li>La media de la temporada es la media de los partidos (cada partido pesa lo mismo). ▲/▼ en la tabla: la cifra se separa de la media de los partidos que se ven más de un {UMBRAL_MARCA} %. Verde o naranja sólo donde más es claramente mejor o peor (pérdidas, presión tras pérdida, xG…); en ritmo, más no es mejor: depende del partido.</li>
          <li>Pico 5′: la ventana de 5 minutos seguidos de más metros por minuto del equipo. «2.ª frente a 1.ª» y «Últimos 15′»: cuánto cambia el ritmo (negativo = se cae).</li>
          <li>Catapult: las cifras oficiales del Excel por partes de los preparadores (su tiempo en el campo); más de 21 km/h es su zona, no nuestro HSR (19,8). Opta: xG, xG en contra y PPDA de su directo.</li>
          <li>Con menos de {MIN_GRUPO} partidos en un grupo (por ejemplo, empatados), su media es tendencia y se atenúa.</li>
        </ul>
      </details>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  1. LA TEMPORADA, JORNADA A JORNADA                                 */
/* ------------------------------------------------------------------ */

function ElegirMetrica({ valor, onCambia, solo }: { valor: string; onCambia: (k: string) => void; solo?: (m: Metrica) => boolean }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs text-white/55">
      Qué se mira
      <select value={valor} onChange={(e) => onCambia(e.target.value)} className="min-h-[40px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white sm:w-72">
        {GRUPOS.map((g) => (
          <optgroup key={g} label={g}>
            {METRICAS.filter((m) => m.grupo === g && (!solo || solo(m))).map((m) => (
              <option key={m.k} value={m.k}>
                {m.t}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function Evolucion({ partidos, todos, abierto }: { partidos: Partido[]; todos: Partido[]; abierto: string }) {
  const [k, setK] = useState("mMin");
  const [sobre, setSobre] = useState<string | null>(null);
  const m = met(k);
  const puntos = partidos.map((x) => ({ x, v: m.val(x) })).filter((q): q is { x: Partido; v: number } => q.v != null);
  const med = media(puntos.map((q) => q.v));
  const W = 1000;
  const H = 280;
  const PI = 46;
  const PD = 18;
  const PA = 22;
  const PB = 46;
  /* Eje x: las jornadas (con hueco para las que no tienen GPS); si no hay jornada, el orden. */
  const js = todos.map((x, i) => x.f.jornada ?? i + 1);
  const jMin = Math.min(...js);
  const jMax = Math.max(...js);
  const xDe = (x: Partido) => {
    const j = x.f.jornada ?? todos.indexOf(x) + 1;
    return PI + (jMax === jMin ? (W - PI - PD) / 2 : ((j - jMin) / (jMax - jMin)) * (W - PI - PD));
  };
  const vs = puntos.map((q) => q.v);
  const lo0 = Math.min(...vs, med ?? Infinity);
  const hi0 = Math.max(...vs, med ?? -Infinity);
  const marg = (hi0 - lo0) * 0.15 || Math.abs(hi0) * 0.1 || 1;
  const lo = lo0 - marg;
  const hi = hi0 + marg;
  const yDe = (v: number) => PA + (1 - (v - lo) / (hi - lo)) * (H - PA - PB);
  const marcas = Array.from({ length: 4 }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / 4);
  /* La línea sólo une jornadas seguidas (un hueco de GPS la corta). */
  const tramos: { x: number; y: number }[][] = [];
  let prevJ: number | null = null;
  for (const q of puntos) {
    const j = q.x.f.jornada ?? 0;
    if (!tramos.length || prevJ == null || j !== prevJ + 1) tramos.push([]);
    tramos[tramos.length - 1].push({ x: xDe(q.x), y: yDe(q.v) });
    prevJ = j;
  }
  const orden = [...puntos].sort((a, b) => b.v - a.v);
  const ab = puntos.find((q) => q.x.f.partido === abierto);
  const puesto = ab ? orden.indexOf(ab) + 1 : null;
  const hover = puntos.find((q) => q.x.f.partido === sobre);

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5" aria-labelledby="cp-evolucion">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h3 id="cp-evolucion" className="text-base font-bold text-white">
            La temporada, jornada a jornada
          </h3>
          <p className="mt-0.5 text-xs text-white/55">{m.largo}. Cada punto, un partido, del color de su resultado; la raya, la media.</p>
        </div>
        <ElegirMetrica valor={k} onCambia={setK} />
      </div>
      {puntos.length < 2 ? (
        <p className="mt-4 text-sm text-white/60">Con este filtro no hay al menos dos partidos con esta cifra.</p>
      ) : (
        <>
          <div className="relative mt-3">
            <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${m.t} en cada partido`}>
              {marcas.map((v, i) => (
                <g key={i}>
                  <line x1={PI} x2={W - PD} y1={yDe(v)} y2={yDe(v)} stroke={tinta(0.08)} />
                  <text x={PI - 8} y={yDe(v) + 4} textAnchor="end" fontSize={12} fill={tinta(0.55)}>
                    {fmt(v, m.dec > 1 ? m.dec : Math.abs(hi - lo) < 10 ? 1 : 0)}
                  </text>
                </g>
              ))}
              {med != null && (
                <g>
                  <line x1={PI} x2={W - PD} y1={yDe(med)} y2={yDe(med)} stroke={tinta(0.55)} strokeDasharray="6 5" strokeWidth={1.5} />
                  <text x={W - PD} y={yDe(med) - 6} textAnchor="end" fontSize={12} fontWeight={700} fill={tinta(0.7)}>
                    media {conU(m, med)}
                  </text>
                </g>
              )}
              {tramos.map((t, i) => (
                <polyline key={i} points={t.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" stroke={tinta(0.35)} strokeWidth={2} />
              ))}
              {todos.map((x) => {
                const j = x.f.jornada;
                if (j == null) return null;
                return (
                  <text key={x.f.partido} x={xDe(x)} y={H - PB + 20} textAnchor="middle" fontSize={12} fill={tinta(x.f.partido === abierto ? 0.95 : 0.55)} fontWeight={x.f.partido === abierto ? 800 : 500}>
                    J{j}
                  </text>
                );
              })}
              {puntos.map((q) => {
                const cx = xDe(q.x);
                const cy = yDe(q.v);
                const esAb = q.x.f.partido === abierto;
                return (
                  <g key={q.x.f.partido} onMouseEnter={() => setSobre(q.x.f.partido)} onMouseLeave={() => setSobre((s) => (s === q.x.f.partido ? null : s))} onClick={() => setSobre(q.x.f.partido)} style={{ cursor: "pointer" }}>
                    <circle cx={cx} cy={cy} r={18} fill="transparent" />
                    {esAb && <circle cx={cx} cy={cy} r={13} fill="none" stroke={ORO} strokeWidth={3} />}
                    <circle cx={cx} cy={cy} r={8} fill={q.x.res ? COLOR_RES[q.x.res] : tinta(0.6)} stroke="var(--rmcf-surface, #0B0F14)" strokeWidth={2} />
                    {(esAb || q === orden[0] || q === orden[orden.length - 1]) && (
                      <text x={cx} y={cy - 16} textAnchor="middle" fontSize={13} fontWeight={800} fill={tinta(0.9)}>
                        {fmt(q.v, m.dec)}
                      </text>
                    )}
                  </g>
                );
              })}
              <text x={PI} y={H - 6} fontSize={12} fill={tinta(0.5)}>
                Jornada
              </text>
            </svg>
            {hover && (
              <div className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-lg border border-white/15 bg-[#121820]/95 px-3 py-1.5 text-xs text-white shadow-xl">
                <b>{etiqueta(hover.x.f)}</b> · {marcador(hover.x.f)} {hover.x.casa === true ? "en casa" : hover.x.casa === false ? "fuera" : ""} · <span className="tabular-nums">{conU(m, hover.v)}</span>
              </div>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/60">
            {(["G", "E", "P"] as const).map((r) => (
              <span key={r} className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_RES[r] }} /> {TEXTO_RES[r]}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full border-2" style={{ borderColor: ORO }} /> El abierto
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-white/80">
            El más alto, <b className="text-white">{etiqueta(orden[0].x.f)}</b> ({conU(m, orden[0].v)}); el más bajo, <b className="text-white">{etiqueta(orden[orden.length - 1].x.f)}</b> ({conU(m, orden[orden.length - 1].v)}).
            {ab && puesto ? (
              <>
                {" "}
                {etiqueta(ab.x.f)}: {conU(m, ab.v)}, el {puesto}.º de {puntos.length}
                {med != null && med !== 0 ? ` (${ab.v >= med ? "+" : ""}${fmt(((ab.v - med) / Math.abs(med)) * 100)} % frente a la media)` : ""}.
              </>
            ) : null}
            {m.sentido == null && m.grupo !== "Opta" ? <span className="text-white/55"> Más no es mejor: depende de lo que pidió el partido.</span> : null}
          </p>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  2. LA TABLA                                                        */
/* ------------------------------------------------------------------ */

const COLUMNAS = METRICAS.filter((m) => m.tabla);

function Tabla({ partidos, abierto, cara, alterna }: { partidos: Partido[]; abierto: string; cara: string[]; alterna: (id: string) => void }) {
  const [orden, setOrden] = useState<{ k: string; asc: boolean }>({ k: "jornada", asc: true });
  const medias = useMemo(() => Object.fromEntries(COLUMNAS.map((m) => [m.k, media(partidos.map((x) => m.val(x)))])), [partidos]);
  const filas = useMemo(() => {
    const v = (x: Partido) => (orden.k === "jornada" ? (x.f.jornada ?? 0) : (met(orden.k).val(x) ?? -Infinity));
    return [...partidos].sort((a, b) => (orden.asc ? v(a) - v(b) : v(b) - v(a)));
  }, [partidos, orden]);
  const ordena = (k: string) => setOrden((o) => (o.k === k ? { k, asc: !o.asc } : { k, asc: k === "jornada" }));
  const grupos = GRUPOS.map((g) => ({ g, n: COLUMNAS.filter((m) => m.grupo === g).length })).filter((x) => x.n);
  const flecha = (k: string) => (orden.k === k ? orden.asc ? <ArrowUp size={11} className="inline" /> : <ArrowDown size={11} className="inline" /> : null);

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5" aria-labelledby="cp-tabla">
      <h3 id="cp-tabla" className="text-base font-bold text-white">
        Todos los partidos, cifra a cifra
      </h3>
      <p className="mt-0.5 text-xs text-white/55">
        Pulsa una columna para ordenar. ▲/▼: más de un {UMBRAL_MARCA} % por encima o por debajo de la media de estos partidos (en verde o naranja sólo donde más es claramente mejor o peor). Marca la casilla para llevarlo al cara a cara (hasta 4).
      </p>
      <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[1180px] border-collapse text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-[0.15em] text-white/45">
              <th className="sticky left-0 z-10 bg-[#121820] px-2 py-1.5 text-left" colSpan={1} />
              <th className="px-2 py-1.5 text-left" colSpan={2}>
                Partido
              </th>
              {grupos.map(({ g, n }) => (
                <th key={g} colSpan={n} className="border-l border-white/10 px-2 py-1.5 text-center">
                  {g}
                </th>
              ))}
            </tr>
            <tr className="border-b border-white/10 text-left text-white/60">
              <th className="sticky left-0 z-10 bg-[#121820] px-2 py-2 font-medium">
                <button type="button" onClick={() => ordena("jornada")} className="whitespace-nowrap hover:text-white">
                  Jornada {flecha("jornada")}
                </button>
              </th>
              <th className="px-2 py-2 font-medium">Resultado</th>
              <th className="px-2 py-2 font-medium">Cara a cara</th>
              {COLUMNAS.map((m, i) => (
                <th key={m.k} className={`px-2 py-2 text-right font-medium ${i === 0 || COLUMNAS[i - 1].grupo !== m.grupo ? "border-l border-white/10" : ""}`} title={m.largo}>
                  <button type="button" onClick={() => ordena(m.k)} className="whitespace-nowrap hover:text-white">
                    {m.t} {flecha(m.k)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((x) => {
              const esAb = x.f.partido === abierto;
              const enCara = cara.includes(x.f.partido);
              return (
                <tr key={x.f.partido} className={`border-b border-white/5 ${esAb ? "bg-[#C8A96B]/10" : "hover:bg-white/[0.03]"}`}>
                  <td className="sticky left-0 z-10 bg-[#121820] px-2 py-2" style={esAb ? { boxShadow: `inset 4px 0 0 ${ORO}` } : undefined}>
                    <Link href={hrefVista(x.f.partido, { vista: "equipo" })} className="whitespace-nowrap font-semibold text-white hover:underline" title="Abrir este partido">
                      {etiqueta(x.f)}
                    </Link>
                    <span className="ml-1.5 text-[10px] text-white/45">{x.casa === true ? "casa" : x.casa === false ? "fuera" : ""}</span>
                  </td>
                  <td className="px-2 py-2">
                    {x.res ? (
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold tabular-nums text-white">
                        <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR_RES[x.res] }} />
                        {marcador(x.f)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-2 py-2">
                    <input type="checkbox" checked={enCara} onChange={() => alterna(x.f.partido)} aria-label={`Llevar ${etiqueta(x.f)} al cara a cara`} className="h-4 w-4 accent-[#C8A96B]" />
                  </td>
                  {COLUMNAS.map((m, i) => {
                    const v = m.val(x);
                    const md = medias[m.k];
                    const dif = v != null && md != null && md !== 0 ? ((v - md) / Math.abs(md)) * 100 : null;
                    const fuera = dif != null && Math.abs(dif) > UMBRAL_MARCA && !(m.u === "%" && Math.abs(v! - md!) < 3);
                    const bueno = fuera && m.sentido ? (m.sentido === "mas" ? dif! > 0 : dif! < 0) : null;
                    return (
                      <td key={m.k} className={`px-2 py-2 text-right tabular-nums text-white/85 ${i === 0 || COLUMNAS[i - 1].grupo !== m.grupo ? "border-l border-white/10" : ""}`}>
                        {conU({ ...m, u: m.u === "m/min" ? "" : m.u }, v)}
                        {fuera && (
                          <span className="ml-1 text-[10px]" style={{ color: bueno == null ? tinta(0.55) : bueno ? MEJOR : PEOR }} aria-label={dif! > 0 ? "por encima de la media" : "por debajo de la media"}>
                            {dif! > 0 ? "▲" : "▼"}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-white/15 font-semibold text-white">
              <td className="sticky left-0 z-10 bg-[#121820] px-2 py-2">Media ({partidos.length})</td>
              <td className="px-2 py-2" colSpan={2} />
              {COLUMNAS.map((m, i) => (
                <td key={m.k} className={`px-2 py-2 text-right tabular-nums ${i === 0 || COLUMNAS[i - 1].grupo !== m.grupo ? "border-l border-white/10" : ""}`}>
                  {conU({ ...m, u: m.u === "m/min" ? "" : m.u }, medias[m.k])}
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-white/45">Metros/min, HSR, HMLD y pico, en m/min por jugador de campo. Con el ratón sobre una columna, qué es.</p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  3. CARA A CARA                                                     */
/* ------------------------------------------------------------------ */

const CARA_METRICAS = ["mMin", "hsrMin", "hmldMin", "sprints90", "accdec", "pico5", "p1", "p2", "caida15", "enJuego", "posesion", "conBalon", "sinBalon", "sinCon", "transDef", "transOf", "dosEncima", "robo8", "R", "P", "Q", "area", "catPl", "catFc", "xg", "xga", "ppda"];
const FASES: { k: "ataqueOrg" | "transOf" | "abpOf" | "defensaOrg" | "transDef" | "abpDef"; t: string; c: string }[] = [
  { k: "ataqueOrg", t: "Ataque organizado", c: "#4F8FE8" },
  { k: "transOf", t: "Tras robar", c: "#1B9E77" },
  { k: "abpOf", t: "ABP a favor", c: "#9B7FE6" },
  { k: "defensaOrg", t: "Defensa organizada", c: "#D9792B" },
  { k: "transDef", t: "Tras perder", c: "#D9534F" },
  { k: "abpDef", t: "ABP en contra", c: "#C77DBA" },
];

function CaraACara({ partidos, cara, alterna }: { partidos: Partido[]; cara: string[]; alterna: (id: string) => void }) {
  const sel = cara.map((id) => partidos.find((x) => x.f.partido === id)).filter((x): x is Partido => Boolean(x));
  const [grupo, setGrupo] = useState<Grupo | "Todo">("Todo");
  const filas = CARA_METRICAS.map(met).filter((m) => (grupo === "Todo" || m.grupo === grupo) && sel.some((x) => m.val(x) != null));
  /* Lo que más los separa: la métrica (de ritmo, juego o presión) con más distancia relativa entre el mayor y el menor. */
  const separa = (() => {
    if (sel.length < 2) return [];
    return CARA_METRICAS.map(met)
      .filter((m) => !["Acciones", "Opta", "Catapult"].includes(m.grupo))
      .map((m) => {
        const vs = sel.map((x) => ({ x, v: m.val(x) })).filter((q): q is { x: Partido; v: number } => q.v != null);
        if (vs.length < 2) return null;
        const max = vs.reduce((a, b) => (b.v > a.v ? b : a));
        const min = vs.reduce((a, b) => (b.v < a.v ? b : a));
        const rel = m.u === "%" ? Math.abs(max.v - min.v) / 25 : Math.abs(min.v) ? (max.v - min.v) / Math.abs(min.v) : 0;
        return { m, max, min, rel };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x && x.rel > 0.08))
      .sort((a, b) => b.rel - a.rel)
      .slice(0, 3);
  })();

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5" aria-labelledby="cp-cara">
      <h3 id="cp-cara" className="text-base font-bold text-white">
        Cara a cara
      </h3>
      <p className="mt-0.5 text-xs text-white/55">De 2 a 4 partidos, cifra a cifra. Elígelos aquí o con la casilla de la tabla.</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {partidos.map((x) => {
          const i = cara.indexOf(x.f.partido);
          const on = i >= 0;
          return (
            <button
              key={x.f.partido}
              type="button"
              aria-pressed={on}
              onClick={() => alterna(x.f.partido)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs ${on ? "border-white/30 bg-white/10 text-white" : "border-white/10 text-white/55 hover:border-white/25"}`}
            >
              {on && <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: SERIE[i] }} />}
              J{x.f.jornada ?? "?"} {x.f.rival}
            </button>
          );
        })}
      </div>
      {sel.length < 2 ? (
        <p className="mt-4 text-sm text-white/60">Elige al menos dos partidos.</p>
      ) : (
        <>
          <div className={`mt-4 grid gap-2 ${sel.length === 2 ? "sm:grid-cols-2" : sel.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
            {sel.map((x, i) => (
              <div key={x.f.partido} className="rounded-xl border border-white/10 bg-white/[0.02] p-3" style={{ borderTop: `4px solid ${SERIE[i]}` }}>
                <p className="text-sm font-bold text-white">{etiqueta(x.f)}</p>
                <p className="mt-0.5 text-xs text-white/60">
                  {x.res ? (
                    <span className="font-semibold" style={{ color: COLOR_RES[x.res] }}>
                      {TEXTO_RES[x.res]} {marcador(x.f)}
                    </span>
                  ) : (
                    marcador(x.f)
                  )}{" "}
                  · {x.casa === true ? "en casa" : x.casa === false ? "fuera" : ""} · {x.f.fecha?.slice(8, 10)}/{x.f.fecha?.slice(5, 7)}
                </p>
                <p className="mt-1 text-xs text-white/55">
                  {fmt(x.c.n)} de campo con GPS · {fmt(x.c.enJuegoMin)}′ en juego{x.c.opta?.xg != null ? ` · xG ${fmt(x.c.opta.xg, 2)}-${fmt(x.c.opta.xga, 2)}` : ""}
                </p>
                <Link href={hrefVista(x.f.partido, { vista: "equipo" })} className="mt-1.5 inline-block text-xs text-[#C8A96B] hover:underline">
                  Abrir el partido →
                </Link>
              </div>
            ))}
          </div>

          {separa.length > 0 && (
            <div className="mt-4 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.07] p-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">Lo que más los separa</p>
              <ul className="mt-1.5 space-y-1 text-sm text-white/85">
                {separa.map(({ m, max, min }) => (
                  <li key={m.k}>
                    <b className="text-white">{m.t}</b>: {etiqueta(max.x.f)} {conU(m, max.v)} frente a {etiqueta(min.x.f)} {conU(m, min.v)}
                    {m.u !== "%" && min.v ? ` (${fmt(((max.v - min.v) / Math.abs(min.v)) * 100)} % más)` : ""}.
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Qué cifras">
            {(["Todo", ...GRUPOS] as const).map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={grupo === g}
                onClick={() => setGrupo(g)}
                className={`min-h-[32px] rounded-full border px-3 text-xs ${grupo === g ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/60 hover:border-white/25"}`}
              >
                {g}
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-3">
            {filas.map((m) => {
              const vs = sel.map((x) => m.val(x));
              const max = Math.max(...vs.map((v) => Math.abs(v ?? 0)), 0.0001);
              const nums = vs.filter((v): v is number => v != null);
              const top = nums.length ? Math.max(...nums) : null;
              return (
                <div key={m.k} className="grid gap-1.5 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-center">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{m.t}</p>
                    <p className="truncate text-[11px] text-white/45" title={m.largo}>
                      {m.largo}
                    </p>
                  </div>
                  <div className="space-y-1">
                    {sel.map((x, i) => {
                      const v = vs[i];
                      const anchura = v == null ? 0 : Math.max(2, (Math.abs(v) / max) * 100);
                      return (
                        <div key={x.f.partido} className="flex items-center gap-2">
                          <span className="w-12 shrink-0 text-right text-[11px] text-white/50">J{x.f.jornada ?? "?"}</span>
                          <div className="relative h-4 min-w-0 flex-1 rounded-sm bg-white/[0.05]">
                            {v != null && <div className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${anchura}%`, background: SERIE[i], opacity: v < 0 ? 0.55 : 1 }} />}
                          </div>
                          <span className={`w-24 shrink-0 text-right text-xs tabular-nums ${v != null && v === top && sel.length > 1 ? "font-bold text-white" : "text-white/75"}`}>{conU(m, v)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5">
            <p className="text-sm font-semibold text-white">El reloj de las fases</p>
            <p className="text-[11px] text-white/45">Minutos de balón en juego en cada fase: dónde se fue el partido.</p>
            <div className="mt-2 space-y-1.5">
              {sel.map((x) => {
                const tot = FASES.reduce((a, f) => a + (x.c.fases[f.k] ?? 0), 0);
                return (
                  <div key={x.f.partido} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-right text-[11px] text-white/50">J{x.f.jornada ?? "?"}</span>
                    <div className="flex h-6 min-w-0 flex-1 overflow-hidden rounded-sm">
                      {FASES.map((f) => {
                        const v = x.c.fases[f.k] ?? 0;
                        return v > 0 ? (
                          <div key={f.k} className="flex items-center justify-center text-[10px] font-bold text-white" style={{ width: `${(v / (tot || 1)) * 100}%`, background: f.c, borderRight: "2px solid var(--rmcf-surface, #0B0F14)" }} title={`${f.t}: ${fmt(v, 1)}′`}>
                            {v / (tot || 1) > 0.08 ? `${fmt(v)}′` : ""}
                          </div>
                        ) : null;
                      })}
                    </div>
                    <span className="w-12 shrink-0 text-right text-xs tabular-nums text-white/70">{fmt(tot)}′</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60">
              {FASES.map((f) => (
                <span key={f.k} className="inline-flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: f.c }} />
                  {f.t}
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  4. SEGÚN EL RESULTADO Y EL CAMPO                                   */
/* ------------------------------------------------------------------ */

const GRUPO_METRICAS = ["mMin", "hsrMin", "hmldMin", "sprints90", "pico5", "caida2", "enJuego", "posesion", "sinCon", "dosEncima", "robo8", "R", "xg", "xga"];

function PorGrupos({ partidos }: { partidos: Partido[] }) {
  const [eje, setEje] = useState<"resultado" | "campo">("resultado");
  const cols =
    eje === "resultado"
      ? (["G", "E", "P"] as const).map((r) => ({ k: r, t: `${TEXTO_RES[r]}s`, c: COLOR_RES[r], xs: partidos.filter((x) => x.res === r) }))
      : [
          { k: "casa", t: "En casa", c: ORO, xs: partidos.filter((x) => x.casa === true) },
          { k: "fuera", t: "Fuera", c: "#4F8FE8", xs: partidos.filter((x) => x.casa === false) },
        ];
  const filas = GRUPO_METRICAS.map(met);
  /* La frase: la cifra que más separa ganados de perdidos (o casa de fuera), entre las firmes. */
  const frase = (() => {
    const [a, b] = eje === "resultado" ? [cols.find((c) => c.k === "G"), cols.find((c) => c.k === "P")] : [cols[0], cols[1]];
    if (!a || !b || a.xs.length < MIN_GRUPO || b.xs.length < MIN_GRUPO) return null;
    const candidatos = filas
      .map((m) => {
        const va = media(a.xs.map((x) => m.val(x)));
        const vb = media(b.xs.map((x) => m.val(x)));
        if (va == null || vb == null) return null;
        const rel = m.u === "%" ? Math.abs(va - vb) / 25 : vb ? Math.abs(va - vb) / Math.abs(vb) : 0;
        return { m, va, vb, rel };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((x, y) => y.rel - x.rel);
    return candidatos[0] && candidatos[0].rel > 0.05 ? { ...candidatos[0], a, b } : null;
  })();

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5" aria-labelledby="cp-grupos">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h3 id="cp-grupos" className="text-base font-bold text-white">
            Qué cambia según el resultado y el campo
          </h3>
          <p className="mt-0.5 text-xs text-white/55">La media de cada grupo de partidos frente a la de todos ({partidos.length}). Con menos de {MIN_GRUPO} partidos, tendencia (atenuado).</p>
        </div>
        <div role="radiogroup" aria-label="Agrupar por" className="flex gap-1.5">
          {(
            [
              ["resultado", "Por resultado"],
              ["campo", "Casa o fuera"],
            ] as const
          ).map(([k, t]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={eje === k}
              onClick={() => setEje(k)}
              className={`min-h-[34px] rounded-full border px-3 text-xs font-medium ${eje === k ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/60 hover:border-white/25"}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      {frase && (
        <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/85">
          Lo que más separa a los {frase.a.t.toLowerCase()} de los {frase.b.t.toLowerCase()}: <b className="text-white">{frase.m.t.toLowerCase()}</b>, {conU(frase.m, frase.va)} frente a {conU(frase.m, frase.vb)}.{" "}
          <span className="text-white/55">Es una relación, no una causa: {frase.a.xs.length} y {frase.b.xs.length} partidos.</span>
        </p>
      )}
      <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[620px] border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 text-left text-white/60">
              <th className="px-3 py-2 font-medium">Cifra</th>
              <th className="px-3 py-2 text-right font-medium">Todos ({partidos.length})</th>
              {cols.map((c) => (
                <th key={c.k} className="px-3 py-2 text-right font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c.c }} />
                    {c.t} ({c.xs.length})
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((m) => {
              const todosV = media(partidos.map((x) => m.val(x)));
              return (
                <tr key={m.k} className="border-b border-white/5">
                  <td className="px-3 py-2 text-white/85" title={m.largo}>
                    {m.t}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-white/70">{conU(m, todosV)}</td>
                  {cols.map((c) => {
                    const v = media(c.xs.map((x) => m.val(x)));
                    const tenue = c.xs.length < MIN_GRUPO;
                    const dif = v != null && todosV != null ? (m.u === "%" ? v - todosV : todosV ? ((v - todosV) / Math.abs(todosV)) * 100 : null) : null;
                    const bueno = dif != null && m.sentido && Math.abs(dif) >= 3 ? (m.sentido === "mas" ? dif > 0 : dif < 0) : null;
                    return (
                      <td key={c.k} className={`px-3 py-2 text-right tabular-nums ${tenue ? "text-white/40" : "text-white"}`}>
                        {conU(m, v)}
                        {dif != null && Math.abs(dif) >= 1 && (
                          <span className="ml-1.5 text-[10px]" style={{ color: tenue ? tinta(0.4) : bueno == null ? tinta(0.55) : bueno ? MEJOR : PEOR }}>
                            {dif > 0 ? "+" : ""}
                            {fmt(dif)}
                            {m.u === "%" ? " pt" : " %"}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

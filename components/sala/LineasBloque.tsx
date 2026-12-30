"use client";

/**
 * LÍNEAS Y BLOQUE EN LA SALA (30/11/2026, el analista: «¿tenemos en la app
 * las distancias de líneas? Si no, ¿podemos añadir ese análisis?»).
 *
 * Rehecho el 30/11 tras «me parece que hay errores y no lo explica bien»:
 * - La altura de la defensa es la de los CENTRALES: con los laterales dentro,
 *   con balón la «defensa» salía por delante del medio (laterales a 65-70 m).
 * - Dos fases y cada una con su medida: CON balón, las líneas de sus
 *   jugadores (centrales, medio, delantera); SIN balón, dónde defiende el
 *   equipo entero (la franja de sus acciones defensivas), porque por jugador
 *   hay 3-8 acciones y un delantero que repliega salía por detrás del medio.
 * - Por partes en vez de tramos de 15′ (saltaba de 1 m a 58 m: ruido).
 * - «Cómo se lee» con lo que es cada número.
 * Las cuentas, en lib/sala/lineas.ts. APROXIMADO: evento a evento, no tracking.
 */

import { EstructuraEquipo } from "@/components/campo/EstructuraEquipo";
import { estructuraDe } from "@/lib/sala/estructura";
import { useMemo, useState } from "react";

import { Lineas as LineasCampo, NombreEquipo, Panel, Pastilla, S } from "@/components/sala/piezas";
import { ANCHO, LARGO, UMBRAL_M, anchoComparable, cifras, conclusion, difRedondeada, lineasDe, lineasPorParte, type CifrasLineas, type Lineas, type Modo, type Papel, type Suele } from "@/lib/sala/lineas";
import { nombreEquipoCorto, rotuloJugador, type Lado, type Partido, type Ventana } from "@/lib/sala/modelo";

export type Fase = Exclude<Modo, "todas">;
const FASES: { k: Fase; t: string; d: string }[] = [
  { k: "con", t: "Con balón", d: "cómo se coloca cuando tiene el balón: pases, conducciones, regates, remates y toques" },
  { k: "sin", t: "Sin balón", d: "dónde defiende: entradas, intercepciones, recuperaciones, despejes y duelos defensivos" },
];
const PAPEL: Record<Papel, string> = { central: "central", lateral: "lateral", medio: "medio", delantero: "delantero" };

const m0 = (v: number) => `${Math.round(v)} m`;
const signo = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.round(Math.abs(d))} m`;
/* Px de la lámina: 10 px por metro, su portería a la izquierda y su banda derecha abajo (como el resto de la sala). */
const px = (x: number) => x * 10;
const py = (y: number) => (ANCHO - y) * 10;

type SueleLados = { L: Suele | null; V: Suele | null };
type Dato = { t: string; v: number | null; s: number | null; ayuda: string; /** Jugadores de la línea (los anchos). */ n?: number | null };

/**
 * El ancho de una línea (07/12/2026, jueces: «ANCHO DEL MEDIO 5 m · suele 42 m»):
 * sólo con 3 jugadores o más (lo filtra lib/sala/lineas.ts) y comparado con lo
 * que suele sólo si la línea tiene hoy los mismos jugadores que de media. Si
 * el número no coincide, ni la cifra ni la diferencia: es otro dibujo.
 */
function ancho(t: string, k: "anchoDef" | "anchoMed", c: CifrasLineas, s: CifrasLineas | null, ayuda: string): Dato | null {
  const v = c[k];
  if (v == null) return null;
  const nk = k === "anchoDef" ? "nDef" : "nMed";
  const comparable = anchoComparable(c, s, k);
  if (s?.[k] != null && s?.[nk] != null && !comparable) return null;
  return { t, v, s: comparable ? s![k] : null, ayuda, n: c[nk] ?? null };
}

/** Las cifras de cada fase, con lo que significa cada una (el título de la tarjeta). */
function datosDe(fase: Fase, c: CifrasLineas, s: CifrasLineas | null): Dato[] {
  const d: (Dato | null)[] =
    fase === "con"
      ? [
          /* 07/12/2026 (juez de fútbol): «centrales 43 m» aquí y «primera línea 42 m» en Estructura: cada título dice qué mide. */
          { t: "Centrales (altura)", v: c.def, s: s?.def ?? null, ayuda: "Sólo los centrales (los de atrás por el carril central, sin laterales): metros desde su portería a los que tocan el balón. No es la «primera línea» de la Estructura, que cuenta a todos los que sacan el balón." },
          { t: "Centrales – medio", v: c.defMed, s: s?.defMed ?? null, ayuda: "Metros entre los centrales y la línea de medios." },
          { t: "Medio – delantera", v: c.medDel, s: s?.medDel ?? null, ayuda: "Metros entre la línea de medios y la delantera (extremos y puntas)." },
          { t: "Largo del equipo", v: c.bloque, s: s?.bloque ?? null, ayuda: "De los centrales a la delantera: la suma de las dos distancias." },
          ancho("Ancho de la defensa", "anchoDef", c, s, "De lateral a lateral: cuánto abren el campo. Sólo con 3 defensas o más."),
          ancho("Ancho del medio", "anchoMed", c, s, "Del medio más a la derecha al más a la izquierda. Sólo con 3 medios o más."),
        ]
      : [
          { t: "Altura del bloque", v: c.altura, s: s?.altura ?? null, ayuda: "La mitad de sus acciones defensivas pasan por detrás de esta altura y la otra mitad por delante." },
          { t: "Hasta dónde presiona", v: c.presion, s: s?.presion ?? null, ayuda: "Sólo 2 de cada 10 acciones defensivas pasan por delante de esta altura: su presión más alta habitual." },
          { t: "Largo del bloque", v: c.largo, s: s?.largo ?? null, ayuda: "Lo que ocupa la franja donde pasan 6 de cada 10 acciones defensivas. Más corto = más junto." },
          { t: "Centrales (altura)", v: c.def, s: s?.def ?? null, ayuda: "Metros desde su portería a los que defienden sus centrales." },
        ];
  return d.filter((x): x is Dato => !!x && x.v != null);
}

export function LineasBloque({ p, t, v, suele }: { p: Partido; t: number; v: Ventana; suele?: SueleLados }) {
  const [fase, setFase] = useState<Fase>("con");
  const hoy = useMemo(() => {
    const f = { desde: v.desde, hasta: Math.min(v.hasta, t), parte: v.parte };
    return { L: lineasDe(p, "L", f, fase), V: lineasDe(p, "V", f, fase) };
  }, [p, t, v.desde, v.hasta, v.parte, fase]);
  const partes = useMemo(() => lineasPorParte(p, t, fase), [p, t, fase]);

  if (!hoy.L.jugadores.length && !hoy.V.jugadores.length) return null;
  const orden: Lado[] = p.nuestro === "V" ? ["V", "L"] : ["L", "V"];
  const nSuele = Math.max(suele?.L?.n ?? 0, suele?.V?.n ?? 0);
  const frases = orden
    .map((l) => ({ l, texto: conclusion(cifras(hoy[l]), suele?.[l]?.c[fase] ?? null, p.nuestro === l, nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre), fase) }))
    .filter((x): x is { l: Lado; texto: string } => !!x.texto);

  return (
    <Panel
      id="sala-lineas"
      titulo="Líneas y bloque"
      detalle={
        <>
          <b style={{ color: S.oro }}>Aproximado</b>: sale de dónde tocan el balón o defienden (evento a evento de Opta), no de tracking. Metros desde su propia portería · {v.nombre}.
        </>
      }
      derecha={
        <div className="flex min-w-0 flex-wrap gap-1.5" role="group" aria-label="Con o sin balón">
          {FASES.map((m) => (
            <Pastilla key={m.k} activa={fase === m.k} onClick={() => setFase(m.k)} titulo={m.d}>
              {m.t}
            </Pastilla>
          ))}
        </div>
      }
    >
      {frases.length > 0 && (
        <div className="grid gap-1">
          {frases.map((f) => (
            <p key={f.l} className="flex min-w-0 flex-wrap items-center gap-x-2 text-[16px] font-semibold leading-snug" style={{ color: S.texto }}>
              <span className="shrink-0">
                <NombreEquipo p={p} l={f.l} lado={18} />
              </span>
              <span className="min-w-0">{f.texto}</span>
            </p>
          ))}
        </div>
      )}

      <ComoSeLee fase={fase} nSuele={nSuele} />

      <div className="mt-3 grid min-w-0 gap-4 lg:grid-cols-2">
        {orden.map((l) => (
          <Equipo key={l} p={p} l={l} fase={fase} hoy={hoy[l]} suele={suele?.[l]?.c[fase] ?? null} nSuele={suele?.[l]?.n ?? 0} />
        ))}
      </div>

      <PorPartes p={p} partes={partes} orden={orden} fase={fase} />

      <EstructuraSala p={p} t={t} v={v} orden={orden} />
    </Panel>
  );
}

/*
| LA ESTRUCTURA (04/12/2026, el analista): con balón, la base y los que se meten
| entre líneas por su ubicación; sin balón, las líneas según el bloque. De uno
| de los dos equipos (se elige), con el otro como referencia.
*/
function EstructuraSala({ p, t, v, orden }: { p: Partido; t: number; v: Ventana; orden: Lado[] }) {
  const [lado, setLado] = useState<Lado>(orden[1] ?? "V");
  const e = useMemo(() => estructuraDe(p, lado, { hasta: Math.min(v.hasta, t), parte: v.parte }), [p, lado, t, v.hasta, v.parte]);
  const otroLado: Lado = lado === "L" ? "V" : "L";
  const eOtro = useMemo(() => estructuraDe(p, otroLado, { hasta: Math.min(v.hasta, t), parte: v.parte }), [p, otroLado, t, v.hasta, v.parte]);
  /* La altura de los centrales solos (Líneas y bloque, con balón), para decir por qué no es la de la primera línea. */
  const centrales = useMemo(() => lineasDe(p, lado, { desde: 0, hasta: Math.min(v.hasta, t), parte: v.parte }, "con").lineas.def?.x ?? null, [p, lado, t, v.hasta, v.parte]);
  const nombreDe = (l: Lado) => nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre);
  if (!e.jugadores.length) return null;
  return (
    <section className="mt-5 border-t pt-4" style={{ borderColor: S.borde }} aria-label="Estructura: alturas con balón y bloques sin balón">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <p className="text-[12px] font-semibold uppercase tracking-[0.16em]" style={{ color: S.oro }}>
          Estructura · cuatro alturas con balón y bloques sin balón
        </p>
        <div className="ml-auto flex flex-wrap gap-1.5" role="group" aria-label="Equipo">
          {orden.map((l) => (
            <Pastilla key={l} activa={lado === l} onClick={() => setLado(l)} titulo={`La estructura de ${nombreDe(l)}`}>
              {nombreDe(l)}
            </Pastilla>
          ))}
        </div>
      </div>
      <EstructuraEquipo e={e} nombre={nombreDe(lado)} nosotros={p.nuestro === lado} contra={{ nombre: nombreDe(otroLado), e: eOtro, rotulo: `${nombreDe(otroLado)}, mismo partido` }} centrales={centrales} />
    </section>
  );
}

export function ComoSeLee({ fase, nSuele }: { fase: Fase; nSuele: number }) {
  return (
    <details className="mt-2 rounded-lg px-3 py-2 text-[13.5px] leading-6" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}`, color: S.suave }}>
      <summary className="cursor-pointer font-semibold" style={{ color: S.texto }}>
        Cómo se lee
      </summary>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        <li>Cada círculo es un jugador, con su dorsal, en el punto central de sus acciones {fase === "con" ? "con balón" : "defensivas"} (la mediana: la mitad de sus acciones por delante y la mitad por detrás). Cuenta el jugador con {fase === "sin" ? 4 : 5} acciones o más. El portero no entra.</li>
        <li>Las líneas salen de <b>dónde juega cada uno</b> en este partido, no de su puesto: ordenados de atrás adelante por el centro de todas sus acciones, se reparten en tres líneas lo más juntas posible (atrás de 3 a 6). Los <b>centrales</b> son los de la línea de atrás por el carril central; los <b>laterales</b> (círculo con trazo) van por fuera y no cuentan para la altura de la defensa.</li>
        {fase === "con" ? (
          <li>
            <b>Con balón</b>: las barras verticales son los centrales, el medio y la delantera, con su altura arriba; abajo, los metros entre ellas. «Largo del equipo» va de los centrales a la delantera. Se ve cómo se coloca para atacar.
          </li>
        ) : (
          <li>
            <b>Sin balón</b>: por jugador hay pocas acciones defensivas (un delantero que repliega aparece detrás del medio), así que se mide el equipo entero. La franja sombreada es donde pasan 6 de cada 10 de sus acciones defensivas. La raya del centro marca la altura del bloque; el borde de delante, hasta dónde presiona.
          </li>
        )}
        <li>Fuera de la cuenta: los saques de banda y de puerta, y los 12 s que siguen a cada córner, porque con todos en el área nadie está en su sitio.</li>
        {nSuele > 0 && <li>Raya discontinua y «suele»: la media de sus {nSuele} últimos partidos de Opta.</li>}
      </ul>
    </details>
  );
}

export function Equipo({ p, l, fase, hoy, suele, nSuele = 0 }: { p: Partido; l: Lado; fase: Fase; hoy: Lineas; suele: CifrasLineas | null; nSuele?: number }) {
  const color = l === "L" ? p.local.color : p.visitante.color;
  const c = cifras(hoy);
  if (!hoy.jugadores.length) return null;
  const datos = datosDe(fase, c, suele);
  const arriba = 80;
  const nombre = nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre);
  /* Lo que se pinta de cada fase: con balón, las tres líneas; sin balón, la franja del equipo y los centrales. */
  const barras: { k: string; x: number; rot: string; fila: number; desde: number; hasta: number }[] = [];
  if (fase === "con") {
    const fila: Record<string, number> = { def: 0, med: 1, del: 0 };
    (["def", "med", "del"] as const).forEach((k) => {
      const d = hoy.lineas[k];
      if (!d) return;
      const suyos = hoy.jugadores.filter((j) => j.linea === k && (k !== "def" || j.papel === "central"));
      const ys = suyos.map((j) => j.y);
      barras.push({ k, x: d.x, rot: `${k === "def" ? "CEN" : k === "med" ? "MED" : "DEL"} ${m0(d.x)}`, fila: fila[k], desde: Math.min(...ys), hasta: Math.max(...ys) });
    });
  } else if (hoy.lineas.def) {
    const cs = hoy.jugadores.filter((j) => j.papel === "central").map((j) => j.y);
    if (cs.length) barras.push({ k: "def", x: hoy.lineas.def.x, rot: `CEN ${m0(hoy.lineas.def.x)}`, fila: 0, desde: Math.min(...cs), hasta: Math.max(...cs) });
  }
  const eq = hoy.equipo;
  const suelePos: number[] = fase === "con" ? [suele?.def, suele?.med, suele?.del].filter((x): x is number => x != null) : [suele?.altura, suele?.def].filter((x): x is number => x != null);
  const resumen = fase === "con" ? barras.map((b) => b.rot.replace("CEN", "centrales").replace("MED", "medio").replace("DEL", "delantera")).join(", ") : eq ? `bloque a ${m0(eq.p50)}, presión hasta ${m0(eq.p80)}` : "";

  return (
    <div className="min-w-0 rounded-xl p-3" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}` }}>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
        <NombreEquipo p={p} l={l} lado={18} />
        <span className="text-[12px]" style={{ color: S.tenue }}>
          {hoy.acciones} acciones · {hoy.jugadores.length} jugadores
        </span>
      </div>
      <svg viewBox={`-20 ${-arriba - 10} 1090 ${680 + arriba + 70}`} className="mt-2 block h-auto w-full" role="img" aria-label={`${nombre}, ${fase === "con" ? "con balón" : "sin balón"}: ${resumen}`}>
        <rect x="0" y="0" width="1050" height="680" fill="#082A1F" />
        <LineasCampo />
        <text x="8" y="668" fontSize="20" fill="#fff" fillOpacity="0.5">su portería</text>
        <text x="1042" y="668" textAnchor="end" fontSize="20" fill="#fff" fillOpacity="0.5">ataca →</text>
        {/* Sin balón: la franja donde pasan 6 de cada 10 acciones defensivas y la altura del bloque. */}
        {fase === "sin" && eq && (
          <g>
            <rect x={px(eq.p20)} y="0" width={px(eq.p80 - eq.p20)} height="680" fill={color} fillOpacity="0.22" />
            <line x1={px(eq.p20)} y1="0" x2={px(eq.p20)} y2="680" stroke={color} strokeWidth="3" strokeOpacity="0.6" />
            <line x1={px(eq.p80)} y1="0" x2={px(eq.p80)} y2="680" stroke={color} strokeWidth="5" />
            <line x1={px(eq.p50)} y1="0" x2={px(eq.p50)} y2="680" stroke="#fff" strokeWidth="4" />
            <text x={px(eq.p50)} y="-50" textAnchor="middle" fontSize="28" fontWeight="800" fill={S.texto}>
              BLOQUE {m0(eq.p50)}
            </text>
            <text x={px(eq.p80)} y="-14" textAnchor="middle" fontSize="26" fontWeight="800" fill={S.oro}>
              PRESIÓN {m0(eq.p80)}
            </text>
            <title>{`6 de cada 10 acciones defensivas, entre ${m0(eq.p20)} y ${m0(eq.p80)} de su portería`}</title>
          </g>
        )}
        {/* Lo que suele: rayas discontinuas. */}
        {suelePos.map((sx, i) => (
          <line key={`s${i}`} x1={px(sx)} y1="6" x2={px(sx)} y2="674" stroke="#fff" strokeOpacity="0.5" strokeWidth="3" strokeDasharray="12 10">
            <title>{`suele: ${m0(sx)}`}</title>
          </line>
        ))}
        {barras.map((b) => (
          <g key={b.k}>
            <rect x={px(b.x) - 5} y={py(b.hasta) - 26} width="10" height={Math.max(10, (b.hasta - b.desde) * 10) + 52} rx="5" fill={color} fillOpacity="0.85" />
            <text x={px(b.x)} y={fase === "sin" ? -14 : b.fila ? -50 : -14} textAnchor="middle" fontSize="28" fontWeight="800" fill={S.texto}>
              {b.rot}
            </text>
          </g>
        ))}
        {hoy.jugadores.map((j) => {
          const dorsal = p.jugadores.get(j.id)?.dorsal ?? "";
          const lateral = j.papel === "lateral";
          return (
            <g key={j.id}>
              <circle cx={px(j.x)} cy={py(j.y)} r="17" fill={lateral ? "none" : "#04131c"} stroke={color} strokeWidth="4" strokeDasharray={lateral ? "6 4" : undefined} />
              <text x={px(j.x)} y={py(j.y) + 7} textAnchor="middle" fontSize="19" fontWeight="800" fill="#fff">
                {dorsal}
              </text>
              <title>{`${rotuloJugador(p, j.id) || "?"} · ${PAPEL[j.papel]} · ${m0(j.x)} de su portería · ${j.n} acciones`}</title>
            </g>
          );
        })}
        {/* Con balón: los metros entre líneas, abajo. Sin balón: el largo de la franja. */}
        {(fase === "con"
          ? ([
              [hoy.lineas.def?.x, hoy.lineas.med?.x, c.defMed],
              [hoy.lineas.med?.x, hoy.lineas.del?.x, c.medDel],
            ] as [number | undefined, number | undefined, number | null][])
          : eq
            ? ([[eq.p20, eq.p80, eq.p80 - eq.p20]] as [number, number, number][])
            : []
        ).map(([xa, xb, dist], i) => {
          if (dist == null || xa == null || xb == null) return null;
          const y = 712;
          return (
            <g key={i}>
              <line x1={px(xa)} y1={y - 22} x2={px(xb)} y2={y - 22} stroke={S.oro} strokeWidth="3" />
              <line x1={px(xa)} y1={y - 32} x2={px(xa)} y2={y - 12} stroke={S.oro} strokeWidth="3" />
              <line x1={px(xb)} y1={y - 32} x2={px(xb)} y2={y - 12} stroke={S.oro} strokeWidth="3" />
              <text x={(px(xa) + px(xb)) / 2} y={y + 14} textAnchor="middle" fontSize="28" fontWeight="800" fill={S.oro}>
                {m0(dist)}
              </text>
            </g>
          );
        })}
      </svg>
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {datos.map((d) => {
          /* 07/12/2026: la diferencia, con las cifras redondeadas que se ven (43 − 38 = +5, no «+4»). */
          const dif = d.s != null && d.v != null ? difRedondeada(d.v, d.s) : null;
          return (
            <div key={d.t} title={d.ayuda} className="min-w-0 rounded-lg px-2.5 py-1.5" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}` }}>
              <dt className="text-[12px] font-bold uppercase tracking-[0.1em]" style={{ color: S.tenue }}>{d.t}</dt>
              <dd className="font-mono text-[24px] font-bold leading-tight tabular-nums" style={{ color: S.texto }}>{m0(d.v!)}</dd>
              {d.s != null && dif != null && (
                <dd className="text-[13px] leading-snug" style={{ color: S.tenue }}>
                  suele {m0(d.s)} · <b style={{ color: Math.abs(dif) >= UMBRAL_M ? S.oro : S.suave }}>{signo(dif)}</b>
                  {d.n != null && ` · ${d.n} jug.`}
                </dd>
              )}
              {d.s == null && d.n != null && (
                <dd className="text-[13px] leading-snug" style={{ color: S.tenue }}>
                  {d.n} jugadores
                </dd>
              )}
            </div>
          );
        })}
      </dl>
      {/* 11/12/2026 (fútbol y análisis): de dónde sale «suele», bajo las tarjetas, y aviso de muestra corta. */}
      {(nSuele > 0 || hoy.acciones < 15 * 3) && (
        <p className="mt-1.5 text-[12px] leading-snug" style={{ color: S.tenue }}>
          {nSuele > 0 && <>suele = media de sus {nSuele === 1 ? "último partido" : `${nSuele} últimos partidos`} de Opta · en dorado, lo que se aparta {UMBRAL_M} m o más</>}
          {hoy.acciones < 15 * 3 && <>{nSuele > 0 ? " · " : ""}<b style={{ color: S.oro }}>tendencia</b>: menos de 15 acciones por línea</>}
        </p>
      )}
    </div>
  );
}

/** 1.ª parte contra 2.ª: con balón, de los centrales a la delantera; sin balón, la franja de sus acciones defensivas. */
export function PorPartes({ p, partes, orden, fase }: { p: Partido; partes: ReturnType<typeof lineasPorParte>; orden: Lado[]; fase: Fase }) {
  /* De cada equipo y parte: dónde empieza y acaba el bloque y la marca del medio (o de la altura). */
  const tramo = (r: Lineas | null) => {
    if (!r) return null;
    if (fase === "con") {
      const a = r.lineas.def?.x, b = r.lineas.del?.x;
      return a != null && b != null && r.bloque != null ? { a, b, m: r.lineas.med?.x ?? null, largo: r.bloque } : null;
    }
    return r.equipo ? { a: r.equipo.p20, b: r.equipo.p80, m: r.equipo.p50, largo: r.equipo.p80 - r.equipo.p20 } : null;
  };
  const filas = partes.map((x) => ({ etiqueta: x.etiqueta, L: tramo(x.L), V: tramo(x.V) }));
  const hay = filas.filter((x) => x.L || x.V).length;
  if (hay < 2) return null;
  const color = (l: Lado) => (l === "L" ? p.local.color : p.visitante.color);
  const nombre = (l: Lado) => nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre);
  const frases = orden.flatMap((l) => {
    const [a, b] = [filas[0][l], filas[1][l]];
    if (!a || !b) return [];
    /* Con las cifras que se ven entre paréntesis (redondeadas). */
    const dl = Math.round(b.largo) - Math.round(a.largo);
    const dm = Math.round(b.m ?? 0) - Math.round(a.m ?? 0);
    const que = Math.abs(dl) < 3 ? "parecido" : dl > 0 ? `${m0(Math.abs(dl))} más largo` : `${m0(Math.abs(dl))} más corto`;
    const donde = fase === "sin" && Math.abs(dm) >= 3 ? `, ${m0(Math.abs(dm))} más ${dm > 0 ? "arriba" : "abajo"}` : "";
    return [`${nombre(l)}: en la 2.ª, el ${fase === "con" ? "equipo" : "bloque"} ${que}${donde} (${m0(a.largo)} → ${m0(b.largo)})`];
  });
  /* Ancho de 1500 unidades: a todo el ancho del panel la letra queda en ~14 px. */
  const W = 1500, alto = 26, gap = 18, x0 = 150;
  const xv = (m: number) => x0 + (m / LARGO) * (W - x0 - 10);
  const H = filas.length * (orden.length * (alto + 6) + gap) + 40;
  return (
    <div className="mt-4 min-w-0">
      <p className="text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: S.tenue }}>
        1.ª parte contra 2.ª · {fase === "con" ? "de los centrales a la delantera" : "la franja donde defiende"}
      </p>
      {frases.length > 0 && (
        <p className="mt-1 text-[14px]" style={{ color: S.suave }}>
          {frases.join(" · ")}.
        </p>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 block h-auto w-full" role="img" aria-label={frases.join(". ")}>
        {[0, 35, 52.5, 70, 105].map((m) => (
          <g key={m}>
            <line x1={xv(m)} y1="0" x2={xv(m)} y2={H - 30} stroke={S.linea} strokeWidth="1.5" strokeDasharray={m === 52.5 ? "6 6" : undefined} />
            <text x={xv(m)} y={H - 8} textAnchor="middle" fontSize="19" fill={S.tenue}>
              {m === 52.5 ? "medio campo" : `${m} m`}
            </text>
          </g>
        ))}
        {filas.map((f, i) => {
          const y0 = i * (orden.length * (alto + 6) + gap) + 4;
          return (
            <g key={f.etiqueta}>
              <text x="0" y={y0 + alto + 4} fontSize="21" fontWeight="700" fill={S.suave}>
                {f.etiqueta}
              </text>
              {orden.map((l, k) => {
                const r = f[l];
                if (!r) return null;
                const y = y0 + k * (alto + 6);
                return (
                  <g key={l}>
                    <rect x={xv(r.a)} y={y} width={Math.max(4, xv(r.b) - xv(r.a))} height={alto} rx="6" fill={color(l)} fillOpacity="0.8" />
                    {r.m != null && <line x1={xv(r.m)} y1={y - 3} x2={xv(r.m)} y2={y + alto + 3} stroke="#04131c" strokeWidth="4" />}
                    <text x={xv(r.b) + 8} y={y + alto / 2 + 7} fontSize="20" fontWeight="800" fill={S.texto}>
                      {m0(r.largo)}
                    </text>
                    <title>{`${f.etiqueta} · ${nombre(l)}: de ${m0(r.a)} a ${m0(r.b)}${r.m != null ? ` (${fase === "con" ? "medio" : "altura"} ${m0(r.m)})` : ""}`}</title>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px]" style={{ color: S.suave }}>
        {orden.map((l) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: color(l) }} />
            <NombreEquipo p={p} l={l} lado={14} />
          </span>
        ))}
        <span>{fase === "con" ? "raya oscura: el medio" : "raya oscura: la altura del bloque"} · metros desde su portería</span>
      </div>
    </div>
  );
}

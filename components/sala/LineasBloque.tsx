"use client";

/**
 * LÍNEAS Y BLOQUE EN LA SALA (30/11/2026, el analista: «¿tenemos en la app
 * las distancias de líneas? Si no, ¿podemos añadir ese análisis?»).
 *
 * Para los dos equipos: la altura de su defensa, medio y delantera, los metros
 * entre ellas, lo largo y ancho del bloque, con balón o sin él, hoy contra lo
 * que suele (sus 5 últimos partidos de Opta, sólo en los del Castilla) y por
 * tramos de 15′ (¿se estira?). APROXIMADO: sale del evento a evento (dónde
 * tocan el balón o defienden), no de tracking. Las cuentas, en lib/sala/lineas.ts.
 */

import { useMemo, useState } from "react";

import { Lineas as LineasCampo, NombreEquipo, Panel, Pastilla, S } from "@/components/sala/piezas";
import { ANCHO, LARGO, LINEAS, NOMBRE_LINEA, conclusion, cifras, lineasDe, lineasPorTramo, type CifrasLineas, type Linea, type Lineas, type Modo, type Suele } from "@/lib/sala/lineas";
import { nombreEquipoCorto, rotuloJugador, type Lado, type Partido, type Ventana } from "@/lib/sala/modelo";

const MODOS: { k: Modo; t: string; d: string }[] = [
  { k: "con", t: "Con balón", d: "pases, conducciones, regates, remates y toques" },
  { k: "sin", t: "Sin balón", d: "entradas, intercepciones, recuperaciones, despejes, duelos defensivos y protecciones del balón" },
  { k: "todas", t: "Todas", d: "con y sin balón juntas" },
];
const ROTULO: Record<Linea, string> = { def: "DEF", med: "MED", del: "DEL" };

const m0 = (v: number) => `${Math.round(v)} m`;
const signo = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.round(Math.abs(d))} m`;
/* Px de la lámina: 10 px por metro, su portería a la izquierda y su banda derecha abajo (como el resto de la sala). */
const px = (x: number) => x * 10;
const py = (y: number) => (ANCHO - y) * 10;

type SueleLados = { L: Suele | null; V: Suele | null };

export function LineasBloque({ p, t, v, suele }: { p: Partido; t: number; v: Ventana; suele?: SueleLados }) {
  const [modo, setModo] = useState<Modo>("con");
  const hoy = useMemo(() => {
    const f = { desde: v.desde, hasta: Math.min(v.hasta, t), parte: v.parte };
    return { L: lineasDe(p, "L", f, modo), V: lineasDe(p, "V", f, modo) };
  }, [p, t, v.desde, v.hasta, v.parte, modo]);
  const tramos = useMemo(() => lineasPorTramo(p, t, modo), [p, t, modo]);

  if (!hoy.L.jugadores.length && !hoy.V.jugadores.length) return null;
  const orden: Lado[] = p.nuestro === "V" ? ["V", "L"] : ["L", "V"];
  const nSuele = Math.max(suele?.L?.n ?? 0, suele?.V?.n ?? 0);
  const frases = orden
    .map((l) => {
      const c = cifras(hoy[l]);
      const s = suele?.[l]?.c[modo] ?? null;
      return { l, texto: conclusion(c, s, p.nuestro === l, nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre), modo) };
    })
    .filter((x): x is { l: Lado; texto: string } => !!x.texto);

  return (
    <Panel
      id="sala-lineas"
      titulo="Líneas y bloque"
      detalle={
        <>
          <b style={{ color: S.oro }}>Aproximado</b>: dónde tocan el balón o defienden los jugadores de cada línea (la mediana de sus acciones del evento a evento de Opta); no es tracking. Línea por el puesto de Opta, sin el portero. Metros desde su portería; ataca hacia la derecha · {v.nombre}.
        </>
      }
      derecha={
        <div className="flex min-w-0 flex-wrap gap-1.5" role="group" aria-label="Con o sin balón">
          {MODOS.map((m) => (
            <Pastilla key={m.k} activa={modo === m.k} onClick={() => setModo(m.k)} titulo={m.d}>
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
      <p className="mt-1 text-[13px]" style={{ color: S.tenue }}>
        {MODOS.find((m) => m.k === modo)?.t}: {MODOS.find((m) => m.k === modo)?.d}. Cuenta el jugador con {modo === "sin" ? 4 : 5} acciones o más; fuera los saques y los 12 s tras cada córner.
        {modo === "sin" && " Sin balón hay pocas acciones por jugador: es orientativo."}
        {nSuele > 0 && ` «Suele» = media de sus ${nSuele} últimos partidos de Opta.`}
      </p>

      <div className="mt-3 grid min-w-0 gap-4 lg:grid-cols-2">
        {orden.map((l) => (
          <Equipo key={l} p={p} l={l} hoy={hoy[l]} suele={suele?.[l]?.c[modo] ?? null} />
        ))}
      </div>

      <Evolucion p={p} tramos={tramos} orden={orden} />
    </Panel>
  );
}

function Equipo({ p, l, hoy, suele }: { p: Partido; l: Lado; hoy: Lineas; suele: CifrasLineas | null }) {
  const color = l === "L" ? p.local.color : p.visitante.color;
  const c = cifras(hoy);
  if (!hoy.jugadores.length) return null;
  const datos: { t: string; v: number | null; s: number | null; alto?: boolean }[] = [
    { t: "Altura de la defensa", v: c.def, s: suele?.def ?? null, alto: true },
    { t: "Defensa – medio", v: c.defMed, s: suele?.defMed ?? null },
    { t: "Medio – delantera", v: c.medDel, s: suele?.medDel ?? null },
    { t: "Largo del bloque", v: c.bloque, s: suele?.bloque ?? null },
    { t: "Ancho de la defensa", v: c.anchoDef, s: suele?.anchoDef ?? null },
    { t: "Ancho del medio", v: c.anchoMed, s: suele?.anchoMed ?? null },
  ].filter((d) => d.v != null);
  const arriba = 80;
  return (
    <div className="min-w-0 rounded-xl p-3" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}` }}>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
        <NombreEquipo p={p} l={l} lado={18} />
        <span className="text-[12px]" style={{ color: S.tenue }}>
          {hoy.acciones} acciones · {hoy.jugadores.length} jugadores
        </span>
      </div>
      <svg viewBox={`-20 ${-arriba - 10} 1090 ${680 + arriba + 70}`} className="mt-2 block h-auto w-full" role="img" aria-label={`Líneas de ${nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre)}: ${LINEAS.map((k) => (hoy.lineas[k] ? `${NOMBRE_LINEA[k]} a ${m0(hoy.lineas[k]!.x)}` : "")).filter(Boolean).join(", ")}`}>
        <rect x="0" y="0" width="1050" height="680" fill="#082A1F" />
        <LineasCampo />
        {/* Lo que suele: la raya discontinua de cada línea. */}
        {suele &&
          LINEAS.map((k) => {
            const sx = suele[k];
            return sx == null ? null : (
              <line key={`s${k}`} x1={px(sx)} y1="6" x2={px(sx)} y2="674" stroke="#fff" strokeOpacity="0.55" strokeWidth="3" strokeDasharray="12 10">
                <title>{`${NOMBRE_LINEA[k]}: suele a ${m0(sx)}`}</title>
              </line>
            );
          })}
        {/* Las tres líneas de hoy, del jugador más a la derecha al más a la izquierda. */}
        {LINEAS.map((k) => {
          const d = hoy.lineas[k];
          if (!d) return null;
          return (
            <g key={k}>
              <rect x={px(d.x) - 5} y={py(d.hasta) - 26} width="10" height={Math.max(10, (d.hasta - d.desde) * 10) + 52} rx="5" fill={color} fillOpacity="0.85" />
              {/* El del medio, una fila más arriba: con 7 m entre líneas los rótulos se pisaban. */}
              <text x={px(d.x)} y={k === "med" ? -50 : -14} textAnchor="middle" fontSize="30" fontWeight="800" fill={S.texto}>
                {ROTULO[k]} {m0(d.x)}
              </text>
            </g>
          );
        })}
        {/* Los jugadores en su mediana, con el dorsal. */}
        {hoy.jugadores.map((j) => {
          const dorsal = p.jugadores.get(j.id)?.dorsal ?? "";
          return (
            <g key={j.id}>
              <circle cx={px(j.x)} cy={py(j.y)} r="17" fill="#04131c" stroke={color} strokeWidth="4" />
              <text x={px(j.x)} y={py(j.y) + 7} textAnchor="middle" fontSize="19" fontWeight="800" fill="#fff">
                {dorsal}
              </text>
              <title>{`${rotuloJugador(p, j.id) || "?"} · ${NOMBRE_LINEA[j.linea]} · ${m0(j.x)} de su portería · ${j.n} acciones`}</title>
            </g>
          );
        })}
        {/* Los metros entre líneas y lo largo del bloque, abajo. */}
        {(
          [
            ["def", "med", c.defMed, 712],
            ["med", "del", c.medDel, 712],
          ] as [Linea, Linea, number | null, number][]
        ).map(([a, b, dist, y]) => {
          const xa = hoy.lineas[a]?.x;
          const xb = hoy.lineas[b]?.x;
          if (dist == null || xa == null || xb == null) return null;
          return (
            <g key={a + b}>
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
          const dif = d.s != null && d.v != null ? d.v - d.s : null;
          return (
            <div key={d.t} className="min-w-0 rounded-lg px-2.5 py-1.5" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}` }}>
              <dt className="text-[12px] font-bold uppercase tracking-[0.1em]" style={{ color: S.tenue }}>{d.t}</dt>
              <dd className="font-mono text-[24px] font-bold leading-tight tabular-nums" style={{ color: S.texto }}>{m0(d.v!)}</dd>
              {d.s != null && dif != null && (
                <dd className="text-[13px] leading-snug" style={{ color: S.tenue }}>
                  suele {m0(d.s)} · <b style={{ color: Math.abs(dif) >= 2 ? S.oro : S.suave }}>{signo(dif)}</b>
                </dd>
              )}
            </div>
          );
        })}
      </dl>
    </div>
  );
}

/** Por tramos de 15′: dónde empieza (defensa) y acaba (delantera) el bloque de cada uno, con el medio marcado. */
function Evolucion({ p, tramos, orden }: { p: Partido; tramos: ReturnType<typeof lineasPorTramo>; orden: Lado[] }) {
  const hay = tramos.filter((x) => x.L?.bloque != null || x.V?.bloque != null).length;
  if (hay < 2) return null;
  const W = 1000, H = 330, y0 = 40, alto = 240;
  /* El eje: de 0 a 105 m desde su portería, de abajo arriba. */
  const yv = (m: number) => y0 + alto - (m / LARGO) * alto;
  const col = W / tramos.length;
  const color = (l: Lado) => (l === "L" ? p.local.color : p.visitante.color);
  const primeros = orden.map((l) => ({ l, b: tramos.map((x) => x[l]?.bloque ?? null).filter((v): v is number => v != null) }));
  const estira = primeros
    .filter((x) => x.b.length >= 2)
    .map((x) => {
      const d = x.b[x.b.length - 1] - x.b[0];
      const n = nombreEquipoCorto(x.l === "L" ? p.local.nombre : p.visitante.nombre);
      return Math.abs(d) < 3 ? `${n}: el bloque, parecido de principio a fin (${m0(x.b[0])} → ${m0(x.b[x.b.length - 1])})` : `${n}: el bloque se ${d > 0 ? "estira" : "acorta"} ${m0(Math.abs(d))} (${m0(x.b[0])} → ${m0(x.b[x.b.length - 1])})`;
    });
  return (
    <div className="mt-4 min-w-0">
      <p className="text-[12px] font-bold uppercase tracking-[0.14em]" style={{ color: S.tenue }}>
        Por tramos de 15′ · de la defensa a la delantera
      </p>
      {estira.length > 0 && (
        <p className="mt-1 text-[14px]" style={{ color: S.suave }}>
          {estira.join(" · ")}. Con pocas acciones por tramo, mira la tendencia más que cada barra.
        </p>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 block h-auto w-full" role="img" aria-label="Altura y largo del bloque por tramos de 15 minutos">
        {[0, 35, 70, 105].map((m) => (
          <g key={m}>
            <line x1="44" y1={yv(m)} x2={W} y2={yv(m)} stroke={S.linea} strokeWidth="1.5" />
            <text x="38" y={yv(m) + 7} textAnchor="end" fontSize="20" fill={S.tenue}>
              {m}
            </text>
          </g>
        ))}
        {tramos.map((tr, i) => (
          <g key={tr.etiqueta}>
            <text x={i * col + col / 2 + 22} y={H - 12} textAnchor="middle" fontSize="22" fontWeight="700" fill={S.suave}>
              {tr.etiqueta}
            </text>
            {orden.map((l, k) => {
              const r = tr[l];
              const d = r?.lineas.def?.x, a = r?.lineas.del?.x, m = r?.lineas.med?.x;
              if (d == null || a == null || r?.bloque == null) return null;
              const x = i * col + col / 2 + 22 + (k ? 16 : -16);
              return (
                <g key={l}>
                  <line x1={x} y1={yv(d)} x2={x} y2={yv(a)} stroke={color(l)} strokeWidth="18" strokeLinecap="round" strokeOpacity="0.85" />
                  {m != null && <line x1={x - 13} y1={yv(m)} x2={x + 13} y2={yv(m)} stroke="#04131c" strokeWidth="4" />}
                  <text x={x} y={yv(a) - 14} textAnchor="middle" fontSize="19" fontWeight="800" fill={S.texto}>
                    {Math.round(r.bloque)}
                  </text>
                  <title>{`${tr.etiqueta} · ${nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre)}: defensa ${m0(d)}${m != null ? `, medio ${m0(m)}` : ""}, delantera ${m0(a)} · bloque ${m0(r.bloque)}`}</title>
                </g>
              );
            })}
          </g>
        ))}
        <text x="44" y="22" fontSize="18" fill={S.tenue}>
          metros desde su portería · el número, largo del bloque
        </text>
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px]" style={{ color: S.suave }}>
        {orden.map((l) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: color(l) }} />
            <NombreEquipo p={p} l={l} lado={14} />
          </span>
        ))}
        <span>raya oscura: el medio</span>
      </div>
    </div>
  );
}

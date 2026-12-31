"use client";

/**
 * LOS MAPAS DEL DIRECTO (14/11/2026, petición del analista: «más visual»).
 *
 * Debajo del marcador y del plan, con el evento a evento de
 * `opta:directo:<partido>` (`eventos`, `jugadores`; los cálculos en
 * `lib/opta-directo-mapas.ts`):
 *
 * 1. Territorio y mapa de calor de cada equipo (los dos atacando a la derecha).
 * 2. Red de pases de cada equipo (dorsal, tamaño = pases, línea = pases
 *    completados entre los dos).
 * 3. Remates de los dos en un campo (tamaño = xG) y la curva de xG por minuto.
 * 4. Robos y pérdidas de cada equipo, con su altura.
 * 5. Rendimiento individual: los destacados y la tabla; al pinchar un jugador,
 *    su ficha (su calor, sus pases y sus acciones).
 *
 * Todo con un tramo: el partido, cada parte o los últimos 15 minutos. El
 * equipo de la izquierda (`a`) es el de las tarjetas del directo.
 */

import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { useMemo, useState, type ReactNode } from "react";

import { CampoOpta, SOBRE_CESPED, type Proyecta } from "@/components/campo/CampoOpta";
import { ORO, tinta } from "@/components/data/graficas";
import { CASTILLA_OPTA, type TablaOpta } from "@/lib/opta";
import {
  MX,
  MY,
  alUltimoTercio,
  balonParado,
  zonaCorner,
  curvaXg,
  densidad,
  esToque,
  filtraTramo,
  leeEventos,
  leeJugadores,
  pierde,
  porPartes,
  porTercios,
  progresa,
  recupera,
  redPases,
  rendimientos,
  robosYPerdidas,
  territorio,
  tiros as tirosDe,
  xpv90,
  type Tiro,
  type AccionAbp,
  type EventoDirecto,
  type JugadorDirecto,
  type Rendimiento,
  type Tramo,
} from "@/lib/opta-directo-mapas";

import { RelievePartido } from "@/components/data/RelievePartido";
import { useFotosOpta } from "@/hooks/useFotosOpta";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { FotoRedonda } from "@/components/ui/FotoRedonda";

import { Botonera } from "./comun";

type Equipo = { teamId: string; nombre: string; color?: string; campo?: string };

const TRAMOS: { clave: Tramo; nombre: string }[] = [
  { clave: "todo", nombre: "Partido" },
  { clave: "1", nombre: "1.ª parte" },
  { clave: "2", nombre: "2.ª parte" },
  { clave: "ultimos15", nombre: "Últimos 15′" },
];

/* Sobre el césped: el de la izquierda en oro (o el Castilla), el otro en rojo claro. */
const COLOR_A = SOBRE_CESPED.nuestro;
const COLOR_B = SOBRE_CESPED.rival;

const pct = (v: number | null | undefined) => (v == null ? "–" : `${Math.round(v * 100)} %`);
const dec = (v: number, n = 2) => v.toFixed(n).replace(".", ",");

const PUESTO: Record<string, string> = { Goalkeeper: "portero", Defender: "defensa", Midfielder: "centrocampista", Attacker: "delantero", Forward: "delantero", Substitute: "suplente" };
const puesto = (p: string) => PUESTO[p] ?? p.toLowerCase();

const apellido = (n: string) => {
  const p = n.trim().split(/\s+/);
  return p.length > 1 ? p.slice(1).join(" ") : n;
};

/* ------------------------------ calor ------------------------------ */

/** La densidad como imagen (una celda = un píxel; el navegador la suaviza al estirarla). */
function imagenCalor(malla: number[], max: number, rgb: string): string {
  if (typeof document === "undefined" || max <= 0) return "";
  const lienzo = document.createElement("canvas");
  lienzo.width = MX;
  lienzo.height = MY;
  const c = lienzo.getContext("2d");
  if (!c) return "";
  const img = c.createImageData(MX, MY);
  const [r, g, b] = rgb.split(",").map(Number);
  for (let j = 0; j < MY; j++)
    for (let i = 0; i < MX; i++) {
      /* La fila de arriba de la imagen es y = 100 (la banda izquierda del que ataca, arriba). */
      const v = malla[(MY - 1 - j) * MX + i] / max;
      const o = (j * MX + i) * 4;
      img.data[o] = r;
      img.data[o + 1] = g;
      img.data[o + 2] = b;
      img.data[o + 3] = Math.round(Math.min(1, Math.pow(v, 1.15)) * 235);
    }
  c.putImageData(img, 0, 0);
  return lienzo.toDataURL();
}

function Calor({ ev, rgb, etiqueta, maxAlto = 300, tope }: { ev: EventoDirecto[]; rgb: string; etiqueta: string; maxAlto?: number; tope?: number }) {
  const { malla, max, toques } = useMemo(() => densidad(ev), [ev]);
  const href = useMemo(() => imagenCalor(malla, tope ?? max, rgb), [malla, max, tope, rgb]);
  return (
    <CampoOpta ariaLabel={etiqueta} maxAlto={maxAlto}>
      {(p) => {
        const [ax, ay] = p(0, 100);
        const [bx, by] = p(100, 0);
        return (
          <>
            {href && toques > 0 && (
              <image href={href} x={Math.min(ax, bx)} y={Math.min(ay, by)} width={Math.abs(bx - ax)} height={Math.abs(by - ay)} preserveAspectRatio="none" style={{ pointerEvents: "none" }} />
            )}
            <Sentido p={p} />
          </>
        );
      }}
    </CampoOpta>
  );
}

function Sentido({ p }: { p: Proyecta }) {
  const [x1, y1] = p(42, 3);
  const [x2] = p(58, 3);
  return (
    <g style={{ pointerEvents: "none" }}>
      <line x1={x1} y1={y1 + 8} x2={x2} y2={y1 + 8} style={{ stroke: "rgba(255,255,255,0.45)", strokeWidth: 4 }} />
      <polygon points={`${x2},${y1 + 8} ${x2 - 16},${y1} ${x2 - 16},${y1 + 16}`} style={{ fill: "rgba(255,255,255,0.45)" }} />
    </g>
  );
}

const RGB_A = "242,201,76";
const RGB_B = "255,122,122";

/* ------------------------------ red ------------------------------ */

function Red({
  ev,
  tramo,
  equipo,
  jugadores,
  color,
  elegido,
  alElegir,
}: {
  ev: EventoDirecto[];
  tramo: Tramo;
  equipo: Equipo;
  jugadores: Map<string, JugadorDirecto>;
  color: string;
  elegido: string;
  alElegir: (id: string) => void;
}) {
  const red = useMemo(() => redPases(ev, equipo.teamId), [ev, equipo.teamId]);
  /* El once inicial (con los cambios se amontonan los puntos); si Opta aún no dice quién salió de inicio, los 11 que más la mueven. */
  const nodos = useMemo(() => {
    /* En el partido entero, el once inicial; en un tramo, los once que más la han movido en él (los que están en el campo). */
    const titulares = red.nodos.filter((n) => jugadores.get(n.id)?.titular);
    const base = tramo === "todo" && titulares.length >= 7 ? titulares : red.nodos;
    return [...base].sort((a, b) => b.pases + b.recibe - (a.pases + a.recibe)).slice(0, 11);
  }, [red, jugadores, tramo]);
  const dentro = new Set(nodos.map((n) => n.id));
  const minimo = red.pases > 120 ? 3 : 2;
  const enlaces = red.enlaces.filter((e) => e.n >= minimo && dentro.has(e.a) && dentro.has(e.b));
  const tope = Math.max(1, ...enlaces.map((e) => e.n));
  const topeN = Math.max(1, ...nodos.map((n) => n.pases));
  const sitio = new Map(nodos.map((n) => [n.id, n]));
  const pareja = [...enlaces].sort((a, b) => b.n - a.n)[0];
  const nombre = (id: string) => jugadores.get(id)?.nombre ?? "";
  const conDorsal = (id: string) => `${jugadores.get(id)?.dorsal ?? ""} ${apellido(nombre(id))}`.trim();
  /* Etiqueta encima si hay otro nodo justo debajo (no se pisan los nombres). */
  const arriba = new Set(
    nodos.filter((n) => nodos.some((m) => m.id !== n.id && Math.abs(m.x - n.x) < 9 && m.y < n.y && n.y - m.y < 12)).map((n) => n.id),
  );
  const masPasa = [...nodos].sort((x, y) => y.pases - x.pases)[0];

  if (nodos.length < 3) return <p className="text-xs text-white/50">Aún pocos pases para dibujar la red de {equipo.nombre}.</p>;
  return (
    <div className="min-w-0">
      <p className="mb-1 text-sm font-semibold" style={{ color }}>
        {equipo.nombre} · {red.pases} pases en juego
      </p>
      <CampoOpta ariaLabel={`Red de pases de ${equipo.nombre}`} maxAlto={300}>
        {(p) => (
          <>
            {enlaces.map((e) => {
              const a = sitio.get(e.a)!;
              const b = sitio.get(e.b)!;
              const [x1, y1] = p(a.x, a.y);
              const [x2, y2] = p(b.x, b.y);
              const suya = !elegido || e.a === elegido || e.b === elegido;
              return (
                <line
                  key={`${e.a}|${e.b}`}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  style={{ stroke: suya ? color : SOBRE_CESPED.tenue, strokeOpacity: suya ? 0.3 + (e.n / tope) * 0.55 : 0.12, strokeWidth: 2 + (e.n / tope) * 14, strokeLinecap: "round" }}
                >
                  <title>{`${nombre(e.a)} – ${nombre(e.b)}: ${e.n} pases completados`}</title>
                </line>
              );
            })}
            {nodos.map((n) => {
              const [cx, cy] = p(n.x, n.y);
              const j = jugadores.get(n.id);
              const marcado = elegido === n.id;
              const r = 15 + (n.pases / topeN) * 17;
              return (
                <g key={n.id} onClick={() => alElegir(marcado ? "" : n.id)} style={{ cursor: "pointer", opacity: elegido && !marcado ? 0.75 : 1 }}>
                  <circle cx={cx} cy={cy} r={r} style={{ fill: "#0E2A1B", stroke: marcado ? "#FFFFFF" : color, strokeWidth: marcado ? 6 : 3.5 }}>
                    <title>{`${j?.nombre ?? n.id}: ${n.pases} pases dados, ${n.recibe} recibidos`}</title>
                  </circle>
                  <text x={cx} y={cy + 8} textAnchor="middle" style={{ fill: "#FFFFFF", fontSize: 22, fontWeight: 800, pointerEvents: "none" }}>
                    {j?.dorsal || "·"}
                  </text>
                  <text x={cx} y={arriba.has(n.id) ? cy - r - 10 : cy + r + 22} textAnchor="middle" style={{ fill: "rgba(255,255,255,0.85)", fontSize: 18, fontWeight: 600, pointerEvents: "none" }}>
                    {apellido(j?.nombre ?? "")}
                  </text>
                </g>
              );
            })}
          </>
        )}
      </CampoOpta>
      {pareja && (
        <p className="mt-1 text-xs text-white/60">
          Pareja que más se asocia: <b className="text-white/85">{conDorsal(pareja.a)}</b> – <b className="text-white/85">{conDorsal(pareja.b)}</b> ({pareja.n} pases, en los dos sentidos)
          {masPasa ? <>; el que más pasa: <b className="text-white/85">{conDorsal(masPasa.id)}</b> ({masPasa.pases})</> : null}.
        </p>
      )}
    </div>
  );
}

/* ------------------------------ remates y xG ------------------------------ */

function Remates({ ts, a, b, jugadores, partido, fecha }: { ts: Tiro[]; a: Equipo; b: Equipo; jugadores: Map<string, JugadorDirecto>; partido?: string; fecha?: string }) {
  const [sel, setSel] = useState(-1);
  const t0 = ts[sel] ?? null;
  const quien = (id: string) => jugadores.get(id)?.nombre ?? "";
  return (
    <div className="min-w-0">
    <CampoOpta ariaLabel="Remates de los dos equipos" maxAlto={320}>
      {(p) => (
        <>
          {t0?.origen && (() => {
            const deA = t0.teamId === a.teamId;
            const q = (x: number, y: number) => (deA ? p(x, y) : p(100 - x, 100 - y));
            const [x1, y1] = q(t0.origen.x, t0.origen.y);
            const [x2, y2] = q(t0.origen.finX ?? t0.origen.x, t0.origen.finY ?? t0.origen.y);
            return <line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: "#FFFFFF", strokeWidth: 4, strokeDasharray: "10 6" }} />;
          })()}
          {ts.map((t, i) => {
            const deA = t.teamId === a.teamId;
            /* El de la izquierda ataca a la derecha; el otro, a la izquierda. */
            const [cx, cy] = deA ? p(t.x, t.y) : p(100 - t.x, 100 - t.y);
            const color = deA ? COLOR_A : COLOR_B;
            const r = 8 + Math.sqrt(t.xG ?? 0.01) * 42;
            return (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={r}
                onClick={() => setSel(sel === i ? -1 : i)}
                style={{ cursor: "pointer", opacity: t0 && sel !== i ? 0.45 : 1, fill: t.gol ? color : t.aPuerta ? `${color}55` : "transparent", stroke: t.gol ? "#FFFFFF" : color, strokeWidth: t.gol ? 4 : 3, strokeDasharray: t.aPuerta || t.gol ? undefined : "6 5" }}
              >
                <title>{`${t.minuto}′ ${jugadores.get(t.jugadorId)?.nombre ?? ""} (${deA ? a.nombre : b.nombre}): ${t.gol ? "GOL" : t.aPuerta ? "a puerta" : "fuera o tapado"}, xG ${dec(t.xG ?? 0)}`}</title>
              </circle>
            );
          })}
        </>
      )}
    </CampoOpta>
      <p className="mt-1 min-h-[2.5em] text-xs text-white/70">
        {t0
          ? `${t0.minuto}′ ${quien(t0.jugadorId)} (${t0.teamId === a.teamId ? a.nombre : b.nombre}): ${t0.gol ? "GOL" : t0.aPuerta ? "a puerta" : "fuera o tapado"}, xG ${dec(t0.xG ?? 0)}. ${t0.origen ? `Le llega de ${quien(t0.origen.jugadorId)} desde ${carril(t0.origen.y)} (línea blanca).` : "Sin pase previo: jugada individual, rechace o balón parado directo."}`
          : "Pincha un remate para ver quién lo tira, su xG, de dónde le llega el pase y su vídeo."}
      </p>
      {/* 18/11/2026: el vídeo del remate elegido (nuestro corte de B2 o ProVision en ese segundo). */}
      {t0 && partido && (
        <VideoOpta evento={{ partido, fecha: fecha ?? "", parte: t0.parte, segundo: t0.segundo }} tipo="shots" etiqueta={t0.gol ? "▶ Vídeo del gol en Opta" : "▶ Vídeo en Opta"} descripcion={`${t0.gol ? "Gol" : "Remate"} de ${quien(t0.jugadorId) || (t0.teamId === a.teamId ? a.nombre : b.nombre)}, ${t0.minuto}′`} />
      )}
    </div>
  );
}

/** El carril, desde quien ataca (Opta: y = 0 en su banda derecha). */
const carril = (y: number) => (y < 33.3 ? "la derecha" : y > 66.7 ? "la izquierda" : "el centro");

function CurvaXg({ ts, todos, a, b }: { ts: Tiro[]; todos: EventoDirecto[]; a: Equipo; b: Equipo }) {
  const hasta = useMemo(() => todos.reduce((m, e) => Math.max(m, e.minuto), 0), [todos]);
  const curva = useMemo(() => curvaXg(ts, [a.teamId, b.teamId], hasta), [ts, a.teamId, b.teamId, hasta]);
  const fin = curva[a.teamId].length - 1;
  const tope = Math.max(0.5, curva[a.teamId][fin], curva[b.teamId][fin]);
  const W = 600;
  const H = 180;
  const X = (m: number) => 34 + (m / Math.max(1, fin)) * (W - 44);
  const Y = (v: number) => H - 22 - (v / tope) * (H - 36);
  const escalon = (v: number[]) => {
    let d = `M${X(0)},${Y(0)}`;
    for (let m = 1; m <= fin; m++) d += ` L${X(m).toFixed(1)},${Y(v[m - 1]).toFixed(1)} L${X(m).toFixed(1)},${Y(v[m]).toFixed(1)}`;
    return d;
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="xG acumulado por minuto">
      {[0, tope / 2, tope].map((v) => (
        <g key={v}>
          <line x1={34} x2={W - 10} y1={Y(v)} y2={Y(v)} style={{ stroke: tinta(0.1) }} />
          <text x={28} y={Y(v) + 4} textAnchor="end" style={{ fill: tinta(0.5), fontSize: 12 }}>
            {dec(v, 1)}
          </text>
        </g>
      ))}
      {[0, 15, 30, 45, 60, 75, 90].filter((m) => m <= fin).map((m) => (
        <text key={m} x={X(m)} y={H - 6} textAnchor="middle" style={{ fill: tinta(0.5), fontSize: 12 }}>
          {m}′
        </text>
      ))}
      {fin >= 45 && <line x1={X(45)} x2={X(45)} y1={10} y2={H - 22} style={{ stroke: tinta(0.2), strokeDasharray: "4 4" }} />}
      <path d={escalon(curva[b.teamId])} style={{ fill: "none", stroke: "#E8484D", strokeWidth: 2.5 }} />
      <path d={escalon(curva[a.teamId])} style={{ fill: "none", stroke: a.teamId === CASTILLA_OPTA ? "#C8A96B" : "#4F8FE8", strokeWidth: 3 }} />
      {ts.filter((t) => t.gol).map((t, i) => {
        const deA = t.teamId === a.teamId;
        const v = curva[t.teamId][Math.min(fin, t.minuto)];
        return (
          <g key={i}>
            <circle cx={X(Math.min(fin, t.minuto))} cy={Y(v)} r={6} style={{ fill: deA ? (a.teamId === CASTILLA_OPTA ? "#C8A96B" : "#4F8FE8") : "#E8484D", stroke: "#fff", strokeWidth: 2 }} />
            <text x={X(Math.min(fin, t.minuto))} y={Y(v) - 10} textAnchor="middle" style={{ fill: tinta(0.85), fontSize: 12, fontWeight: 700 }}>
              GOL {t.minuto}′
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ------------------------------ robos y pérdidas ------------------------------ */

function RobosPerdidas({ ev, equipo, color }: { ev: EventoDirecto[]; equipo: Equipo; color: string }) {
  const r = useMemo(() => robosYPerdidas(ev, equipo.teamId), [ev, equipo.teamId]);
  return (
    <div className="min-w-0">
      <p className="mb-1 text-sm font-semibold" style={{ color }}>
        {equipo.nombre}: {r.robos.length} robos · {r.perdidas.length} pérdidas{r.caras.length ? ` · ${r.caras.length} acaban en remate rival` : ""}
      </p>
      <CampoOpta ariaLabel={`Robos y pérdidas de ${equipo.nombre}`} maxAlto={280}>
        {(p) => (
          <>
            {[66.7, 33.3].map((x) => {
              const [lx, ly1] = p(x, 0);
              const [, ly2] = p(x, 100);
              return <line key={x} x1={lx} x2={lx} y1={ly1} y2={ly2} style={{ stroke: "rgba(255,255,255,0.25)", strokeDasharray: "8 8", strokeWidth: 2 }} />;
            })}
            {r.perdidas.map((e, i) => {
              const [cx, cy] = p(e.x, e.y);
              const cara = r.caras.includes(e);
              return (
                <g key={`p${i}`}>
                  {cara && <circle cx={cx} cy={cy} r={20} style={{ fill: "none", stroke: "#FFFFFF", strokeWidth: 3 }} />}
                  <line x1={cx - 9} y1={cy - 9} x2={cx + 9} y2={cy + 9} style={{ stroke: "#FF6B6B", strokeWidth: 4 }} />
                  <line x1={cx - 9} y1={cy + 9} x2={cx + 9} y2={cy - 9} style={{ stroke: "#FF6B6B", strokeWidth: 4 }} />
                </g>
              );
            })}
            {r.robos.map((e, i) => {
              const [cx, cy] = p(e.x, e.y);
              return <circle key={`r${i}`} cx={cx} cy={cy} r={10} style={{ fill: SOBRE_CESPED.verde, stroke: "#0E2A1B", strokeWidth: 2 }} />;
            })}
          </>
        )}
      </CampoOpta>
      <div className="mt-1 grid grid-cols-3 gap-1 text-center text-xs tabular-nums text-white/70">
        {(["baja", "media", "alta"] as const).map((k) => (
          <span key={k} className="rounded-lg bg-white/[0.04] px-1 py-1">
            {k === "alta" ? "Último tercio" : k === "media" ? "Medio" : "Propio"}: <b style={{ color: SOBRE_CESPED.verde }}>{r.alturaRobos[k]}</b> / <b style={{ color: "#FF6B6B" }}>{r.alturaPerdidas[k]}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------ jugadores ------------------------------ */

const COLUMNAS: { k: string; t: string; v: (r: Rendimiento) => number; f?: (r: Rendimiento) => string; def?: string }[] = [
  { k: "min", t: "Min", v: (r) => r.jugador.minutos },
  { k: "xpv", t: "Impacto/90", v: (r) => xpv90(r), f: (r) => dec(xpv90(r)), def: "xPV por 90 minutos en el campo: cuánto acercan al gol sus acciones con balón" },
  { k: "toques", t: "Toques", v: (r) => r.toques },
  { k: "pases", t: "Pases", v: (r) => r.pases, f: (r) => `${r.pasesOk}/${r.pases}` },
  { k: "prog", t: "Progr.", v: (r) => r.progresivos, def: "Pases que acercan el balón a la portería al menos un 25 %" },
  { k: "tercio", t: "Al 3.º", v: (r) => r.alTercio, def: "Pases completados que entran en el último tercio" },
  { k: "xg", t: "xG", v: (r) => r.xG, f: (r) => (r.tiros ? `${dec(r.xG)} (${r.tiros})` : "–") },
  { k: "xa", t: "xA (part.)", def: "Del partido entero (Opta no lo da por tramo)", v: (r) => r.jugador.cifras.xA ?? 0, f: (r) => dec(r.jugador.cifras.xA ?? 0) },
  { k: "rec", t: "Robos", v: (r) => r.recuperaciones },
  { k: "duel", t: "Duelos", v: (r) => r.duelosGanados, f: (r) => (r.duelos ? `${r.duelosGanados}/${r.duelos}` : "–") },
  { k: "perd", t: "Pérd.", v: (r) => -r.perdidas, f: (r) => String(r.perdidas) },
];

function Destacados({ filas, color }: { filas: Rendimiento[]; color: string }) {
  const validos = filas.filter((r) => r.toques >= 5 && r.enCampo >= 15);
  const top = [...validos].sort((a, b) => xpv90(b) - xpv90(a)).slice(0, 3);
  const media = validos.length ? validos.reduce((s, r) => s + xpv90(r), 0) / validos.length : 0;
  if (!top.length) return null;
  return (
    <div className="grid gap-2 sm:grid-cols-3">
      {top.map((r, i) => (
        <div key={r.jugador.id} className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2">
          <p className="text-xs font-black uppercase tracking-[0.14em]" style={{ color }}>
            {i === 0 ? "El que más empuja" : `${i + 1}.º en impacto`}
          </p>
          <p className="truncate text-sm font-semibold text-white">
            <span className="tabular-nums text-white/55">{r.jugador.dorsal}</span> {r.jugador.nombre}
          </p>
          <p className="text-xs tabular-nums text-white/60">
            {dec(xpv90(r))} por 90′{media > 0 ? ` (${dec(xpv90(r) / media, 1)} × la media del equipo)` : ""} · {r.progresivos} progresivos · {r.recuperaciones} robos{r.tiros ? ` · ${r.tiros} remates` : ""}
          </p>
        </div>
      ))}
    </div>
  );
}

function Tabla({ filas, color, elegido, alElegir }: { filas: Rendimiento[]; color: string; elegido: string; alElegir: (id: string) => void }) {
  const [orden, setOrden] = useState("xpv");
  const col = COLUMNAS.find((c) => c.k === orden) ?? COLUMNAS[1];
  /* Con menos de 20′ no encabeza (expertos: salía arriba uno con 2′): al final, en su orden. */
  const ordenadas = [...filas].sort((a, b) => Number(b.jugador.minutos >= 20) - Number(a.jugador.minutos >= 20) || col.v(b) - col.v(a));
  const topes = Object.fromEntries(COLUMNAS.map((c) => [c.k, Math.max(0.0001, ...filas.map((r) => Math.abs(c.v(r))))]));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-[12px] tabular-nums">
        <thead>
          <tr className="text-white/50">
            <th className="px-1 py-1 text-left font-semibold">Jugador</th>
            {COLUMNAS.map((c) => (
              <th key={c.k} className="px-1 py-1 text-right font-semibold" title={c.def}>
                <button type="button" onClick={() => setOrden(c.k)} className={orden === c.k ? "text-white underline" : "hover:text-white"}>
                  {c.t}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((r) => (
            <tr
              key={r.jugador.id}
              onClick={() => alElegir(elegido === r.jugador.id ? "" : r.jugador.id)}
              className={`cursor-pointer border-t border-white/[0.06] ${elegido === r.jugador.id ? "bg-white/[0.08]" : "hover:bg-white/[0.04]"}`}
            >
              <td className="max-w-[170px] truncate px-1 py-1 text-white/85">
                <span className="mr-1 inline-block w-5 text-right text-white/45">{r.jugador.dorsal}</span>
                {r.jugador.nombre}
                {!r.jugador.titular && <span className="ml-1 text-xs text-white/40">(supl.)</span>}
              </td>
              {COLUMNAS.map((c) => {
                const v = c.v(r);
                const ancho = c.k === "min" || c.k === "perd" ? 0 : Math.max(0, v / topes[c.k]);
                return (
                  <td key={c.k} className="relative px-1 py-1 text-right text-white/80">
                    {ancho > 0 && <span className="absolute inset-y-1 right-0 rounded-sm" style={{ width: `${ancho * 100}%`, background: color, opacity: 0.18 }} />}
                    <span className="relative">{c.f ? c.f(r) : String(v)}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FichaJugador({ ev, r, color, rgb, alCerrar, foto }: { ev: EventoDirecto[]; r: Rendimiento; color: string; rgb: string; alCerrar: () => void; foto?: string | null }) {
  const suyos = useMemo(() => ev.filter((e) => e.jugadorId === r.jugador.id), [ev, r.jugador.id]);
  const pases = suyos.filter((e) => e.tipo === "Pass" && e.finX != null && e.finY != null);
  const tercios = porTercios(suyos);
  const c = r.jugador.cifras;
  return (
    <div className="rounded-2xl border border-white/15 bg-white/[0.04] p-3">
      <div className="mb-2 flex items-start justify-between gap-2">
        {foto && <FotoRedonda src={foto} iniciales={r.jugador.nombre.split(" ").map((p) => p[0]).slice(0, 2).join("")} className="h-14 w-14 shrink-0 rounded-full text-lg font-black" style={{ border: `2px solid ${color}`, color }} />}
        <div className="mr-auto min-w-0">
          <p className="text-xs font-black uppercase tracking-[0.14em]" style={{ color }}>
            Ficha del directo · {puesto(r.jugador.puesto) || "jugador"} · {r.jugador.minutos}′
          </p>
          <p className="truncate text-lg font-semibold text-white">
            <span className="tabular-nums text-white/55">{r.jugador.dorsal}</span> {r.jugador.nombre}
          </p>
        </div>
        <button type="button" onClick={alCerrar} className="rounded-lg border border-white/10 px-2 py-1 text-xs text-white/70 hover:text-white">
          Cerrar
        </button>
      </div>
      <div className="mb-3 grid grid-cols-3 gap-1.5 text-center sm:grid-cols-6">
        {[
          ["Impacto/90", dec(xpv90(r))],
          ["Pases", `${r.pasesOk}/${r.pases}`],
          ["Progresivos", String(r.progresivos)],
          ["Robos", String(r.recuperaciones)],
          ["Duelos", r.duelos ? `${r.duelosGanados}/${r.duelos}` : "–"],
          ["Pérdidas", String(r.perdidas)],
          ["xG", r.tiros ? `${dec(r.xG)} (${r.tiros})` : "–"],
          ["xA (partido)", dec(c.xA ?? 0)],
          ["Ocasiones (partido)", String(c.Chance ?? 0)],
          ["En el área (partido)", String(c.TouchOpBox ?? 0)],
          ["Toques 3.º", pct(tercios.alta)],
          ["Toques propio", pct(tercios.baja)],
        ].map(([t, v]) => (
          <div key={t} className="rounded-xl bg-white/[0.04] px-1 py-1.5">
            <p className="text-xs text-white/50">{t}</p>
            <p className="text-sm font-semibold tabular-nums text-white">{v}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold text-white/70">Dónde la toca</p>
          <Calor ev={suyos} rgb={rgb} etiqueta={`Mapa de calor de ${r.jugador.nombre}`} maxAlto={260} />
        </div>
        <div className="min-w-0">
          <p className="mb-1 text-xs font-semibold text-white/70">
            Sus pases (<span style={{ color: SOBRE_CESPED.verde }}>completados</span>, <span style={{ color: "#FF6B6B" }}>fallados</span>, más gruesos los progresivos) y sus robos (●)
          </p>
          <CampoOpta ariaLabel={`Pases y acciones de ${r.jugador.nombre}`} maxAlto={260}>
            {(p) => (
              <>
                {pases.map((e, i) => {
                  const [x1, y1] = p(e.x, e.y);
                  const [x2, y2] = p(e.finX!, e.finY!);
                  const ang = Math.atan2(y2 - y1, x2 - x1);
                  const col = e.ok ? SOBRE_CESPED.verde : "#FF6B6B";
                  const grueso = progresa(e) || alUltimoTercio(e);
                  return (
                    <g key={i} style={{ opacity: e.ok ? 0.9 : 0.75 }}>
                      <line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: col, strokeWidth: grueso ? 5 : 2.5 }} />
                      <polygon
                        points={`${x2},${y2} ${x2 - 14 * Math.cos(ang - 0.4)},${y2 - 14 * Math.sin(ang - 0.4)} ${x2 - 14 * Math.cos(ang + 0.4)},${y2 - 14 * Math.sin(ang + 0.4)}`}
                        style={{ fill: col }}
                      />
                    </g>
                  );
                })}
                {suyos.filter(recupera).map((e, i) => {
                  const [cx, cy] = p(e.x, e.y);
                  return <circle key={`r${i}`} cx={cx} cy={cy} r={10} style={{ fill: SOBRE_CESPED.verde, stroke: "#0E2A1B", strokeWidth: 2 }} />;
                })}
                {suyos.filter((e) => pierde(e) && e.tipo !== "Pass").map((e, i) => {
                  const [cx, cy] = p(e.x, e.y);
                  return <circle key={`l${i}`} cx={cx} cy={cy} r={9} style={{ fill: "none", stroke: "#FF6B6B", strokeWidth: 4 }} />;
                })}
                <Sentido p={p} />
              </>
            )}
          </CampoOpta>
        </div>
      </div>
    </div>
  );
}

/** El balón parado de un equipo: cuántos, qué dan y quién los saca y remata. */
function BalonParado({ acciones, equipo, color, jugadores, rivalDeCastilla = false, conCastilla = true }: { acciones: AccionAbp[]; equipo: Equipo; color: string; jugadores: Map<string, JugadorDirecto>; rivalDeCastilla?: boolean; conCastilla?: boolean }) {
  const corners = acciones.filter((x) => x.tipo === "corner");
  const bandas = acciones.filter((x) => x.tipo === "banda");
  const conRemate = acciones.filter((x) => x.remate);
  const xg = conRemate.reduce((t, x) => t + (x.remate?.xG ?? 0), 0);
  const goles = conRemate.filter((x) => x.remate?.gol).length;
  const contras = acciones.filter((x) => x.contra).length;
  const cuenta = (ids: string[]) => {
    const m = new Map<string, number>();
    for (const id of ids) if (id) m.set(id, (m.get(id) ?? 0) + 1);
    return [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3);
  };
  const nombre = (id: string) => {
    const j = jugadores.get(id);
    return j ? `${j.dorsal ?? ""} ${apellido(j.nombre)}`.trim() : "—";
  };
  const sacan = cuenta(corners.map((x) => x.saque.jugadorId));
  const rematan = cuenta(conRemate.map((x) => x.remate?.jugadorId ?? ""));
  /* Para el micro (expertos): la zona que más se repite y quién remata, en una línea. */
  const zonas = (["primer palo", "centro", "segundo palo", "corto"] as const).map((z) => [z, corners.filter((x) => zonaCorner(x.saque) === z).length] as const).sort((x, y) => y[1] - x[1]);
  const micro = [
    corners.length >= 2 && zonas[0][1] >= 2 ? `${zonas[0][1]} de ${corners.length} córners ${zonas[0][0] === "corto" ? "en corto" : `al ${zonas[0][0]}`}` : "",
    rematan[0] ? `remata ${nombre(rematan[0][0])}${rematan[0][1] > 1 ? ` (${rematan[0][1]})` : ""}` : "",
    corners.length > 0 && conRemate.length === 0
      ? `ningún balón parado acaba en remate${corners.filter((x) => x.primero === "rival").length ? ` (${corners.filter((x) => x.primero === "rival").length} de ${corners.length} córners los gana o despeja el rival al primer contacto: trabajar el bloqueo y la llegada)` : ""}`
      : "",
  ].filter(Boolean);
  const cifra = (t: string, v: string, aviso = false) => (
    <div className="rounded-xl px-2 py-1.5" style={{ background: tinta(0.05) }}>
      <p className="text-xs uppercase tracking-[0.12em] text-white/50">{t}</p>
      <p className={`font-mono text-xl font-bold tabular-nums ${aviso ? "text-amber-500" : "text-white"}`}>{v}</p>
    </div>
  );
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <p className="mb-2 text-sm font-bold" style={{ color }}>{equipo.nombre}</p>
      <div className="grid grid-cols-3 gap-2">
        {cifra("Córners", String(corners.length))}
        {cifra("Banda arriba", String(bandas.length))}
        {cifra("Con remate", `${conRemate.length}/${acciones.length}`)}
        {/* Las casillas a 0 no se pintan: seis ceros seguidos no dicen nada. */}
        {xg > 0 && cifra("xG", dec(xg))}
        {goles > 0 && cifra("Goles", String(goles))}
        {contras > 0 && cifra("Contras encajadas", String(contras), true)}
      </div>
      {corners.length > 0 && (
        <p className="mt-2 text-sm text-white/75">
          <span className="text-white/50">Dónde caen: </span>
          {(["primer palo", "centro", "segundo palo", "corto"] as const)
            .map((z) => [z, corners.filter((x) => zonaCorner(x.saque) === z).length] as const)
            .filter(([, n]) => n > 0)
            .map(([z, n]) => `${n} ${z}`)
            .join(" · ") || "sin dato"}
        </p>
      )}
      {sacan.length > 0 && (
        <p className="mt-1 text-sm text-white/75">
          <span className="text-white/50">Saca los córners: </span>
          {sacan.map(([id, n]) => `${nombre(id)} (${n})`).join(" · ")}
        </p>
      )}
      {micro.length > 0 && (
        <p className="mt-2 rounded-lg border-l-4 border-[#C8A96B] px-2 py-1.5 text-sm font-semibold text-white" style={{ background: tinta(0.06) }}>
          {/* Visto desde el Castilla: el balón parado del rival es nuestra defensa (expertos). */}
          {/* Partido sin el Castilla (15/11/2026): ni «nuestro» ni «nuestra defensa», el equipo por su nombre. */}
          {!conCastilla ? `Lo que repite ${equipo.nombre} a balón parado: ${micro.join("; ")}.` : equipo.teamId === CASTILLA_OPTA || !rivalDeCastilla ? `Entrenar (nuestro balón parado): ${micro.join("; ")}.` : `Entrenar (nuestra defensa del balón parado): ${micro.join("; ")} → quién gana esa zona y quién marca a su rematador.`}
        </p>
      )}
      {rematan.length > 0 && (
        <p className="mt-1 text-sm text-white/75">
          <span className="text-white/50">Remata: </span>
          {rematan.map(([id, n]) => `${nombre(id)} (${n})`).join(" · ")}
        </p>
      )}
    </div>
  );
}

function fraseAbp(abpA: AccionAbp[], abpB: AccionAbp[], a: Equipo, b: Equipo): string {
  const lado = (l: AccionAbp[]) => ({ n: l.length, rem: l.filter((x) => x.remate).length, xg: l.reduce((t, x) => t + (x.remate?.xG ?? 0), 0) });
  const x = lado(abpA);
  const y = lado(abpB);
  if (x.n + y.n === 0) return "Aún no ha habido córners ni saques de banda en el último tercio.";
  /* El veredicto por remates y xG (expertos: «igualados» con 3 remates de 15 frente a 0 de 8 no decía nada). */
  const quien = x.rem > y.rem || x.xg > y.xg + 0.1 ? (y.rem > x.rem ? null : a) : y.rem > x.rem || y.xg > x.xg + 0.1 ? b : null;
  const base = `${a.nombre}: ${x.n} a balón parado, ${x.rem} con remate (xG ${dec(x.xg)}). ${b.nombre}: ${y.n}, ${y.rem} con remate (xG ${dec(y.xg)}).`;
  const contras = [[a, abpA.filter((x) => x.contra).length], [b, abpB.filter((x) => x.contra).length]] as const;
  const aviso = contras.filter(([, n]) => n > 0).map(([e, n]) => `${e.nombre} encajó ${n} ${n === 1 ? "contra" : "contras"} tras su balón parado.`).join(" ");
  const veredicto = quien ? `Saca más del balón parado ${quien.nombre}: ${quien === a ? x.rem : y.rem} remates frente a ${quien === a ? y.rem : x.rem}.` : "Igualados a balón parado.";
  return `${base} ${veredicto}${aviso ? ` ${aviso}` : ""}`;
}

/* ------------------------------ la pieza ------------------------------ */

export type ParteDirecto = "colectivo" | "individual";
type Seccion = "relieve" | "campo" | "red" | "remates" | "robos" | "abp" | "todo";
const SECCIONES: { clave: Seccion; nombre: string }[] = [
  { clave: "relieve", nombre: "Relieve" },
  { clave: "campo", nombre: "Dónde se juega" },
  { clave: "red", nombre: "Red de pases" },
  { clave: "remates", nombre: "Remates y xG" },
  { clave: "robos", nombre: "Robos y pérdidas" },
  { clave: "abp", nombre: "Balón parado" },
  { clave: "todo", nombre: "Todo seguido" },
];

export function DirectoMapas({
  eventos,
  jugadores,
  a,
  b,
  parte = "colectivo",
  temporada = [],
  partido,
  fecha,
}: {
  partido?: string;
  /** AAAA-MM-DD del partido: para el enlace del vídeo de cada remate en ProVision. */
  fecha?: string;
  eventos: TablaOpta | null | undefined;
  jugadores: TablaOpta | null | undefined;
  a: Equipo;
  b: Equipo;
  parte?: ParteDirecto;
  /** Los jugadores de la categoría en la temporada (opta:jugadores), para lo habitual de cada uno. */
  temporada?: Record<string, unknown>[];
}) {
  const fotoDe = useFotosOpta();
  const [tramo, setTramo] = useState<Tramo>("todo");
  const [seccion, setSeccion] = useState<Seccion>("relieve");
  const [equipoInd, setEquipoInd] = useState<"a" | "b">("a");
  const ve = (k: Seccion) => parte === "colectivo" && (seccion === k || seccion === "todo");
  const [elegido, setElegido] = useState("");
  const todos = useMemo(() => leeEventos(eventos), [eventos]);
  const plantilla = useMemo(() => leeJugadores(jugadores), [jugadores]);
  const porId = useMemo(() => new Map(plantilla.map((j) => [j.id, j])), [plantilla]);
  const ev = useMemo(() => filtraTramo(todos, tramo), [todos, tramo]);
  const evA = useMemo(() => ev.filter((e) => e.teamId === a.teamId), [ev, a.teamId]);
  const evB = useMemo(() => ev.filter((e) => e.teamId === b.teamId), [ev, b.teamId]);
  const terr = useMemo(() => territorio(ev, a.teamId, b.teamId), [ev, a.teamId, b.teamId]);
  const rend = useMemo(() => rendimientos(ev, plantilla), [ev, plantilla]);
  const rendA = rend.filter((r) => r.jugador.teamId === a.teamId);
  const rendB = rend.filter((r) => r.jugador.teamId === b.teamId);
  const ficha = rend.find((r) => r.jugador.id === elegido) ?? null;
  const toquesA = evA.filter(esToque).length;
  const toquesB = evB.filter(esToque).length;
  const ts = useMemo(() => tirosDe(ev), [ev]);
  const topeCalor = useMemo(() => Math.max(densidad(evA).max, densidad(evB).max), [evA, evB]);
  const partes = useMemo(() => porPartes(todos, a.teamId, b.teamId), [todos, a.teamId, b.teamId]);
  const rpA = robosYPerdidas(ev, a.teamId);
  const rpB = robosYPerdidas(ev, b.teamId);
  const xgA = evA.reduce((s, e) => s + (["Goal", "Miss", "AttemptSaved", "Post"].includes(e.tipo) ? (e.xG ?? 0) : 0), 0);
  const xgB = evB.reduce((s, e) => s + (["Goal", "Miss", "AttemptSaved", "Post"].includes(e.tipo) ? (e.xG ?? 0) : 0), 0);

  if (todos.length < 20) {
    return (
      <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-white/55">
        Los mapas (calor, red de pases, remates, robos y la ficha de cada jugador) salen en cuanto Opta publique el evento a evento de este partido.
      </p>
    );
  }

  const titulo = (t: string, sub?: string) => (
    <div className="mb-2">
      <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-white/55">{t}</h3>
      {sub && <p className="text-xs text-white/45">{sub}</p>}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/45">El partido en el campo</p>
        <Botonera etiqueta="Tramo del partido" valor={tramo} opciones={TRAMOS} alCambiar={setTramo} />
      </div>

      {/* Lo grande de un vistazo. */}
      {parte === "colectivo" && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Toques", toquesA, toquesB, (v: number) => String(v)],
          ["xG", xgA, xgB, (v: number) => dec(v)],
          ["Robos", rpA.robos.length, rpB.robos.length, (v: number) => String(v)],
          ["Pases progresivos", evA.filter(progresa).length, evB.filter(progresa).length, (v: number) => String(v)],
        ].map(([t, va, vb, f]) => {
          const x = Number(va);
          const y = Number(vb);
          const fx = f as (v: number) => string;
          const parte = x + y > 0 ? (x / (x + y)) * 100 : 50;
          return (
            <div key={String(t)} className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/45">{String(t)}</p>
              <p className="flex items-baseline justify-between text-lg font-semibold tabular-nums">
                <span style={{ color: COLOR_A }}>{fx(x)}</span>
                <span style={{ color: COLOR_B }}>{fx(y)}</span>
              </p>
              <div className="mt-1 flex h-1.5 overflow-hidden rounded-full" style={{ background: tinta(0.08) }}>
                <span style={{ width: `${parte}%`, background: "#C8A96B" }} />
                <span style={{ width: `${100 - parte}%`, background: "#E8484D", opacity: 0.8 }} />
              </div>
            </div>
          );
        })}
      </div>}

      {parte === "colectivo" && <p className="-mt-3 text-xs text-white/45">
        Pases = en juego, sin saques de banda ni de puerta (como «pases intentados» de Opta). Robos = recuperaciones + intercepciones + entradas ganadas (la
        «Recuperaciones» de Opta de abajo sólo cuenta las primeras). Pérdidas = pase fallado, regate perdido o robado en conducción (la de Opta suma además duelos y
        despejes).
      </p>}

      {parte === "colectivo" && (
        <div className="sticky top-[calc(var(--alto-cabecera,0px)+3.5rem)] z-10 -mx-1 flex gap-1 overflow-x-auto rounded-xl p-1 backdrop-blur" style={{ background: "rgba(16,22,19,0.95)" }} role="tablist" aria-label="Qué ver">
          {SECCIONES.map((x) => (
            <button
              key={x.clave}
              type="button"
              role="tab"
              aria-selected={seccion === x.clave}
              onClick={() => setSeccion(x.clave)}
              className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold"
              style={seccion === x.clave ? { background: "#FFFFFF", color: "#000000" } : { color: "rgba(255,255,255,0.75)" }}
            >
              {x.nombre}
            </button>
          ))}
        </div>
      )}

      {/* 0. El partido en relieve. */}
      {ve("relieve") && <section>
        {titulo("El partido en 3D", "El campo entero como superficie: cada zona del color del equipo que la domina en los últimos minutos y más alta cuanta más actividad hay en ella; los remates levantan un bulto y el gol, un destello. Corre en bucle; abajo, quién manda minuto a minuto. Colores: los de la equipación de ese partido (el administrador los cambia en «Colores»).")}
        <RelievePartido eventos={eventos} a={a} b={b} jugadores={porId} partido={partido} />
      </section>}

      {/* 1. Territorio y calor. */}
      {ve("campo") && <section>
        {titulo("Dónde se juega", "Mapa de calor de los toques de cada equipo, los dos atacando hacia la derecha y con la misma escala (más color = más parte de sus toques). Territorio = de los toques en el último tercio, cuántos son de cada uno.")}
        <Conclusion>{fraseTerritorio(terr.pctA, a, b, partes, tramo)}</Conclusion>
        {terr.pctA != null && (
          <div className="mb-3">
            <div className="flex justify-between text-xs font-semibold tabular-nums">
              <span style={{ color: COLOR_A }}>
                {a.nombre} {pct(terr.pctA)}
              </span>
              <span className="text-white/50">Territorio</span>
              <span style={{ color: COLOR_B }}>
                {pct(1 - terr.pctA)} {b.nombre}
              </span>
            </div>
            <div className="mt-1 flex h-2.5 overflow-hidden rounded-full">
              <span style={{ width: `${terr.pctA * 100}%`, background: "#C8A96B" }} />
              <span style={{ width: `${(1 - terr.pctA) * 100}%`, background: "#E8484D" }} />
            </div>
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {[
            [a, evA, RGB_A, COLOR_A],
            [b, evB, RGB_B, COLOR_B],
          ].map(([eq, l, rgb, color]) => {
            const e = eq as Equipo;
            const t = porTercios(l as EventoDirecto[]);
            return (
              <div key={e.teamId} className="min-w-0">
                <p className="mb-1 flex text-sm font-semibold">
                  <EtiquetaEquipo nombre={e.nombre} lado={18} color={color as string} />
                </p>
                <Calor ev={l as EventoDirecto[]} rgb={rgb as string} etiqueta={`Mapa de calor de ${e.nombre}`} tope={topeCalor} />
                <p className="mt-1 text-xs tabular-nums text-white/60">
                  Toques en campo propio {pct(t.baja)} · medio {pct(t.media)} · último tercio {pct(t.alta)}
                </p>
              </div>
            );
          })}
        </div>
      </section>}

      {/* 2. Red de pases. */}
      {ve("red") && <section>
        {titulo("Red de pases", "El once inicial: cada jugador (su dorsal) en la posición media de lo que da y recibe; más grande, más pases; más gruesa la línea, más pases completados entre los dos. Pincha un jugador para ver su ficha.")}
        <div className="grid gap-3 md:grid-cols-2">
          <Red ev={ev} tramo={tramo} equipo={a} jugadores={porId} color={COLOR_A} elegido={elegido} alElegir={setElegido} />
          <Red ev={ev} tramo={tramo} equipo={b} jugadores={porId} color={COLOR_B} elegido={elegido} alElegir={setElegido} />
        </div>
      </section>}

      {ficha && (
        <FichaJugador
          ev={ev}
          r={ficha}
          color={ficha.jugador.teamId === a.teamId ? COLOR_A : COLOR_B}
          rgb={ficha.jugador.teamId === a.teamId ? RGB_A : RGB_B}
          alCerrar={() => setElegido("")}
          foto={fotoDe(ficha.jugador.nombre, ficha.jugador.teamId === a.teamId ? a.nombre : b.nombre, ficha.jugador.teamId === CASTILLA_OPTA)}
        />
      )}

      {/* 3. Remates y xG. */}
      {ve("remates") && <section>
        {titulo(
          "Remates y xG",
          `${a.nombre} ataca hacia la derecha y ${b.nombre} hacia la izquierda. Tamaño = xG; relleno = gol; medio relleno = a puerta; discontinuo = fuera o tapado.`,
        )}
        <Conclusion>{fraseRemates(ts, a, b, porId)}</Conclusion>
        <div className="grid gap-3 lg:grid-cols-[1.2fr_1fr]">
          <Remates ts={ts} a={a} b={b} jugadores={porId} partido={partido} fecha={fecha} />
          <div className="min-w-0">
            <p className="mb-1 text-xs text-white/60">
              xG acumulado: <span style={{ color: a.teamId === CASTILLA_OPTA ? ORO : "#4F8FE8" }}>{a.nombre}</span> y <span style={{ color: "#E8484D" }}>{b.nombre}</span>
            </p>
            <CurvaXg ts={ts} todos={todos} a={a} b={b} />
          </div>
        </div>
      </section>}

      {ve("abp") && <section>
        {titulo("Balón parado", "Córners y saques de banda en el último tercio de cada equipo, con el remate que dan (10 s después) y la contra que encajan (remate rival en 15 s). Las faltas no salen: Opta no las marca en el directo.")}
        <Conclusion>{fraseAbp(balonParado(ev, a.teamId), balonParado(ev, b.teamId), a, b)}</Conclusion>
        <div className="grid gap-3 md:grid-cols-2">
          <BalonParado acciones={balonParado(ev, a.teamId)} equipo={a} color={COLOR_A} jugadores={porId} rivalDeCastilla={b.teamId === CASTILLA_OPTA} conCastilla={a.teamId === CASTILLA_OPTA || b.teamId === CASTILLA_OPTA} />
          <BalonParado acciones={balonParado(ev, b.teamId)} equipo={b} color={COLOR_B} jugadores={porId} rivalDeCastilla={a.teamId === CASTILLA_OPTA} conCastilla={a.teamId === CASTILLA_OPTA || b.teamId === CASTILLA_OPTA} />
        </div>
      </section>}

      {/* 4. Robos y pérdidas. */}
      {ve("robos") && <section>
        {titulo("Robos y pérdidas", "● robo (recuperación, intercepción o entrada ganada) · ✕ pérdida en juego (pase fallado, regate perdido o robado); con aro blanco, la que acaba en remate rival en menos de 15 segundos. Las líneas parten el campo en tercios.")}
        <Conclusion>{frasePerdidas(rpA, rpB, a, b)}</Conclusion>
        <div className="grid gap-3 md:grid-cols-2">
          <RobosPerdidas ev={ev} equipo={a} color={COLOR_A} />
          <RobosPerdidas ev={ev} equipo={b} color={COLOR_B} />
        </div>
      </section>}

      {/* 5. Rendimiento individual: alertas, certezas y lo habitual de cada uno; luego la tabla. */}
      {parte === "individual" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Botonera
              etiqueta="Equipo"
              valor={equipoInd}
              opciones={[
                { clave: "a", nombre: a.nombre },
                { clave: "b", nombre: b.nombre },
              ]}
              alCambiar={setEquipoInd}
            />
          </div>
          <SemaforoJugadores
            filas={equipoInd === "a" ? rendA : rendB}
            temporada={temporada}
            color={equipoInd === "a" ? COLOR_A : COLOR_B}
            alElegir={setElegido}
          />
        </section>
      )}
      {parte === "individual" && <section className="space-y-4">
        {titulo("Rendimiento individual", "Impacto/90 = xPV de Opta (cuánto acerca al gol cada acción con balón) por 90 minutos en el campo. Todo es del tramo elegido salvo lo marcado «partido». Pulsa una columna para ordenar y un jugador para abrir su ficha.")}
        {[
          [a, rendA, COLOR_A],
          [b, rendB, COLOR_B],
        ].filter(([eq]) => (eq as Equipo).teamId === (equipoInd === "a" ? a : b).teamId).map(([eq, filas, color]) => (
          <div key={(eq as Equipo).teamId} className="space-y-2">
            <p className="text-sm font-semibold" style={{ color: color as string }}>
              {(eq as Equipo).nombre}
            </p>
            <Destacados filas={filas as Rendimiento[]} color={color as string} />
            <Tabla filas={filas as Rendimiento[]} color={color as string} elegido={elegido} alElegir={setElegido} />
          </div>
        ))}
      </section>}
    </div>
  );
}

/* ------------------------------ las frases ------------------------------ */

function Conclusion({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="mb-3 rounded-xl border-l-4 border-[#C8A96B] bg-white/[0.04] px-3 py-2 text-[13px] font-semibold text-white/90">{children}</p>;
}

function fraseTerritorio(pct: number | null, a: Equipo, b: Equipo, partes: ReturnType<typeof porPartes>, tramo: Tramo): string {
  if (pct == null) return "";
  const manda = pct >= 0.5 ? a : b;
  const suyo = pct >= 0.5 ? pct : 1 - pct;
  let f = `${manda.nombre} pisa más el último tercio: ${Math.round(suyo * 100)} % de los toques que hay allí.`;
  const t1 = partes[1].a.territorio;
  const t2 = partes[2].a.territorio;
  if (tramo === "todo" && t1 != null && t2 != null && partes[2].a.toques + partes[2].b.toques > 60) {
    const dif = Math.round((t2 - t1) * 100);
    f += ` De la 1.ª a la 2.ª parte ${a.nombre} pasa del ${Math.round(t1 * 100)} % al ${Math.round(t2 * 100)} %${Math.abs(dif) >= 8 ? (dif < 0 ? ": le han hecho retroceder." : ": ha ganado metros.") : "."}`;
    f += ` xG por partes: ${dec(partes[1].a.xg)} y ${dec(partes[2].a.xg)} (${a.nombre}); ${dec(partes[1].b.xg)} y ${dec(partes[2].b.xg)} (${b.nombre}).`;
  }
  return f;
}

function fraseRemates(ts: Tiro[], a: Equipo, b: Equipo, jugadores: Map<string, JugadorDirecto>): string {
  if (!ts.length) return "";
  const de = (eq: Equipo) => ts.filter((t) => t.teamId === eq.teamId);
  const enArea = (l: Tiro[]) => l.filter((t) => t.x >= 83 && t.y >= 21 && t.y <= 79).length;
  const trozos: string[] = [];
  for (const eq of [b, a]) {
    const l = de(eq);
    if (!l.length) continue;
    const xg = l.reduce((s, t) => s + (t.xG ?? 0), 0);
    /* Quién más amenaza y por dónde le llega. */
    const por = new Map<string, { n: number; xg: number }>();
    for (const t of l) {
      const v = por.get(t.jugadorId) ?? { n: 0, xg: 0 };
      v.n++;
      v.xg += t.xG ?? 0;
      por.set(t.jugadorId, v);
    }
    const [id, top] = [...por.entries()].sort((x, y) => y[1].xg - x[1].xg)[0];
    const carriles = { derecha: 0, centro: 0, izquierda: 0 };
    for (const t of l) if (t.origen) carriles[t.origen.y < 33.3 ? "derecha" : t.origen.y > 66.7 ? "izquierda" : "centro"]++;
    const [car, nCar] = Object.entries(carriles).sort((x, y) => y[1] - x[1])[0];
    trozos.push(
      `${eq.nombre}: ${l.length} remates, ${dec(xg)} xG, ${enArea(l)} desde el área; el que más, ${jugadores.get(id)?.nombre ?? ""} (${top.n}, ${dec(top.xg)} xG)${nCar >= 2 ? `; le llegan sobre todo por ${car === "centro" ? "el centro" : `su ${car}`} (${nCar})` : ""}.`,
    );
  }
  return trozos.join(" ");
}

function frasePerdidas(rpA: ReturnType<typeof robosYPerdidas>, rpB: ReturnType<typeof robosYPerdidas>, a: Equipo, b: Equipo): string {
  const una = (r: typeof rpA, eq: Equipo) =>
    `${eq.nombre} pierde ${r.alturaPerdidas.baja} en su tercio y roba ${r.alturaRobos.alta} en el último${r.caras.length ? `; ${r.caras.length} de sus pérdidas acaban en remate rival` : ""}.`;
  return `${una(rpA, a)} ${una(rpB, b)}`;
}

/* ------------------------------ semáforo individual ------------------------------ */

type Marca = { tipo: "alerta" | "certeza"; texto: string; video?: string };

/**
 * Lo de cada jugador en este partido frente a lo suyo de la temporada (opta:jugadores, por 90′),
 * con las cifras de Opta del partido entero. Sólo con 20′ jugados y 270′ en la temporada.
 */
/** Las marcas del portero: las mismas cifras, con el vídeo y la tarea de su puesto. */
function marcasPortero(r: Rendimiento, t: Record<string, unknown> | undefined): Marca[] {
  const VIDEO = "cada envío fallado: ¿corto con presión encima o largo sin apoyo? · tarea: salida 3+P contra 2 que presionan, elegir corto o largo al lado débil; éxito: 4 de 5 que llegan";
  return marcasDe({ ...r, jugador: { ...r.jugador, puesto: "Portero" } }, t).map((m) => (m.tipo === "alerta" && m.video ? { ...m, video: VIDEO } : m));
}

function marcasDe(r: Rendimiento, t: Record<string, unknown> | undefined): Marca[] {
  /* El portero, con su tarea: juego de pies y elegir corto o largo, no proteger de espaldas (expertos). */
  if (r.jugador.puesto === "Goalkeeper") return marcasPortero(r, t);
  const c = r.jugador.cifras;
  const min = r.jugador.minutos;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const minT = n(t?.Min) ?? 0;
  if (min < 20 || !t || minT < 270) return [];
  const p90 = (v: number | null | undefined) => ((v ?? 0) / min) * 90;
  const t90 = (k: string) => ((n(t[k]) ?? 0) / minT) * 90;
  const m: Marca[] = [];
  const perd = p90(c.PossLost);
  if (perd >= t90("PossLost") * 1.5 && perd - t90("PossLost") >= 3) m.push({ tipo: "alerta", texto: `pierde ${dec(perd, 0)} balones por 90′ (lo suyo, ${dec(t90("PossLost"), 0)})`, video: "sus pérdidas: ¿en qué zona y bajo cuánta presión? · tarea: protección y pase a dos toques con presión de dos" });
  const pase = n(c["Pass%"]);
  const paseT = n(t["Pass%"]);
  if (pase != null && paseT != null && (c.PsAtt ?? 0) >= 10) {
    if (pase <= paseT - 0.12) m.push({ tipo: "alerta", texto: `acierta el ${Math.round(pase * 100)} % de pases (lo suyo, ${Math.round(paseT * 100)} %)`, video: "sus pases fallados: ¿en largo o tras recibir presionado? · tarea: elegir el corto al libre en salida 3+1" });
    else if (pase >= paseT + 0.08) m.push({ tipo: "certeza", texto: `acierta el ${Math.round(pase * 100)} % de pases (lo suyo, ${Math.round(paseT * 100)} %)` });
  }
  const toq = p90(c.Touches);
  if (t90("Touches") > 0 && toq <= t90("Touches") * 0.6) m.push({ tipo: "alerta", texto: `desconectado: ${dec(toq, 0)} toques por 90′ (lo suyo, ${dec(t90("Touches"), 0)})`, video: "dónde estaba cuando el equipo tenía el balón: ¿ofrecía línea de pase?" });
  else if (t90("Touches") > 0 && toq >= t90("Touches") * 1.4) m.push({ tipo: "certeza", texto: `muy metido: ${dec(toq, 0)} toques por 90′ (lo suyo, ${dec(t90("Touches"), 0)})` });
  const rec = p90(c.Recovery);
  if ((c.Recovery ?? 0) >= 4 && rec >= t90("Recovery") * 1.6) m.push({ tipo: "certeza", texto: `${c.Recovery} recuperaciones (${dec(rec, 1)} por 90′; lo suyo, ${dec(t90("Recovery"), 1)})` });
  const duel = n(c["Duel%"]);
  const duelT = n(t["Duel%"]);
  if (duel != null && duelT != null && duel <= duelT - 0.2) m.push({ tipo: "alerta", texto: `gana el ${Math.round(duel * 100)} % de duelos (lo suyo, ${Math.round(duelT * 100)} %)`, video: "sus duelos perdidos: perfil y distancia antes del contacto · tarea: 1c1 perfilado, éxito 3 de 5" });
  if ((c.ExpG ?? 0) >= 0.3 || (c.Chance ?? 0) >= 2) m.push({ tipo: "certeza", texto: `peligro: ${dec(c.ExpG ?? 0)} xG y ${c.Chance ?? 0} ocasiones creadas` });
  return m;
}

/** Lo que más se aparta de lo suyo (por 90′): para ordenar de más a menos riesgo y decirlo en una línea. */
function desvioDe(r: Rendimiento, t: Record<string, unknown> | undefined): { riesgo: number; texto: string } {
  const c = r.jugador.cifras;
  const min = r.jugador.minutos;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const minT = n(t?.Min) ?? 0;
  if (min < 10 || !t || minT < 270) return { riesgo: 0, texto: "" };
  const p90 = (v: number | null | undefined) => ((v ?? 0) / min) * 90;
  const t90 = (k: string) => ((n(t[k]) ?? 0) / minT) * 90;
  const opciones: { riesgo: number; texto: string }[] = [];
  if (t90("PossLost") > 0) {
    const x = p90(c.PossLost) / t90("PossLost");
    opciones.push({ riesgo: x - 1, texto: `pierde ${dec(x, 1)}× lo suyo` });
  }
  if (t90("Touches") > 0) {
    const x = p90(c.Touches) / t90("Touches");
    opciones.push({ riesgo: (1 - x) * 0.8, texto: `toca ${dec(x, 1)}× lo suyo` });
  }
  const pase = n(c["Pass%"]);
  const paseT = n(t["Pass%"]);
  if (pase != null && paseT != null && (c.PsAtt ?? 0) >= 8) opciones.push({ riesgo: (paseT - pase) * 4, texto: `${Math.round(pase * 100)} % de pase (lo suyo ${Math.round(paseT * 100)})` });
  /* La amarilla suma riesgo, pero el texto es la cifra que cambió, con la amarilla al lado. */
  if ((c.Yellow ?? 0) > 0) {
    const otra = [...opciones].sort((x, y) => y.riesgo - x.riesgo)[0];
    opciones.push({ riesgo: 0.6 + Math.max(0, otra?.riesgo ?? 0), texto: otra ? `${otra.texto} · amonestado` : "amonestado" });
  }
  /* El texto es el del mismo desvío que ordena (el de más riesgo). */
  opciones.sort((x, y) => y.riesgo - x.riesgo);
  const top = opciones[0];
  return top && top.riesgo > 0 ? { riesgo: top.riesgo, texto: top.texto } : { riesgo: 0, texto: "" };
}

function SemaforoJugadores({ filas, temporada, color, alElegir }: { filas: Rendimiento[]; temporada: Record<string, unknown>[]; color: string; alElegir: (id: string) => void }) {
  const porId = new Map(temporada.map((t) => [String(t.playerId ?? ""), t]));
  const con = filas.filter((r) => r.jugador.minutos > 0).map((r) => ({ r, m: marcasDe(r, porId.get(r.jugador.id)) }));
  const alertas = con.filter((x) => x.m.some((k) => k.tipo === "alerta"));
  const certezas = con.filter((x) => !x.m.some((k) => k.tipo === "alerta") && x.m.some((k) => k.tipo === "certeza"));
  const habitual = con
    .filter((x) => !x.m.length)
    .sort((x, y) => Number(y.r.jugador.minutos >= 20) - Number(x.r.jugador.minutos >= 20) || desvioDe(y.r, porId.get(y.r.jugador.id)).riesgo - desvioDe(x.r, porId.get(x.r.jugador.id)).riesgo);
  const caja = (titulo: string, borde: string, l: typeof con, tipo: Marca["tipo"] | null) =>
    l.length === 0 ? (
      <p className="rounded-xl border px-3 py-2 text-xs font-bold uppercase tracking-[0.12em]" style={{ borderColor: borde, color: borde }}>
        {titulo}: ninguno
      </p>
    ) : (
    <div className="min-w-0 rounded-2xl border bg-white/[0.03] p-3" style={{ borderColor: borde }}>
      <p className="mb-2 text-xs font-black uppercase tracking-[0.14em]" style={{ color: borde }}>
        {titulo} · {l.length}
      </p>
      {l.length === 0 ? (
        <p className="text-xs text-white/45">Ninguno.</p>
      ) : (
        <ul className="space-y-1.5">
          {l.map(({ r, m }) => (
            <li key={r.jugador.id}>
              <button type="button" onClick={() => alElegir(r.jugador.id)} className="text-left text-[13px] font-semibold text-white hover:underline">
                <span className="tabular-nums text-white/50">{r.jugador.dorsal}</span> {r.jugador.nombre}
                <span className="ml-1 text-xs font-normal text-white/50">{r.jugador.minutos}′</span>
              </button>
              {!tipo && desvioDe(r, porId.get(r.jugador.id)).texto && (
                <p className="text-[12px] text-white/60">{desvioDe(r, porId.get(r.jugador.id)).texto}</p>
              )}
              {tipo && (
                <p className="text-xs text-white/65">
                  {m
                    .filter((k) => k.tipo === tipo)
                    .map((k) => k.texto)
                    .join(" · ")}
                </p>
              )}
              {/* La alerta, con su línea para el vídeo y la tarea (expertos, 14/11/2026). */}
              {tipo === "alerta" &&
                m
                  .filter((k) => k.tipo === "alerta" && k.video)
                  .slice(0, 1)
                  .map((k) => (
                    <p key={k.video} className="text-xs font-semibold text-white/80">
                      → Para el vídeo: {k.video}
                    </p>
                  ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
  return (
    <div className="space-y-2">
      <p className="text-xs text-white/50">
        Cada jugador en este partido frente a lo suyo de la temporada (Opta, por 90′; con 20′ jugados y 270′ en la temporada). Pincha un nombre para abrir su ficha.
      </p>
      <div className="grid gap-2 md:grid-cols-3">
        {caja("Alertas", "#FF6B6B", alertas, "alerta")}
        {caja("Certezas", "#3DDC97", certezas, "certeza")}
        {caja("Lo habitual (de más a menos riesgo)", color, habitual, null)}
      </div>
    </div>
  );
}

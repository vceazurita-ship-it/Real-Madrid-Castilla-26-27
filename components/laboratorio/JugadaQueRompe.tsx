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

import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";

import { useProximoRival } from "@/components/data/ClasificacionJusta";
import { Cesped, sx, sy } from "@/components/condicional/Secuencias";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { CASTILLA_OPTA, DOCS_OPTA, aObjetos, type TablaOpta } from "@/lib/opta";
import { CUERPO, casaEquipo, minutoTexto, rematesDe } from "@/lib/opta-eventos";
import { leeJugadores } from "@/lib/opta-directo-mapas";
import {
  EMPATE_XT,
  MIN_EVENTOS_PROPIOS,
  MIN_METROS,
  PARTIDOS_RIVAL,
  leeEventosJQR,
  seleccionNuestra,
  seleccionRival,
  type Jugada,
  type JugadorJQR,
  type PartidoJQR,
  type TramoJQR,
} from "@/lib/laboratorio/jugada-que-rompe";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[]; estado?: string };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { fecha?: string; equipos?: TablaOpta; eventos?: TablaOpta; jugadores?: TablaOpta };
type Modo = "rival" | "nosotros";

/** Cómo sale el Castilla en el índice del directo (como en components/data/TramoOpta.tsx). */
const NOMBRE_CASTILLA_DIRECTO = "Real Madrid II";
const AMARILLO = "#FFD84D";
const terminado = (p: PartidoArchivo) => /played|full/i.test(String(p.estado ?? ""));
const dec = (v: number, d = 2) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
const conSigno = (v: number, d = 2) => `${v >= 0 ? "+" : "−"}${dec(Math.abs(v), d)}`;
const corto = (n: string) => n.split(/\s+/).slice(-1)[0] || n;

export function JugadaQueRompe() {
  const { docs, cargando } = useDocsOpta<[Archivo]>("opta:directo:archivo");
  const archivo = docs[0];
  const proximo = useProximoRival();
  const [modo, setModo] = useState<Modo>("rival");

  const plan = useMemo(() => {
    const partidos = (archivo?.partidos ?? []).filter((p) => p?.partido && (p.equipos ?? []).length >= 2 && terminado(p));
    const recientes = (nombre: string) => partidos.filter((p) => (p.equipos ?? []).includes(nombre)).sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")));
    const nombres = [...new Set(partidos.flatMap((p) => p.equipos ?? []))].filter((n) => n !== NOMBRE_CASTILLA_DIRECTO);
    const rival = proximo ? casaEquipo(proximo, nombres.map((n) => ({ teamId: n, equipo: n }))) : null;
    return {
      rival,
      rivalIds: rival ? recientes(rival).slice(0, PARTIDOS_RIVAL) : [],
      nuestro: recientes(NOMBRE_CASTILLA_DIRECTO)[0] ?? null,
    };
  }, [archivo, proximo]);

  const elegidos = useMemo(() => (modo === "rival" ? plan.rivalIds : plan.nuestro ? [plan.nuestro] : []), [modo, plan]);
  const equipo = modo === "rival" ? plan.rival : NOMBRE_CASTILLA_DIRECTO;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["rival", `Próximo rival${plan.rival ? ` · ${plan.rival}` : ""}`],
            ["nosotros", "Nosotros (última jornada)"],
          ] as [Modo, string][]
        ).map(([m, t]) => (
          <button key={m} type="button" onClick={() => setModo(m)} className={`rounded-full border px-3.5 py-1.5 text-sm ${modo === m ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/65 hover:border-white/30"}`}>
            {t}
          </button>
        ))}
      </div>
      <Criterio modo={modo} />
      {cargando && !archivo ? (
        <p className="text-white/60">Leyendo el índice del evento a evento de Opta…</p>
      ) : modo === "rival" && !proximo ? (
        <p className="text-white/60">El calendario no da todavía el próximo rival.</p>
      ) : modo === "rival" && !plan.rival ? (
        <p className="text-white/60">El próximo rival ({proximo}) no sale en el evento a evento de Opta.</p>
      ) : !elegidos.length || !equipo ? (
        <p className="text-white/60">No hay partidos acabados con evento a evento de Opta.</p>
      ) : (
        <Calculo key={`${modo}-${elegidos.map((p) => p.partido).join(",")}`} modo={modo} equipo={equipo} partidos={elegidos} />
      )}
      <p className="text-[11px] text-white/45">Estimado con eventos de Opta · trayectoria aproximada entre eventos (no hay tracking).</p>
    </div>
  );
}

function Criterio({ modo }: { modo: Modo }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-white/65">
      <b className="text-white/80">Qué entra.</b>{" "}
      {modo === "rival"
        ? `Del próximo rival, sus 3 jugadores con más xT en sus últimos ${PARTIDOS_RIVAL} partidos con evento a evento y, de cada uno, hasta 5 jugadas.`
        : "De los nuestros, la mejor jugada de cada jugador en la última jornada."}{" "}
      Juego abierto (sin córner, falta ni saque de banda), en una posesión de su equipo en la que el jugador tiene {MIN_EVENTOS_PROPIOS} o más acciones o una conducción, y gana {MIN_METROS} m o más o entra en el área.{" "}
      <b className="text-white/80">La mejor</b>: la de más xT de la jugada; si dos están a ±{dec(EMPATE_XT)}, la de más metros.
    </div>
  );
}

function Calculo({ modo, equipo, partidos }: { modo: Modo; equipo: string; partidos: PartidoArchivo[] }) {
  const ids = useMemo(() => partidos.map((p) => String(p.partido)), [partidos]);
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));

  const grupos = useMemo<JugadorJQR[] | null>(() => {
    /* Mientras llegan, nada; si alguno no existe, se sigue con los que hay. */
    if (cargando && docs.some((d) => d == null)) return null;
    const ps: PartidoJQR[] = [];
    docs.forEach((d, i) => {
      if (!d) return;
      const eqs = aObjetos(d.equipos ?? null).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
      const suyo = modo === "nosotros" ? eqs.find((e) => e.teamId === CASTILLA_OPTA) : eqs.find((e) => e.equipo === equipo);
      const otro = eqs.find((e) => e.teamId && e.teamId !== suyo?.teamId);
      if (!suyo || !otro) return;
      ps.push({
        partido: ids[i],
        fecha: String(partidos[i].fecha ?? d.fecha ?? "").slice(0, 10),
        teamId: suyo.teamId,
        equipo: suyo.equipo,
        rivalId: otro.teamId,
        rival: otro.equipo,
        eventos: leeEventosJQR(d.eventos),
        jugadores: leeJugadores(d.jugadores),
      });
    });
    const conEventos = ps.filter((p) => p.eventos.length > 0);
    if (!conEventos.length) return [];
    return modo === "rival" ? seleccionRival(conEventos) : seleccionNuestra(conEventos[0]);
  }, [docs, cargando, ids, partidos, modo, equipo]);

  const lista = useMemo(() => (grupos ?? []).flatMap((g) => g.jugadas), [grupos]);
  const [elegida, setElegida] = useState("");
  const jugada = lista.find((j) => j.id === elegida) ?? lista[0] ?? null;

  if (grupos == null) return <p className="text-white/60">Leyendo el evento a evento de {partidos.length === 1 ? "su partido" : `sus ${partidos.length} partidos`}…</p>;
  if (!lista.length) return <p className="text-white/60">Ninguna jugada cumple el criterio en {partidos.length === 1 ? "este partido" : "estos partidos"}.</p>;

  return (
    <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="min-w-0 space-y-3 lg:max-h-[80vh] lg:overflow-y-auto lg:pr-1">
        {modo === "nosotros" && <p className="text-xs text-white/55">{partidos[0].equipos?.join(" – ")} · {String(partidos[0].fecha ?? "").slice(0, 10)}</p>}
        {grupos!.map((g) => (
          <div key={g.jugadorId} className="rounded-2xl border border-white/10 bg-white/[0.03] p-2.5">
            {modo === "rival" && (
              <div className="px-1.5 pb-2">
                <p className="text-sm font-semibold">
                  {g.dorsal && <span className="mr-1.5 tabular-nums text-white/55">{g.dorsal}</span>}
                  {g.jugador}
                </p>
                <p className="text-[11px] text-white/55">
                  xT {conSigno(g.xtPartidos ?? 0)} en sus {g.partidos} partidos · {g.total ? `mejores ${g.jugadas.length} de ${g.total} jugadas` : "ninguna jugada entra"}
                </p>
              </div>
            )}
            <ul className="space-y-1">
              {g.jugadas.map((j) => (
                <li key={j.id}>
                  <button type="button" onClick={() => setElegida(j.id)} className={`w-full rounded-xl border px-2.5 py-2 text-left text-sm ${jugada?.id === j.id ? "border-white/40 bg-white/10" : "border-transparent hover:border-white/20"}`}>
                    <span className="flex items-baseline gap-2">
                      <b className="min-w-0 truncate">{modo === "rival" ? `vs ${j.rival}` : j.jugador}</b>
                      <span className="ml-auto shrink-0 tabular-nums text-white/60">{minutoTexto(j.minuto, j.parte)}</span>
                    </span>
                    <span className="mt-0.5 block text-xs tabular-nums text-white/60">
                      {Math.round(j.metros)} m · xT {conSigno(j.xt)}
                      {j.final.remate ? ` · ${j.final.resultado.toLowerCase()}` : j.entraArea ? " · pisa el área" : ""}
                      {modo === "nosotros" && ` · mejor de ${g.total}`}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </aside>
      {jugada && <Detalle key={jugada.id} jugada={jugada} grupo={grupos!.find((g) => g.jugadorId === jugada.jugadorId) ?? null} />}
    </div>
  );
}

/** El punto del tramo `t` a la fracción `f` (0-1). */
const punto = (t: TramoJQR, f: number) => ({ x: t.x1 + (t.x2 - t.x1) * f, y: t.y1 + (t.y2 - t.y1) * f });

function Detalle({ jugada, grupo }: { jugada: Jugada; grupo: JugadorJQR | null }) {
  const [vuelta, setVuelta] = useState(0);
  const remate = jugada.final.remate ? jugada.final : null;
  /* La parte del cuerpo sólo está en opta:remates (pesa): se pide al abrir una jugada que acaba en remate. */
  const { docs } = useDocsOpta<[TablaOpta]>(...(remate ? [DOCS_OPTA.remates] : []));
  const cuerpo = useMemo(() => {
    if (!remate || !docs[0]) return null;
    const r = rematesDe(docs[0]).find((x) => x.partido === jugada.partido && x.parte === remate.parte && Math.abs(x.segundo - remate.segundo) <= 1 && x.tiradorId === remate.rematadorId);
    return r?.cuerpo ? (CUERPO[r.cuerpo] ?? null) : null;
  }, [docs, remate, jugada.partido]);

  return (
    <div className="min-w-0 space-y-3">
      <Campo key={vuelta} jugada={jugada} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setVuelta((v) => v + 1)} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/80 hover:bg-white/10">
          <RotateCcw size={14} /> Repetir
        </button>
        <VideoOpta
          evento={{ partido: jugada.partido, fecha: jugada.fecha, parte: remate ? remate.parte : jugada.parte, segundo: remate ? remate.segundo : jugada.segundo }}
          etiqueta="▶ Ver el vídeo"
          descripcion={`${jugada.jugador}, ${minutoTexto(jugada.minuto, jugada.parte)} vs ${jugada.rival}`}
        />
        {grupo && (
          <span className="text-xs text-white/55">
            {grupo.jugadas.findIndex((j) => j.id === jugada.id) > 0 ? `La ${grupo.jugadas.findIndex((j) => j.id === jugada.id) + 1}.ª` : "La mejor"} de {grupo.total} jugadas de {corto(jugada.jugador)}
            {grupo.partidos > 1 ? ` en ${grupo.partidos} partidos` : ""}
          </span>
        )}
      </div>
      <Tarjeta jugada={jugada} cuerpo={cuerpo} />
    </div>
  );
}

function Campo({ jugada }: { jugada: Jugada }) {
  const n = jugada.tramos.length;
  const dur = Math.max(2.5, n * 0.75);
  const [avance, setAvance] = useState(0);

  /* La estela se dibuja de una vez, tramo a tramo; el reloj vive en el efecto, nunca en el render. */
  useEffect(() => {
    let id = 0;
    let t0: number | null = null;
    const paso = (ahora: number) => {
      if (t0 == null) t0 = ahora;
      const v = Math.min(1, (ahora - t0) / 1000 / dur);
      setAvance(v);
      if (v < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [dur]);

  const hecho = avance * n;
  const visibles = jugada.tramos.map((t, i) => ({ t, f: Math.max(0, Math.min(1, hecho - i)) })).filter((v) => v.f > 0);
  /* El aro: donde está ahora el jugador (el final de su último tramo dibujado). */
  let aro = jugada.inicio;
  for (const { t, f } of visibles) {
    if (!t.suyo) continue;
    /* Conduce: va con el balón. Pasa o remata: se queda donde lo hizo. */
    aro = t.tipo === "conduccion" ? punto(t, f) : { x: t.x1, y: t.y1 };
  }
  const cabeza = visibles.length ? punto(visibles[visibles.length - 1].t, visibles[visibles.length - 1].f) : jugada.inicio;
  const { defensa, medio } = jugada.alturas;

  return (
    <div className="overflow-hidden rounded-2xl">
      <Cesped etiqueta={`La jugada de ${jugada.jugador}, ${minutoTexto(jugada.minuto, jugada.parte)}`}>
        {/* Las líneas del rival, tenues (estimadas). */}
        {(
          [
            [defensa, "defensa (est.)"],
            [medio, "medio (est.)"],
          ] as [number | null, string][]
        ).map(([h, t]) =>
          h == null ? null : (
            <g key={t} opacity={0.5}>
              <line x1={sx(h)} x2={sx(h)} y1={0} y2={sy(0)} stroke="#FF8A8A" strokeWidth={2} strokeDasharray="4 8" />
              <text x={sx(h) + 6} y={sy(0) - 8} fontSize={15} fill="#FF8A8A">
                {t}
              </text>
            </g>
          ),
        )}
        {/* La estela: amarilla la suya (continua en conducción, discontinua en pase), blanca la de los compañeros. */}
        {visibles.map(({ t, f }, i) => {
          const b = punto(t, f);
          const col = t.suyo ? AMARILLO : "rgba(255,255,255,0.6)";
          const ancho = t.suyo ? (t.tipo === "conduccion" ? 8 : 4) : 3;
          return (
            <g key={i}>
              {t.suyo && t.tipo === "conduccion" && <line x1={sx(t.x1)} y1={sy(t.y1)} x2={sx(b.x)} y2={sy(b.y)} stroke={AMARILLO} strokeOpacity={0.25} strokeWidth={22} strokeLinecap="round" />}
              <line
                x1={sx(t.x1)}
                y1={sy(t.y1)}
                x2={sx(b.x)}
                y2={sy(b.y)}
                stroke={t.tipo === "pase" && !t.ok ? "#FF8A8A" : col}
                strokeWidth={t.tipo === "remate" ? 5 : ancho}
                strokeLinecap="round"
                strokeDasharray={t.tipo === "pase" ? "12 9" : undefined}
              />
              {t.tipo === "remate" && f >= 1 && <circle cx={sx(100)} cy={sy(50)} r={10} fill="none" stroke={col} strokeWidth={4} />}
            </g>
          );
        })}
        <circle cx={sx(jugada.inicio.x)} cy={sy(jugada.inicio.y)} r={6} fill={AMARILLO} />
        <circle cx={sx(aro.x)} cy={sy(aro.y)} r={20} fill="none" stroke={AMARILLO} strokeWidth={4} />
        <text x={sx(aro.x)} y={sy(aro.y) - 28} textAnchor="middle" fontSize={18} fontWeight={800} fill={AMARILLO}>
          {jugada.dorsal ? `${jugada.dorsal} · ` : ""}
          {corto(jugada.jugador)}
        </text>
        <circle cx={sx(cabeza.x)} cy={sy(cabeza.y)} r={8} fill="#FFFFFF" stroke="#0B0F14" strokeWidth={2} />
      </Cesped>
    </div>
  );
}

/** La tarjeta estilo Astra: barra oscura siempre (también en modo día), como un rótulo de televisión. */
function Tarjeta({ jugada, cuerpo }: { jugada: Jugada; cuerpo: string | null }) {
  const f = jugada.final;
  const datos: [string, string, string][] = [["Metros ganados", `${Math.round(jugada.metros)} m`, ""]];
  if (jugada.lineas != null) datos.push(["Líneas superadas", String(jugada.lineas), "est."]);
  if (jugada.desde) datos.push([jugada.desde.desdeMedio ? `Desde medio campo al ${jugada.desde.hasta}` : `En campo rival hasta el ${jugada.desde.hasta}`, `${jugada.desde.s} s`, "≈"]);
  if (jugada.regates + jugada.duelos > 0) datos.push(["Rivales dejados atrás", String(jugada.regates + jugada.duelos), ""]);
  datos.push(["xT de la jugada", conSigno(jugada.xt, 3), ""]);

  let titular = "";
  let detalle = "";
  if (f.remate) {
    titular = f.dePrimeras ? "Remate de primeras" : "Remate";
    detalle = [f.rematadorId !== jugada.jugadorId ? `de ${f.rematador}` : "", cuerpo ?? "", f.xG != null ? `xG ${dec(f.xG)}` : "", f.resultado].filter(Boolean).join(" · ");
  } else titular = f.texto;

  return (
    <div className="overflow-hidden rounded-2xl" style={{ background: "#0B0F14", color: "#FFFFFF" }}>
      <div className="flex items-stretch">
        <div className="flex min-w-[64px] items-center justify-center px-3 text-2xl font-black tabular-nums" style={{ background: AMARILLO, color: "#0B0F14" }}>
          {jugada.dorsal || "—"}
        </div>
        <div className="min-w-0 flex-1 px-4 py-2.5">
          <p className="fuente-club truncate text-xl font-bold uppercase leading-tight tracking-wide">{jugada.jugador}</p>
          <p className="text-xs" style={{ color: "rgba(255,255,255,0.65)" }}>
            {jugada.equipo} · vs {jugada.rival} · {minutoTexto(jugada.minuto, jugada.parte)} · {jugada.fecha.split("-").reverse().join("/")}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px sm:grid-cols-3 xl:grid-cols-5" style={{ background: "rgba(255,255,255,0.08)" }}>
        {datos.map(([k, v, marca]) => (
          <div key={k} className="px-4 py-3" style={{ background: "#11161D" }}>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: "rgba(255,255,255,0.6)" }}>
              {k} {marca && <span style={{ color: AMARILLO }}>{marca}</span>}
            </p>
            <p className="fuente-club mt-0.5 text-2xl font-bold tabular-nums">
              {marca === "≈" ? "≈ " : ""}
              {v}
            </p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3" style={{ borderTop: `3px solid ${AMARILLO}` }}>
        <p className="fuente-club text-lg font-bold uppercase" style={{ color: AMARILLO }}>
          {titular}
        </p>
        {detalle && <p className="text-sm" style={{ color: "rgba(255,255,255,0.8)" }}>{detalle}</p>}
      </div>
      <p className="px-4 pb-3 text-[11px] leading-snug" style={{ color: "rgba(255,255,255,0.5)" }}>
        xT: suma de lo que cambia la amenaza esperada (rejilla de Karun Singh, la de «Quién crea la amenaza») con cada pase acertado y cada conducción de la jugada; suyo, {conSigno(jugada.xtSuyo, 3)}. Líneas: altura mediana de las acciones defensivas de sus defensas y sus medios en ese partido. «De primeras»: remate justo tras el pase, sin toque propio entre medias.
      </p>
    </div>
  );
}

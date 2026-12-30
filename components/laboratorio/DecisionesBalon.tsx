"use client";

/**
 * DECISIONES CON BALÓN (30/12/2026, sólo administrador; idea del hilo de
 * @carzo4 «¿Un pase acertado es siempre una buena decisión?»).
 * Las cuentas y lo que NO sabe el modelo, en lib/laboratorio/decisiones.ts.
 */
import { useEffect, useMemo, useState } from "react";

import { Bloque, Heroe, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { DOCS_OPTA } from "@/lib/opta";
import { terminado } from "@/lib/opta-archivo";
import { COLS, FILAS, MIN_PASES_JUGADOR, TERCIOS, UMBRAL_CONSERVADOR, leePartidos, modeloDe, opcion, partidoD, porJugador, porTiempo, retiene, type FilaJugador, type Modelo, type PaseLeido, type PartidoD } from "@/lib/laboratorio/decisiones";
import { VideoDecision, type DocDecisionVideo } from "@/components/laboratorio/VideoDecision";
import { NOMBRE_CASTILLA_DIRECTO } from "@/lib/laboratorio/jugada-que-rompe";
import { partidoDe, type DocPartido } from "@/lib/sala/modelo";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[]; estado?: string };
type Rango = "temporada" | "ultimos5" | "ultimo";

const pc = (v: number) => `${Math.round(v * 100)} %`;
/** La decisión y el resultado se leen en milésimas de xPV por pase (con signo). */
const mil = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v * 1000).toLocaleString("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
const fechaCorta = (f: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f);
  return m ? `${m[3]}/${m[2]}` : f;
};

export function DecisionesBalon() {
  const { docs: dArchivo } = useDocsOpta<[{ partidos?: PartidoArchivo[] }]>("opta:directo:archivo");
  const nuestros = useMemo(
    () =>
      (dArchivo[0]?.partidos ?? [])
        .filter((p) => p?.partido && (p.equipos ?? []).includes(NOMBRE_CASTILLA_DIRECTO) && terminado(p))
        .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? ""))),
    [dArchivo],
  );
  if (!dArchivo[0]) return <p className="text-sm text-white/60">Leyendo los partidos de Opta…</p>;
  if (!nuestros.length) return <p className="text-sm text-white/60">Opta aún no tiene partidos nuestros con evento a evento.</p>;
  return <Pantalla nuestros={nuestros} />;
}

function Pantalla({ nuestros }: { nuestros: PartidoArchivo[] }) {
  const ids = useMemo(() => nuestros.map((p) => String(p.partido)), [nuestros]);
  const { docs, cargando } = useDocsOpta<DocPartido[]>(...ids.map(DOCS_OPTA.directo));
  const partidos = useMemo<PartidoD[]>(() => {
    const out: PartidoD[] = [];
    docs.forEach((d, i) => {
      const p = d ? partidoDe(d as DocPartido) : null;
      if (!p || !p.nuestro || !p.eventos.length) return;
      const rival = (nuestros[i].equipos ?? []).find((e) => e !== NOMBRE_CASTILLA_DIRECTO) ?? "";
      out.push(partidoD(p, p.nuestro, rival));
    });
    return out;
  }, [docs, nuestros]);
  const [rango, setRango] = useState<Rango>("temporada");
  const [elegido, setElegido] = useState<string | null>(null);

  /* El modelo, con todos los partidos leídos (más muestra por zona); la lectura, con los del rango. */
  const calculo = useMemo(() => {
    if (!partidos.length) return null;
    const modelo = modeloDe(partidos);
    const sel = rango === "ultimo" ? partidos.slice(0, 1) : rango === "ultimos5" ? partidos.slice(0, 5) : partidos;
    const leidos = leePartidos(sel, modelo);
    const minimo = rango === "ultimo" ? 15 : rango === "ultimos5" ? 40 : MIN_PASES_JUGADOR;
    /* Dos «Martínez»: con el dorsal detrás, para no confundirlos. */
    const todos = porJugador(leidos, sel);
    const veces = new Map<string, number>();
    todos.forEach((f) => veces.set(f.nombre, (veces.get(f.nombre) ?? 0) + 1));
    const jugadores = todos.filter((f) => f.pases >= minimo).map((f) => ((veces.get(f.nombre) ?? 0) > 1 && f.dorsal ? { ...f, nombre: `${f.nombre} (${f.dorsal})` } : f));
    const nombres = new Map<string, string>();
    for (const pd of partidos) for (const [id, j] of Object.entries(pd.jugadores)) nombres.set(id, j.nombre);
    return { sel, leidos, jugadores, minimo, modelo, nombres };
  }, [partidos, rango]);

  if (!calculo) return <p className="text-sm text-white/60">{cargando ? `Leyendo el evento a evento de ${ids.length} partidos…` : "Sin evento a evento en los partidos de Opta."}</p>;
  const { sel, leidos, jugadores, minimo, modelo, nombres } = calculo;
  const base = leidos.filter((s) => s.ok && !s.pr && (s.t ?? 0) >= 2);
  const conservadores = leidos.filter((s) => s.conservador);
  const acierto = leidos.filter((s) => s.ok).length / Math.max(1, leidos.length);
  const pctCons = base.length ? conservadores.length / base.length : 0;
  const jugador = jugadores.find((j) => j.id === elegido) ?? jugadores[0] ?? null;
  const equipo = { decision: avg(leidos.map((s) => s.decision)), ejecucion: avg(leidos.map((s) => s.ejecucion)), resultado: avg(leidos.map((s) => s.resultado)) };
  const rotuloRango = rango === "ultimo" ? `el ${fechaCorta(sel[0].fecha)} ante ${sel[0].rival}` : `${sel.length} partidos`;

  return (
    <div className="grid min-w-0 gap-5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Segmentos
          etiqueta="Qué partidos"
          valor={rango}
          onCambia={setRango}
          opciones={[
            { k: "temporada", t: "Temporada", n: partidos.length },
            { k: "ultimos5", t: "Últimos 5" },
            { k: "ultimo", t: `Último · ${sel[0] && rango === "ultimo" ? sel[0].rival : partidos[0].rival}` },
          ]}
        />
        {cargando && <Pastilla color="#9CA3AF">leyendo {ids.length - partidos.length} partidos más…</Pastilla>}
      </div>

      <Bloque
        titulo="Pase acertado ≠ buena decisión"
        frase={`${pc(acierto)} de acierto, pero ${Math.round(pctCons * 100)} de cada 100 pases fáciles fueron por debajo de lo que da su zona`}
        info={<Metodo />}
      >
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
          <Heroe etiqueta="Acierto en el pase" valor={pc(acierto)} pie={`${leidos.length} pases en juego · ${rotuloRango}`} />
          <Heroe
            etiqueta="Acertados pero conservadores"
            valor={String(conservadores.length)}
            unidad={`de ${base.length}`}
            pie="completados, con 2 s o más y sin rival encima, que eligieron menos de lo que suele dar su zona"
          />
          <Heroe etiqueta="Valor de lo que elegimos" valor={mil(equipo.decision)} unidad="‰ xPV / pase" pie="frente a la opción habitual desde cada zona (0 = lo de siempre)" />
        </div>
      </Bloque>

      <Bloque
        titulo="Quién acierta y quién elige"
        frase={fraseMapa(jugadores)}
        info={
          <>
            Cada punto, un jugador con {minimo} pases o más en {rotuloRango}. A la derecha, más acierto; arriba, elige opciones que valen más que la habitual desde donde pasa (milésimas de xPV por pase). Las rayas son la media del equipo. Abajo a la derecha está el «95 % de acierto» del hilo: acierta mucho porque elige lo fácil. Pincha un punto para ver al jugador.
          </>
        }
      >
        <Dispersion jugadores={jugadores} elegido={jugador?.id ?? null} onElige={setElegido} />
      </Bloque>

      <EnVideo modelo={modelo} jugador={jugador && elegido ? jugador : null} />

      {jugador && <FichaJugador j={jugador} equipo={equipo} leidos={leidos.filter((s) => s.j === jugador.id)} nombres={nombres} />}

      <TiempoConBalon leidos={jugador && elegido ? leidos.filter((s) => s.j === jugador.id) : leidos} quien={jugador && elegido ? jugador.nombre : "el equipo"} />

      <Retiene leidos={jugador && elegido ? leidos.filter((s) => s.j === jugador.id) : leidos} equipo={leidos} quien={jugador && elegido ? jugador.nombre : "el equipo"} />
    </div>
  );
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

function fraseMapa(js: FilaJugador[]) {
  if (js.length < 3) return "Pocos jugadores con pases bastantes para compararlos";
  const mAcierto = avg(js.map((j) => j.acierto));
  const cons = [...js].filter((j) => j.acierto >= mAcierto).sort((a, b) => a.decision - b.decision)[0];
  const amb = [...js].sort((a, b) => b.decision - a.decision)[0];
  return `${amb.nombre} es quien más arriesga con criterio; ${cons.nombre} acierta mucho eligiendo lo fácil`;
}

function Metodo() {
  return (
    <>
      <b>Decisión</b>: lo que suele valer elegir ese pase (media del xPV de Opta de todos los pases entre esas dos zonas del campo, buenos y fallados) menos lo que vale de media pasar desde esa zona. <b>Ejecución</b>: salió o no, contra el % de acierto de ese pase. <b>Resultado</b>: el xPV real. «Acertado pero conservador» = completado, con 2 s o más, sin acción del rival a menos de 15 m en los 4 s anteriores, y una decisión por debajo de −{(UMBRAL_CONSERVADOR * 1000).toLocaleString("es-ES")}‰. Campo en {COLS} × {FILAS} zonas; el modelo aprende de todos los pases de nuestros partidos de Opta (los del rival también). <b>Sin tracking</b>: no ve dónde estaban compañeros y rivales, así que «la habitual» es lo que suele dar esa zona, no la mejor opción que había en esa jugada. Idea del hilo de @carzo4 en X (29/12/2026).
    </>
  );
}

/* Dispersión acierto × decisión: un gráfico, las medias como rayas. */
function Dispersion({ jugadores, elegido, onElige }: { jugadores: FilaJugador[]; elegido: string | null; onElige: (id: string) => void }) {
  if (!jugadores.length) return <p className="text-sm text-white/60">Nadie llega al mínimo de pases.</p>;
  const W = 640, H = 360, m = { l: 48, r: 16, t: 16, b: 40 };
  const xs = jugadores.map((j) => j.acierto), ys = jugadores.map((j) => j.decision);
  const x0 = Math.min(...xs) - 0.02, x1 = Math.max(...xs) + 0.02;
  const yAbs = Math.max(0.0005, ...ys.map(Math.abs)) * 1.15;
  const px = (v: number) => m.l + ((v - x0) / (x1 - x0)) * (W - m.l - m.r);
  const py = (v: number) => m.t + ((yAbs - v) / (2 * yAbs)) * (H - m.t - m.b);
  const mx = avg(xs);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Acierto en el pase frente al valor de lo que elige, por jugador">
      <line x1={px(mx)} x2={px(mx)} y1={m.t} y2={H - m.b} stroke="currentColor" className="text-white/25" strokeDasharray="5 5" />
      <line x1={m.l} x2={W - m.r} y1={py(0)} y2={py(0)} stroke="currentColor" className="text-white/25" strokeDasharray="5 5" />
      <text x={W - m.r} y={m.t + 12} textAnchor="end" fontSize="12" fill="currentColor" className="text-white/55">acierta y elige con ambición</text>
      <text x={W - m.r} y={H - m.b - 8} textAnchor="end" fontSize="12" fill="currentColor" className="text-white/55">acierta eligiendo lo fácil</text>
      <text x={m.l + 4} y={m.t + 12} fontSize="12" fill="currentColor" className="text-white/55">arriesga y falla más</text>
      <text x={(m.l + W - m.r) / 2} y={H - 8} textAnchor="middle" fontSize="12" fill="currentColor" className="text-white/60">% de acierto en el pase →</text>
      <text transform={`translate(14 ${(m.t + H - m.b) / 2}) rotate(-90)`} textAnchor="middle" fontSize="12" fill="currentColor" className="text-white/60">valor de lo que elige →</text>
      {[x0 + 0.02, mx, x1 - 0.02].map((v, i) => (
        <text key={i} x={px(v)} y={H - m.b + 16} textAnchor="middle" fontSize="11" fill="currentColor" className="text-white/50 font-mono">{pc(v)}</text>
      ))}
      {jugadores.map((j) => {
        const on = j.id === elegido;
        return (
          <g key={j.id} role="button" tabIndex={0} aria-label={`${j.nombre}: ${pc(j.acierto)} de acierto, decisión ${mil(j.decision)}‰`} onClick={() => onElige(j.id)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onElige(j.id)} className="cursor-pointer">
            <title>{`${j.nombre} · ${j.pases} pases · ${pc(j.acierto)} de acierto · decisión ${mil(j.decision)}‰ · ${j.conservadores} acertados pero conservadores`}</title>
            <circle cx={px(j.acierto)} cy={py(j.decision)} r={on ? 15 : 12} fill={on ? ORO_CP : "#1f2a37"} stroke={on ? "#fff" : ORO_CP} strokeWidth={on ? 2 : 1.5} />
            <text x={px(j.acierto)} y={py(j.decision) + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill={on ? "#0B0F14" : "#fff"}>{j.dorsal}</text>
            <text x={px(j.acierto)} y={py(j.decision) - (on ? 19 : 16)} textAnchor="middle" fontSize="11" fill="currentColor" className="text-white/75">{j.nombre}</text>
          </g>
        );
      })}
    </svg>
  );
}

/* La ficha: las tres dimensiones contra el equipo y dónde elige lo fácil. */
function FichaJugador({ j, equipo, leidos, nombres }: { j: FilaJugador; equipo: { decision: number; ejecucion: number; resultado: number }; leidos: PaseLeido[]; nombres: Map<string, string> }) {
  const [verCampo, setVerCampo] = useState<"conservadores" | "traslada">("conservadores");
  const cons = leidos.filter((s) => s.conservador);
  const tras = leidos.filter((s) => s.traslada);
  const pTras = j.conReceptor ? j.trasladan / j.conReceptor : 0;
  const pTrasHab = j.conReceptor ? j.trasladanHabitual / j.conReceptor : 0;
  /* A quién se los da: los receptores que más la pierden tras su pase. */
  const aQuien = [...tras.reduce((m, s) => m.set(s.r ?? "", (m.get(s.r ?? "") ?? 0) + 1), new Map<string, number>())]
    .filter(([id]) => id)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, n]) => `${nombres.get(id) ?? "?"} (${n})`);
  const dims = [
    { t: "Decisión", v: j.decision, e: equipo.decision, u: "‰ xPV", f: mil },
    { t: "Ejecución", v: j.ejecucion, e: equipo.ejecucion, u: "pts de acierto", f: (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v * 100).toLocaleString("es-ES", { maximumFractionDigits: 1 })}` },
    { t: "Resultado", v: j.resultado, e: equipo.resultado, u: "‰ xPV", f: mil },
  ];
  return (
    <Bloque
      id="x-idea-2137968394867753304-2"
      titulo={`${j.nombre} · decisión, ejecución y resultado`}
      frase={`${pc(j.acierto)} de acierto; ${j.conservadores} de ${j.base} pases fáciles por debajo de su zona (${j.base ? Math.round((j.conservadores / j.base) * 100) : 0} %); ${pc(pTras)} trasladan el problema (lo habitual en sus zonas, ${pc(pTrasHab)})`}
      info={<>Por pase. Decisión y resultado en milésimas de xPV; ejecución en puntos de acierto por encima o por debajo de lo que suele salir ese pase. La raya es la media del equipo. En el campo, sus «acertados pero conservadores»: de dónde sale cada uno (punto) y adónde va (flecha). Tiempo medio con balón: {j.tiempoMedio != null ? `${j.tiempoMedio.toLocaleString("es-ES", { maximumFractionDigits: 1 })} s` : "—"}.</>}
    >
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="grid content-start gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">Traslada el problema</span>
              <span className="font-mono text-lg font-bold tabular-nums text-white">
                {pc(pTras)} <span className="text-xs font-normal text-white/50">de sus pases buenos · habitual {pc(pTrasHab)}</span>
              </span>
            </div>
            <div className="relative mt-1 h-2.5 w-full rounded-full bg-white/[0.06]" aria-hidden>
              <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, pTras * 300)}%`, background: pTras > pTrasHab ? "#f59e0b" : ORO_CP }} />
              <div className="absolute -top-1 w-[2px] bg-white/70" style={{ left: `${Math.min(100, pTrasHab * 300)}%`, height: 18 }} />
            </div>
          </div>
          {dims.map((d) => {
            const tope = Math.max(Math.abs(d.v), Math.abs(d.e), 1e-6) * 1.2;
            const pos = (v: number) => 50 + (v / tope) * 50;
            return (
              <div key={d.t} className="min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">{d.t}</span>
                  <span className="font-mono text-lg font-bold tabular-nums text-white">
                    {d.f(d.v)} <span className="text-xs font-normal text-white/50">{d.u} · equipo {d.f(d.e)}</span>
                  </span>
                </div>
                <div className="relative mt-1 h-2.5 w-full rounded-full bg-white/[0.06]" aria-hidden>
                  <div className="absolute inset-y-0 w-px bg-white/30" style={{ left: "50%" }} />
                  <div className="absolute inset-y-0 rounded-full" style={{ left: `${Math.min(50, pos(d.v))}%`, width: `${Math.abs(pos(d.v) - 50)}%`, background: ORO_CP }} />
                  <div className="absolute -top-1 w-[2px] bg-white/70" style={{ left: `${pos(d.e)}%`, height: 18 }} />
                </div>
              </div>
            );
          })}
        </div>
        <div className="grid min-w-0 content-start gap-2">
          <Segmentos
            etiqueta="Qué pases en el campo"
            pequeño
            valor={verCampo}
            onCambia={setVerCampo}
            opciones={[
              { k: "conservadores", t: "Conservadores", n: cons.length },
              { k: "traslada", t: "Trasladan el problema", n: tras.length },
            ]}
          />
          <Campo pases={verCampo === "traslada" ? tras : cons} que={verCampo} nombres={nombres} />
          {verCampo === "traslada" && aQuien.length ? <p className="text-[11px] text-white/60">Se los da sobre todo a {aQuien.join(", ")}.</p> : null}
        </div>
      </div>
    </Bloque>
  );
}

function Campo({ pases, que = "conservadores", nombres }: { pases: PaseLeido[]; que?: "conservadores" | "traslada"; nombres?: Map<string, string> }) {
  const rotulo = que === "traslada" ? "pases acertados que trasladan el problema" : "pases acertados pero conservadores";
  const W = 1050, H = 680;
  const X = (x: number) => x * 10.5, Y = (y: number) => (100 - y) * 6.8;
  return (
    <figure className="m-0 min-w-0">
      <svg viewBox={`-10 -10 ${W + 20} ${H + 20}`} className="block h-auto w-full rounded-xl" role="img" aria-label={`${pases.length} ${rotulo}`}>
        <defs>
          <marker id="flecha-dec" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={ORO_CP} />
          </marker>
        </defs>
        <rect x="0" y="0" width={W} height={H} fill="#0d3b2a" />
        <g fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="3">
          <rect x="0" y="0" width={W} height={H} />
          <line x1={W / 2} y1="0" x2={W / 2} y2={H} />
          <circle cx={W / 2} cy={H / 2} r="91.5" />
          <rect x="0" y={H / 2 - 201.6} width="165" height="403.2" />
          <rect x={W - 165} y={H / 2 - 201.6} width="165" height="403.2" />
        </g>
        {pases.map((s, i) => (
          <g key={i}>
            <title>{`${fechaCorta(s.fecha)} · ${s.rival} · ${s.p}.ª parte, min ${Math.floor(s.m) + 1} · ${s.t ?? "?"} s con balón · decisión ${mil(s.decision)}‰${que === "traslada" ? ` · a ${nombres?.get(s.r ?? "") ?? "?"}, que la pierde en ≤ 5 s (habitual ${pc(s.trHabitual)})` : ""}`}</title>
            <line x1={X(s.x)} y1={Y(s.y)} x2={X(s.fx)} y2={Y(s.fy)} stroke={ORO_CP} strokeOpacity="0.7" strokeWidth="3" markerEnd="url(#flecha-dec)" />
            <circle cx={X(s.x)} cy={Y(s.y)} r="7" fill="#fff" />
          </g>
        ))}
        <text x={W - 12} y={H - 14} textAnchor="end" fontSize="22" fill="#fff" fillOpacity="0.6">ataca →</text>
      </svg>
      <figcaption className="mt-1 text-[11px] text-white/55">{pases.length ? `${pases.length} ${rotulo}` : que === "traslada" ? "Ningún pase acertado que traslade el problema" : "Ningún pase acertado pero conservador"} · pasa el ratón por una flecha para ver partido y minuto</figcaption>
    </figure>
  );
}

/* La «ventana» del hilo sin tracking: qué cambia con más o menos tiempo con balón. */
function TiempoConBalon({ leidos, quien }: { leidos: PaseLeido[]; quien: string }) {
  const filas = porTiempo(leidos).filter((f) => f.pases > 0);
  if (filas.length < 2) return null;
  const mejor = [...filas].sort((a, b) => b.progresivos - a.progresivos)[0];
  const maxP = Math.max(...filas.map((f) => f.progresivos), 0.01);
  return (
    <Bloque
      titulo="Tiempo con balón · qué gana o pierde"
      frase={`${quien[0].toUpperCase()}${quien.slice(1)} progresa más con ${mejor.t.toLowerCase()} (${pc(mejor.progresivos)} de pases hacia delante)`}
      info={<>Segundos desde que recibe (el pase que le llega o su recuperación) hasta que pasa; los pases sin ese dato no cuentan. «Progresivo» = avanza 10 m o más hacia la portería rival. Es la «ventana de oportunidad» del hilo vista sin tracking: si con un contacto más gana o pierde progresión y acierto. Con un jugador elegido en el mapa, son sus pases.</>}
    >
      <div className="grid min-w-0 gap-2">
        {filas.map((f) => (
          <div key={f.t} className="grid min-w-0 grid-cols-[7.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_6rem]">
            <span className="text-xs text-white/70">{f.t}</span>
            <div className="h-3 min-w-0 rounded-full bg-white/[0.06]" title={`${pc(f.progresivos)} progresivos`}>
              <div className="h-full rounded-full" style={{ width: `${(f.progresivos / maxP) * 100}%`, background: f === mejor ? ORO_CP : "rgba(200,169,107,0.45)" }} />
            </div>
            <span className="text-right font-mono text-xs tabular-nums text-white/80">
              {pc(f.progresivos)} <span className="text-white/45">· {pc(f.acierto)} ok</span>
            </span>
          </div>
        ))}
        <p className="text-[11px] text-white/50">Barra: % de pases progresivos · a la derecha, el acierto · {filas.reduce((a, f) => a + f.pases, 0)} pases con tiempo conocido.</p>
      </div>
    </Bloque>
  );
}

/* ¿Qué gana o pierde cuando retiene? (cola de ideas de X, @carzo4): < 2, 2-4 y > 4 s, por tercio. */
function Retiene({ leidos, equipo, quien }: { leidos: PaseLeido[]; equipo: PaseLeido[]; quien: string }) {
  const filas = retiene(leidos).filter((f) => f.total.pases > 0);
  if (filas.length < 2) return null;
  const ref = retiene(equipo);
  const mejor = [...filas].filter((f) => f.total.pases >= 15).sort((a, b) => b.total.decision - a.total.decision)[0] ?? filas[0];
  const celda = (c: { pases: number; acierto: number; decision: number; perdidas: number }, r?: { decision: number }) =>
    c.pases < 8 ? (
      <span className="text-white/35">—</span>
    ) : (
      <span className="font-mono tabular-nums">
        <span className={r && c.decision > r.decision ? "text-emerald-300" : r && c.decision < r.decision ? "text-amber-300" : "text-white"}>{mil(c.decision)}</span>
        <span className="text-white/45"> · {pc(c.acierto)} · {pc(c.perdidas)} pérd.</span>
      </span>
    );
  return (
    <Bloque
      id="x-idea-2137968390212046882-1"
      titulo="Cuando retiene · qué gana o pierde"
      frase={`${quien[0].toUpperCase()}${quien.slice(1)} decide mejor con ${mejor.tramo} con balón (${mil(mejor.total.decision)}‰ por pase)`}
      info={<>Por tramo de tiempo con balón: el valor de lo que elige (‰ de xPV frente a lo habitual desde su zona; verde si está por encima del equipo en ese tramo y tercio, ámbar si por debajo), su acierto y el % de pases perdidos, en total y por tercio del campo donde pasa. Con menos de 8 pases en una casilla no se enseña. El tiempo es aproximado: Opta no marca el instante del control, se cuenta desde el pase que le llega o su recuperación. Sin tracking no se ve cuándo se abre o se cierra una línea de pase.</>}
    >
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-[0.14em] text-white/50">
              <th className="py-1 pr-2 font-semibold">Con balón</th>
              <th className="py-1 pr-2 font-semibold">Total</th>
              {TERCIOS.map((t) => (
                <th key={t} className="py-1 pr-2 font-semibold">{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const r = ref.find((x) => x.tramo === f.tramo);
              return (
                <tr key={f.tramo} className={`border-t border-white/[0.06] ${f === mejor ? "bg-white/[0.04]" : ""}`}>
                  <td className="py-1.5 pr-2 text-white/80">{f.tramo} <span className="text-white/40">({f.total.pases})</span></td>
                  <td className="py-1.5 pr-2">{celda(f.total, r?.total)}</td>
                  {f.tercios.map((c, k) => (
                    <td key={k} className="py-1.5 pr-2">{celda(c, r?.tercios[k])}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Bloque>
  );
}

/* ------------------------------------------------------------------ */
/*  EN VÍDEO (el hilo de @carzo4 pintado sobre la tele)                */
/* ------------------------------------------------------------------ */

type LineaIndice = { estado: string; clase?: string; jugador?: string; nombre?: string; segundo?: number; parte?: number; video?: string | null; hecho?: string };
const CLASE_TXT: Record<string, string> = { conservador: "Conservador", traslada: "Traslada el problema", mejor: "Buena decisión" };

function EnVideo({ modelo, jugador }: { modelo: Modelo; jugador: FilaJugador | null }) {
  const [indice, setIndice] = useState<Record<string, LineaIndice> | null>(null);
  const [abierto, setAbierto] = useState<DocDecisionVideo | null>(null);
  const [cargandoClip, setCargandoClip] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/docs?key=decisiones-video:indice")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => vivo && setIndice((j?.data?.clips as Record<string, LineaIndice>) ?? {}))
      .catch(() => vivo && setIndice({}));
    return () => {
      vivo = false;
    };
  }, []);
  const clips = Object.entries(indice ?? {})
    .filter(([, c]) => c.video && c.estado !== "descartada" && (!jugador || c.jugador === jugador.id))
    .sort((a, b) => String(b[1].hecho ?? "").localeCompare(String(a[1].hecho ?? "")));
  const abre = async (clave: string) => {
    setCargandoClip(clave);
    try {
      const r = await fetch(`/api/docs?key=${encodeURIComponent(`decisiones-video:${clave.split("|").join(":")}`)}`);
      const j = r.ok ? await r.json() : null;
      if (j?.data?.video) setAbierto(j.data as DocDecisionVideo);
    } finally {
      setCargandoClip(null);
    }
  };
  if (indice == null) return null;
  return (
    <Bloque
      titulo="En vídeo · el pase pintado sobre la tele"
      frase={clips.length ? `${clips.length} pases${jugador ? ` de ${jugador.nombre}` : ""} con la jugada leída del vídeo` : jugador ? `Aún no hay pases de ${jugador.nombre} en vídeo` : "Los primeros pases en vídeo llegan con la pasada de la noche"}
      info={<>Como en el vídeo del hilo de @carzo4: sobre el corte de Opta, cada jugador con su estela; en el pase, la línea a cada compañero a la vista con lo que suele salir ese pase desde ahí (verde ≥ 80 %, ámbar ≥ 60 %, rojo por debajo), en verde grueso la opción que más suele valer y en blanco discontinuo la que dio; y el rival más cercano con su distancia, a qué velocidad se acerca y en cuánto llega. Los jugadores y el campo los lee del vídeo el ordenador del club cada noche (el motor de visión, en la CPU) en los pases que más dicen de nuestros 3 últimos partidos: los acertados pero conservadores, los que trasladan el problema y las mejores decisiones. El sitio de cada uno tiene 2-4 m de error; quien está fuera de plano no tiene línea.</>}
    >
      {clips.length ? (
        <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {clips.slice(0, 24).map(([clave, c]) => (
            <button
              key={clave}
              type="button"
              onClick={() => void abre(clave)}
              className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-left hover:bg-white/[0.07]"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-white">{cargandoClip === clave ? "…" : "▶"}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-white">{c.nombre ?? "?"} · {Math.floor((c.segundo ?? 0) / 60)}′</span>
                <span className="block truncate text-[11px] text-white/55">{CLASE_TXT[c.clase ?? ""] ?? c.clase}{c.estado === "estimada" ? " · lectura estimada" : ""}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-sm text-white/60">El ordenador del club los prepara de noche: cada pase pasa por el motor que lee a los jugadores del vídeo (unos 3 min por corte).</p>
      )}
      {abierto ? <VideoDecision doc={abierto} probabilidad={(x, y, fx, fy) => opcion(modelo, x, y, fx, fy)} alCerrar={() => setAbierto(null)} /> : null}
    </Bloque>
  );
}

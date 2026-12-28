"use client";

/**
 * EL PANEL DE PASES DE LA SALA (28/11/2026, petición de David, analista):
 * mapa de pases, matriz pasador × receptor interactiva, tramos de tiempo,
 * reproductor cronológico con el vídeo de cada instante, completado e
 * incompleto diferenciados y las secuencias que llegan al último cuarto.
 * «Info más gestionable en tiempo real… veo demasiado xG»: aquí no hay xG.
 *
 * Las cuentas, en lib/sala/pases.ts. Como el resto de la sala, todo llega
 * hasta el minuto que se ve (directo o repetición).
 */

import { useEffect, useMemo, useState } from "react";
import { Pause, Play, SkipBack, SkipForward, X } from "lucide-react";

import { VideoOpta } from "@/components/opta/VideoOpta";
import { Lineas, NombreEquipo, Panel, Pastilla, S, type EnlaceJugador } from "@/components/sala/piezas";
import { InfoTip } from "@/components/ui/kit";
import { alMinuto, type Habitual } from "@/lib/sala/historial";
import { nombreEquipoCorto, reloj, rotuloJugador, type Lado, type Partido, type Ventana } from "@/lib/sala/modelo";
import { EVENTO_PASES_TRAMO, type PasesTramo } from "@/lib/sala/esteril";
import { BLOQUES, ULTIMO_CUARTO, bloqueDe, matriz, metros, pasesHasta, secuenciasUltimoCuarto, type Pase, type Secuencia, type TramoPase } from "@/lib/sala/pases";

type Estado = "todos" | "ok" | "fallo";
type Foco = { k: "pareja"; a: string; b: string } | { k: "pasa"; id: string } | { k: "recibe"; id: string } | { k: "secuencia"; n: number } | null;

/* 29/11/2026 (el analista): los fallados, con la misma flecha que los completados pero en rojo. */
const ROJO = "#FF4D5E";
/** ¿El color del equipo ya es rojizo? Entonces el fallado va en naranja, para que no se confunda. */
const esRojizo = (hex: string) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex);
  if (!m) return false;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => parseInt(x, 16));
  return r > 150 && r > g * 1.6 && r > b * 1.6;
};
const FALLO = S.aviso;
const px = (x: number) => x * 10.5;
const py = (y: number) => (100 - y) * 6.8;
const mezcla = (c: string, pct: number) => `color-mix(in srgb, ${c} ${Math.round(pct)}%, transparent)`;
const pc = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)} %` : "—");
/** Con menos pases que estos, el acierto de un jugador en la matriz es tendencia (30/11/2026, jueces: Fettal 2, Mestre 1). */
const MUESTRA_PASES = 15;
const FINAL: Record<Secuencia["final"], { t: string; c: string }> = {
  gol: { t: "gol", c: S.oro },
  remate: { t: "remate", c: S.favor },
  perdida: { t: "pérdida", c: FALLO },
  parada: { t: "a balón parado", c: S.info },
  sigue: { t: "sigue", c: S.tenue },
};
const VELOCIDADES = [
  { ms: 1400, t: "lento" },
  { ms: 700, t: "normal" },
  { ms: 300, t: "rápido" },
];

export function Pases({ p, t, v, habituales, enlace }: { p: Partido; t: number; v: Ventana; habituales?: { L: Habitual | null; V: Habitual | null }; enlace?: EnlaceJugador }) {
  /* 29/11/2026 (marketing: «un muro de texto»): la lista cronológica, plegada hasta que se pide o se reproduce. */
  const [verLista, setVerLista] = useState(false);
  const [verMatriz, setVerMatriz] = useState(false);
  /* 14/12/2026 (2.ª vuelta, marketing): el párrafo del tramo, en una línea; el resto, al tocar «?». */
  const [verTramo, setVerTramo] = useState(false);
  /* 29/11/2026 (análisis): las 5 secuencias más recientes y «ver todas». */
  const [todasSec, setTodasSec] = useState(false);
  const [lado, setLado] = useState<Lado>(p.nuestro ?? "L");
  /*
  | 07/12/2026 (jueces: «dos selectores de tramo»): el tramo es el de «Mirar», arriba, y
  | se dice en el subtítulo. Las barras de las secuencias sólo filtran su lista
  | (un bloque de 15′), con su sello y «quitar».
  */
  const [bloqueSec, setBloqueSec] = useState<TramoPase | null>(null);
  const tramo = bloqueSec ?? "arriba";
  const [estado, setEstado] = useState<Estado>("todos");
  const [conAbp, setConAbp] = useState(false);
  const [foco, setFoco] = useState<Foco>(null);
  const [minPases, setMinPases] = useState(3);
  /* El reproductor: qué pase (por su índice en la lista) y con qué firma de filtros; si cambian los filtros, vuelve al principio. */
  const [rep, setRep] = useState<{ firma: string; idx: number } | null>(null);
  const [play, setPlay] = useState(false);
  const [vel, setVel] = useState(700);
  /*
  | 12/12/2026 (idea de X, dominio estéril): el aviso de Tendencia abre aquí los pases de un
  | equipo en un tramo de 15′ (por el reloj, como Opta). Manda sobre «Mirar» hasta que se quita.
  */
  const [bloqueRep, setBloqueRep] = useState<number | null>(null);
  useEffect(() => {
    const oye = (ev: Event) => {
      const d = (ev as CustomEvent<PasesTramo>).detail;
      if (!d) return;
      setLado(d.lado);
      setBloqueRep(d.b);
      setFoco(null);
      setEstado("todos");
      setPlay(false);
      setRep(null);
      setVerLista(true);
    };
    window.addEventListener(EVENTO_PASES_TRAMO, oye);
    return () => window.removeEventListener(EVENTO_PASES_TRAMO, oye);
  }, []);

  /* Dos del mismo apellido (Martínez, 5 y 16) o el mismo en los dos equipos (Aguado de cada lado): la regla de `rotuloJugador`. */
  const nombre = (id: string) => (p.jugadores.has(id) ? rotuloJugador(p, id) : "?");
  const dorsal = (id: string) => p.jugadores.get(id)?.dorsal ?? "";
  const color = lado === "L" ? p.local.color : p.visitante.color;
  const rojo = esRojizo(color) ? S.aviso : ROJO;
  const corto = (l: Lado) => nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre);

  const enTramo = useMemo<(parte: number, min: number, reloj: number) => boolean>(() => {
    /* La ventana de arriba va en tiempo de juego (`min`); los bloques de 15′, por el reloj (`reloj`), como Opta. */
    return (parte: number, min: number) => min >= v.desde && min <= v.hasta && (!v.parte || parte === v.parte);
  }, [v.desde, v.hasta, v.parte]);

  const todos = useMemo(() => pasesHasta(p, t), [p, t]);
  const delTramo = useMemo(
    () => todos.filter((x) => x.lado === lado && (bloqueRep != null ? bloqueDe(x.parte, x.reloj) === bloqueRep : enTramo(x.parte, x.min, x.reloj)) && (conAbp || !x.saque)),
    [todos, lado, enTramo, conAbp, bloqueRep],
  );
  const m = useMemo(() => matriz(p, delTramo), [p, delTramo]);

  const secuencias = useMemo(() => secuenciasUltimoCuarto(p, t), [p, t]);
  const susSecuencias = useMemo(
    () => secuencias.filter((s) => s.lado === lado && enTramo(s.parte, s.desde, s.relojDesde) && s.completados >= minPases && (!bloqueSec || bloqueDe(s.parte, s.relojDesde) === Number(bloqueSec.slice(1)))),
    [secuencias, lado, enTramo, minPases, bloqueSec],
  );
  const secFoco = foco?.k === "secuencia" ? (susSecuencias[foco.n] ?? null) : null;

  const visibles = useMemo(() => {
    if (secFoco) return secFoco.pases;
    return delTramo.filter((x) => {
      if (estado === "ok" && !x.ok) return false;
      if (estado === "fallo" && x.ok) return false;
      if (!foco) return true;
      if (foco.k === "pareja") return x.jugador === foco.a && x.receptor === foco.b;
      if (foco.k === "pasa") return x.jugador === foco.id;
      if (foco.k === "recibe") return x.receptor === foco.id;
      return true;
    });
  }, [delTramo, estado, foco, secFoco]);

  const firma = `${lado}|${tramo}|${bloqueRep}|${estado}|${conAbp}|${JSON.stringify(foco)}|${minPases}`;
  const idx = rep && rep.firma === firma ? Math.min(rep.idx, visibles.length - 1) : null;
  const actual = idx != null && idx >= 0 ? visibles[idx] : null;
  const ir = (i: number) => setRep({ firma, idx: Math.max(0, Math.min(visibles.length - 1, i)) });

  /* Reproducir: un pase cada `vel` ms; al llegar al último, se para (sin setState en el efecto: `sonando` ya lo dice). */
  const sonando = play && idx != null && visibles.length > 0 && idx < visibles.length - 1;
  useEffect(() => {
    if (!sonando) return;
    const id = window.setInterval(() => setRep((r) => ({ firma, idx: r && r.firma === firma ? r.idx + 1 : 0 })), vel);
    return () => window.clearInterval(id);
  }, [sonando, vel, firma]);

  const cambiaFoco = (f: Foco) => {
    setPlay(false);
    setFoco((ahora) => (JSON.stringify(ahora) === JSON.stringify(f) ? null : f));
  };

  /* Las cifras de la cabecera: sin xG, lo que se puede corregir desde la banda. */
  const resumen = useMemo(() => {
    const ok = delTramo.filter((x) => x.ok);
    return {
      intentos: delTramo.length,
      ok: ok.length,
      progresivos: ok.filter((x) => x.progresivo).length,
      alCuarto: ok.filter((x) => x.fx >= ULTIMO_CUARTO).length,
      largos: delTramo.filter((x) => metros(x) >= 30),
      largosOk: delTramo.filter((x) => metros(x) >= 30 && x.ok).length,
    };
  }, [delTramo]);
  const porBloque = useMemo(() => {
    const n = BLOQUES.map(() => ({ L: 0, V: 0 }));
    for (const s of secuencias) if (s.completados >= minPases) n[bloqueDe(s.parte, s.relojDesde)][s.lado]++;
    return n;
  }, [secuencias, minPases]);
  const hayBloque = useMemo(() => {
    const h = BLOQUES.map(() => false);
    for (const x of todos) h[bloqueDe(x.parte, x.reloj)] = true;
    return h;
  }, [todos]);
  const maxBloque = Math.max(1, ...porBloque.map((b) => Math.max(b.L, b.V)));
  /* Lo que suele a este minuto (sus 5 últimos partidos): sólo con el partido entero hasta aquí y sin saques, que es como se cuenta lo habitual. */
  const hab = habituales?.[lado] ?? null;
  const conSuele = !!hab && bloqueRep == null && v.desde === 0 && !v.parte && !conAbp && minPases === 3;
  /*
   * 30/11/2026 (jueces: «En una mirada» decía 21 y 46 y este bloque 16 y 57): eran
   * equipos distintos (allí el rival, aquí el elegido) y otra base (allí la media
   * de «suele» y «le conceden»). Ahora las dos piezas dan, del mismo equipo, el
   * mismo «suele» y el mismo «le conceden» (huella de lib/sala/historial.ts, sin
   * saques, partido entero hasta el minuto que se ve), y cada una dice de quién es.
   */
  const otroHab = habituales?.[lado === "L" ? "V" : "L"] ?? null;
  const fmt1 = (x: number) => x.toLocaleString("es-ES", { maximumFractionDigits: 1 });
  const suele = (f: (h: Habitual["hace"]) => number) =>
    conSuele && hab ? ` · suele ${fmt1(alMinuto(f(hab.hace), hab.hace, t))}${otroHab ? ` · ${corto(lado === "L" ? "V" : "L")} concede ${fmt1(alMinuto(f(otroHab.concede), otroHab.concede, t))}` : ""}` : "";
  const remates = susSecuencias.filter((s) => s.final === "remate" || s.final === "gol").length;
  /*
   * 28/12/2026 (análisis: aquí salía «suele 85 %» y en «En una mirada», «80 % esperado»): la misma referencia
   * primero, el esperado (la media de su acierto habitual y el que concede el rival, como En una mirada y
   * Tendencia), y detrás el «suele».
   */
  const aciertoSuele = conSuele && hab && hab.hace.intentos ? hab.hace.ok / hab.hace.intentos : null;
  const aciertoConcede = conSuele && otroHab && otroHab.concede.intentos ? otroHab.concede.ok / otroHab.concede.intentos : null;
  const aciertoRefs = [aciertoSuele, aciertoConcede].filter((x): x is number => x != null);
  const aciertoEsperado = aciertoRefs.length ? aciertoRefs.reduce((a, b) => a + b, 0) / aciertoRefs.length : null;

  const textoFoco = !foco
    ? ""
    : foco.k === "pareja"
      ? `${nombre(foco.a)} → ${nombre(foco.b)}`
      : foco.k === "pasa"
        ? `pases de ${nombre(foco.id)}`
        : foco.k === "recibe"
          ? `pases a ${nombre(foco.id)}`
          : secFoco
            ? `secuencia del ${reloj(secFoco.relojDesde, secFoco.parte)}`
            : "";
  const nombreTramo = bloqueRep != null ? `el ${BLOQUES[bloqueRep].t}` : v.nombre;
  /*
  | 07/12/2026 (jueces: «4-0, 5-1… se leen como marcadores» y «destacar el tramo
  | extremo»): el bloque de 15′ donde un equipo acumula más parte de sus
  | secuencias (6 o más en total y un 35 % o más en ese bloque), con su frase.
  */
  const extremo = (() => {
    let mejor: { i: number; l: Lado; n: number; total: number } | null = null;
    for (const l of ["L", "V"] as Lado[]) {
      const total = porBloque.reduce((a, b) => a + b[l], 0);
      if (total < 6) continue;
      porBloque.forEach((b, i) => {
        if (b[l] / total >= 0.35 && (!mejor || b[l] / total > mejor.n / mejor.total)) mejor = { i, l, n: b[l], total };
      });
    }
    return mejor as { i: number; l: Lado; n: number; total: number } | null;
  })();

  /* Lo que se pinta: en el reproductor, el pase actual y los cuatro anteriores; si no, todos los visibles. */
  /* En una secuencia, la cadena entera: lo ya jugado encendido y lo que falta, tenue. */
  const pintar: { x: Pase; peso: number }[] = secFoco && idx != null ? visibles.map((x, k) => ({ x, peso: k <= idx ? 1 : 0.05 })) : actual && idx != null ? visibles.slice(Math.max(0, idx - 4), idx + 1).map((x, k, arr) => ({ x, peso: (k + 1) / arr.length })) : visibles.map((x) => ({ x, peso: 0 }));

  return (
    <Panel
      id="sala-pases"
      titulo="Pases"
      detalle={
        <>
          <b style={{ color: S.oro }}>Tramo: {nombreTramo}</b> · <b style={{ color: S.texto }}>último cuarto</b> = los 26 m finales · ataca hacia la derecha{" "}
          <button type="button" onClick={() => setVerTramo((v) => !v)} aria-expanded={verTramo} aria-label="Más sobre cómo se lee" className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-[12px] font-bold" style={{ border: `1px solid ${S.borde}`, color: S.suave }}>
            ?
          </button>
          {verTramo && (
            <span className="block">
              {bloqueRep != null ? "El tramo viene del aviso de dominio estéril; «Sólo el …» lo quita." : "El tramo es el de «Mirar», arriba."} Mapa, matriz de quién pasa a quién, el reproductor pase a pase y las secuencias que llegan al último cuarto. «Lo que pasó» y Duelos cuentan el <b style={{ color: S.texto }}>último tercio</b> (los 35 m finales). <span style={{ color: S.texto }}>Línea llena</span>, completado;{" "}
              <span style={{ color: rojo }}>{rojo === ROJO ? "en rojo" : "en naranja"}</span>, fallado (las dos con flecha).
            </span>
          )}
        </>
      }
      derecha={
        <div className="flex rounded-full p-0.5" role="group" aria-label="Equipo" style={{ border: `1px solid ${S.borde}` }}>
          {(["L", "V"] as Lado[]).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lado === l}
              onClick={() => {
                setLado(l);
                setFoco(null);
                setPlay(false);
              }}
              className="inline-flex min-h-[32px] items-center rounded-full px-3 py-1 text-[13px] font-bold"
              style={{ background: lado === l ? mezcla(l === "L" ? p.local.color : p.visitante.color, 30) : "transparent", color: lado === l ? S.texto : S.suave }}
            >
              <NombreEquipo p={p} l={l} lado={16} />
            </button>
          ))}
        </div>
      }
    >
      {/* MANDOS: completado o no, balón parado (el tramo es el de «Mirar», arriba). */}
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <Pastilla activa={estado === "todos"} onClick={() => setEstado("todos")}>Todos</Pastilla>
        <Pastilla activa={estado === "ok"} onClick={() => setEstado("ok")}>Completados</Pastilla>
        <Pastilla activa={estado === "fallo"} onClick={() => setEstado("fallo")}>Fallados</Pastilla>
        <Pastilla activa={conAbp} onClick={() => setConAbp((c) => !c)} titulo="Saques de banda, de puerta y córners">
          {conAbp ? "Con saques" : "Sin saques"}
        </Pastilla>
        {bloqueRep != null && (
          <button type="button" onClick={() => { setBloqueRep(null); setPlay(false); }} className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 py-1 text-[13px] font-bold" style={{ background: "rgba(233,196,106,0.16)", color: S.oro, border: `1px solid ${S.oro}` }} title="Volver al tramo de «Mirar»">
            Sólo el {BLOQUES[bloqueRep].t} <X size={13} aria-hidden />
          </button>
        )}
        {foco && (
          <button type="button" onClick={() => cambiaFoco(null)} className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 py-1 text-[13px] font-bold" style={{ background: "rgba(233,196,106,0.16)", color: S.oro, border: `1px solid ${S.oro}` }} title="Quitar el filtro">
            {textoFoco} <X size={13} aria-hidden />
          </button>
        )}
      </div>

      {/* CIFRAS DEL TRAMO */}
      <p className="mt-3 text-[13px]" style={{ color: S.tenue }}>
        <b style={{ color: S.suave }}>{corto(lado)}</b> · {nombreTramo}
        {conAbp ? " · con saques" : " · sin saques"}
        {conSuele && hab ? ` · «suele» = media de sus ${hab.n} últimos partidos de Opta${otroHab ? `; «concede», la del rival en los suyos (${otroHab.n}); «esperado», la media de las dos` : ""}, llevadas a este minuto.` : "."}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { t: "Completados", v: `${resumen.ok} / ${resumen.intentos}`, d: `${pc(resumen.ok, resumen.intentos)}${aciertoEsperado != null ? ` · esperado ${Math.round(100 * aciertoEsperado)} %` : ""}${aciertoSuele != null ? ` · suele ${Math.round(100 * aciertoSuele)} %` : ""}` },
          { t: "Progresivos", v: String(resumen.progresivos), d: `acercan un 25 % o más${suele((h) => h.progresivos)}` },
          { t: "Al último cuarto", v: String(resumen.alCuarto), d: `completados que acaban ahí${suele((h) => h.alCuarto)}` },
          { t: `Secuencias ${minPases}+ al último cuarto`, v: String(susSecuencias.length), d: `${remates} con remate${suele((h) => h.sec3)}` },
        ].map((k) => (
          <div key={k.t} className="rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}` }}>
            <p className="text-[12px] font-bold uppercase tracking-[0.12em]" style={{ color: S.tenue }}>{k.t}</p>
            <p className="font-mono text-[30px] font-bold leading-tight tabular-nums" style={{ color: S.texto }}>{k.v}</p>
            <p className="text-[13px] leading-snug" style={{ color: S.tenue }}>{k.d}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* MAPA */}
        <div className="min-w-0">
          <svg viewBox="-24 -16 1098 712" className="block h-auto w-full" role="img" aria-label={`Mapa de pases de ${corto(lado)}`}>
            <defs>
              <marker id="pases-ok" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill={color} />
              </marker>
              <marker id="pases-fallo" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill={rojo} />
              </marker>
              <marker id="pases-actual" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto">
                <path d="M0,0 L10,5 L0,10 z" fill={S.oro} />
              </marker>
            </defs>
            <rect x="0" y="0" width="1050" height="680" fill="#082A1F" />
            <Lineas />
            <line x1={px(ULTIMO_CUARTO)} y1="2" x2={px(ULTIMO_CUARTO)} y2="678" stroke={S.oro} strokeOpacity="0.55" strokeWidth="2" strokeDasharray="10 8" />
            <text x={px(ULTIMO_CUARTO) + 8} y="24" fontSize="17" fontWeight="700" fill={S.oro} fillOpacity="0.85">
              último cuarto
            </text>
            {pintar.map(({ x, peso }) => {
              const esActual = actual?.i === x.i;
              const c = esActual ? S.oro : x.ok ? color : rojo;
              const op = actual ? 0.25 + 0.75 * peso : visibles.length > 250 ? 0.4 : 0.65;
              return (
                <g key={x.i} style={{ cursor: "pointer" }} onClick={() => { setPlay(false); ir(visibles.indexOf(x)); }}>
                  <line x1={px(x.x)} y1={py(x.y)} x2={px(x.fx)} y2={py(x.fy)} stroke="transparent" strokeWidth="14" />
                  <line
                    x1={px(x.x)}
                    y1={py(x.y)}
                    x2={px(x.fx)}
                    y2={py(x.fy)}
                    stroke={c}
                    strokeOpacity={op}
                    strokeWidth={esActual ? 5 : x.progresivo ? 3 : 2}
                    markerEnd={esActual ? "url(#pases-actual)" : x.ok ? "url(#pases-ok)" : "url(#pases-fallo)"}
                    strokeLinecap="round"
                  />
                  <circle cx={px(x.x)} cy={py(x.y)} r={esActual ? 7 : 3} fill={c} fillOpacity={op} />
                  <title>{`${reloj(x.reloj, x.parte)} · ${nombre(x.jugador)}${x.ok ? ` → ${nombre(x.receptor)}` : ` · fallado${x.motivo ? ` (${x.motivo})` : ""}`} · ${Math.round(metros(x))} m`}</title>
                </g>
              );
            })}
            {actual && (
              <text x={px(actual.x)} y={py(actual.y) - 16} textAnchor="middle" fontSize="20" fontWeight="800" fill="#fff" paintOrder="stroke" stroke="#04131c" strokeWidth="5">
                {nombre(actual.jugador)}
              </text>
            )}
          </svg>

          {/* REPRODUCTOR */}
          <div className="mt-2 rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${S.borde}` }}>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <button type="button" onClick={() => ir((idx ?? 0) - 1)} disabled={!visibles.length} className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-35" style={{ border: `1px solid ${S.borde}`, color: S.suave }} aria-label="Pase anterior">
                <SkipBack size={15} aria-hidden />
              </button>
              <button
                type="button"
                disabled={!visibles.length}
                onClick={() => {
                  if (sonando) return setPlay(false);
                  if (idx == null || idx >= visibles.length - 1) setRep({ firma, idx: 0 });
                  else setRep({ firma, idx });
                  setPlay(true);
                }}
                className="grid h-10 w-10 place-items-center rounded-full disabled:opacity-35"
                style={{ background: "linear-gradient(135deg, #3D8BFF, #2BE3A0)", color: "#031020" }}
                aria-label={sonando ? "Pausa" : "Reproducir los pases"}
              >
                {sonando ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
              </button>
              <button type="button" onClick={() => ir(idx == null ? 0 : idx + 1)} disabled={!visibles.length} className="grid h-9 w-9 place-items-center rounded-full disabled:opacity-35" style={{ border: `1px solid ${S.borde}`, color: S.suave }} aria-label="Pase siguiente">
                <SkipForward size={15} aria-hidden />
              </button>
              <select value={vel} onChange={(e) => setVel(Number(e.target.value))} aria-label="Velocidad del reproductor de pases" className="rounded-full px-2 py-1 text-[13px]" style={{ background: "#0A1730", color: S.texto, border: `1px solid ${S.borde}` }}>
                {VELOCIDADES.map((x) => (
                  <option key={x.ms} value={x.ms}>
                    {x.t}
                  </option>
                ))}
              </select>
              <input
                type="range"
                min={0}
                max={Math.max(0, visibles.length - 1)}
                value={idx ?? 0}
                onChange={(e) => {
                  setPlay(false);
                  ir(Number(e.target.value));
                }}
                disabled={!visibles.length}
                aria-label="Ir a un pase"
                className="min-w-[8rem] flex-1 accent-[#6FB2FF]"
              />
              <span className="font-mono text-[13px] tabular-nums" style={{ color: S.tenue }}>
                {idx == null ? `${visibles.length} pases` : `${idx + 1} / ${visibles.length}`}
              </span>
              {actual && (
                <button type="button" onClick={() => { setPlay(false); setRep(null); }} className="text-[13px] font-semibold underline decoration-dotted underline-offset-2" style={{ color: S.suave }}>
                  Ver todos
                </button>
              )}
            </div>
            {actual && (
              <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
                <span className="font-mono font-bold tabular-nums" style={{ color: S.oro }}>{reloj(actual.reloj, actual.parte)}</span>
                <span style={{ color: S.texto }}>
                  <b>{dorsal(actual.jugador) ? `${dorsal(actual.jugador)} · ` : ""}{nombre(actual.jugador)}</b>
                  {actual.ok ? <> → <b>{nombre(actual.receptor)}</b></> : null}
                </span>
                <span className="rounded-full px-2 py-0.5 text-[13px] font-bold" style={{ background: actual.ok ? mezcla(color, 25) : mezcla(rojo, 18), color: actual.ok ? S.texto : rojo }}>
                  {actual.ok ? "completado" : `fallado${actual.motivo ? ` · ${actual.motivo}` : ""}`}
                </span>
                <span className="text-[13px]" style={{ color: S.tenue }}>
                  {Math.round(metros(actual))} m{actual.progresivo ? " · progresivo" : ""}{actual.fx >= ULTIMO_CUARTO && actual.ok ? " · al último cuarto" : ""}{actual.saque ? ` · saque de ${actual.saque === "corner" ? "esquina" : actual.saque}` : ""}
                </span>
                {p.fecha && <VideoOpta evento={{ partido: p.id, fecha: p.fecha.slice(0, 10), parte: actual.parte, segundo: Math.round(actual.reloj * 60) }} tipo="passes" etiqueta="▶ Ver en Opta" descripcion={`Pase de ${nombre(actual.jugador)}, ${reloj(actual.reloj, actual.parte)}`} />}
              </div>
            )}
          </div>

          {/* LISTA CRONOLÓGICA */}
          {!verLista && idx == null ? (
            <button type="button" onClick={() => setVerLista(true)} className="mt-2 text-[14px] font-semibold underline decoration-dotted underline-offset-2" style={{ color: S.suave }}>
              Ver la lista de los {visibles.length} pases, en orden
            </button>
          ) : (
          <div className="relative mt-2 max-h-56 overflow-y-auto rounded-xl" style={{ border: `1px solid ${S.borde}` }}>
            {visibles.length === 0 && <p className="px-3 py-4 text-center text-[14px]" style={{ color: S.tenue }}>Ningún pase con estos filtros.</p>}
            {visibles.map((x, k) => {
              const activo = k === idx;
              return (
                <button
                  key={x.i}
                  type="button"
                  ref={
                    activo
                      ? (el) => {
                          const c = el?.parentElement;
                          if (el && c && (el.offsetTop < c.scrollTop || el.offsetTop > c.scrollTop + c.clientHeight - el.offsetHeight)) c.scrollTop = el.offsetTop - c.clientHeight / 2;
                        }
                      : undefined
                  }
                  onClick={() => {
                    setPlay(false);
                    ir(k);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-1 text-left text-[14px]"
                  style={{ background: activo ? "rgba(233,196,106,0.14)" : k % 2 ? "rgba(255,255,255,0.02)" : "transparent", color: S.suave }}
                >
                  <span className="w-12 shrink-0 font-mono tabular-nums" style={{ color: activo ? S.oro : S.tenue }}>{reloj(x.reloj, x.parte)}</span>
                  <span className="inline-block h-0.5 w-4 shrink-0" style={{ background: x.ok ? color : rojo }} aria-hidden />
                  <span className="min-w-0 truncate">
                    {nombre(x.jugador)}
                    {x.ok ? ` → ${nombre(x.receptor)}` : ` · fallado${x.motivo ? ` (${x.motivo})` : ""}`}
                  </span>
                  <span className="ml-auto shrink-0 text-[12px]" style={{ color: S.tenue }}>{Math.round(metros(x))} m</span>
                </button>
              );
            })}
          </div>
          )}
        </div>

        {/* MATRIZ */}
        <div className="min-w-0">
          {/* 11/12/2026 (marketing: «la matriz 15×15 es de consulta, no de lectura»): primero la conclusión; en el móvil, la matriz plegada. */}
          {m.pareja ? (
            <p className="mb-1 text-[16px] font-semibold leading-snug" style={{ color: S.texto }}>
              La pareja que más se asocia: {nombre(m.pareja.a)} → {nombre(m.pareja.b)} <span className="font-mono" style={{ color: S.oro }}>{m.pareja.n} pases</span>
            </p>
          ) : null}
          {/* 27/12/2026 (análisis): la explicación de la matriz, al ⓘ del kit. */}
          <p className="mb-1 flex items-center gap-1 text-[13px]" style={{ color: S.tenue }}>
            Quién pasa a quién
            <InfoTip etiqueta="Cómo se lee la matriz">
              Fila = quien pasa · columna = quien recibe (completados). Toca una casilla para ver esa pareja en el mapa, un nombre para todos sus pases o un dorsal de arriba para todo lo que recibe. Con menos de {MUESTRA_PASES} pases, su acierto es tendencia, no regla.
            </InfoTip>
          </p>
          <button type="button" onClick={() => setVerMatriz((v) => !v)} aria-expanded={verMatriz} className="mb-1 inline-flex min-h-[32px] items-center rounded-full px-3 py-1 text-[13px] font-semibold lg:hidden" style={{ border: `1px solid ${S.borde}`, color: S.suave }}>
            {verMatriz ? "Ocultar la matriz" : "Ver la matriz de quién pasa a quién"}
          </button>
          <div className={`${verMatriz ? "block" : "hidden"} max-w-full overflow-auto rounded-xl lg:block`} style={{ border: `1px solid ${S.borde}` }}>
            <table className="border-collapse text-[13px]" style={{ color: S.suave }}>
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 px-2 py-1 text-left font-semibold" style={{ background: "#0A1730", color: S.tenue }}>
                    pasa ↓ recibe →
                  </th>
                  {m.jugadores.map((j) => {
                    const on = foco?.k === "recibe" && foco.id === j.id;
                    return (
                      <th key={j.id} className="px-0.5 py-1">
                        <button type="button" onClick={() => cambiaFoco({ k: "recibe", id: j.id })} title={`Lo que recibe ${j.corto} (${j.recibidos})`} className="h-8 w-8 rounded font-mono font-bold" style={{ background: on ? S.oro : "transparent", color: on ? "#031020" : S.texto }}>
                          {j.dorsal || j.corto.slice(0, 2)}
                        </button>
                      </th>
                    );
                  })}
                  <th className="px-2 py-1 text-right font-semibold" style={{ color: rojo }} title="Pases fallados">✗</th>
                  <th className="px-2 py-1 text-right font-semibold" style={{ color: S.tenue }}>%</th>
                </tr>
              </thead>
              <tbody>
                {m.jugadores.map((a) => {
                  const on = foco?.k === "pasa" && foco.id === a.id;
                  return (
                    <tr key={a.id}>
                      <th className="sticky left-0 z-10 px-1 py-0.5 text-left font-semibold" style={{ background: "#0A1730" }}>
                        <button type="button" onClick={() => cambiaFoco({ k: "pasa", id: a.id })} className="flex w-full items-center gap-1.5 rounded px-1 py-0.5 text-left" style={{ background: on ? S.oro : "transparent", color: on ? "#031020" : S.texto }} title={`Todos los pases de ${a.corto} (${a.intentos})`}>
                          <span className="w-5 shrink-0 text-right font-mono">{a.dorsal}</span>
                          <span className="max-w-[7.5rem] truncate">{nombre(a.id)}</span>
                        </button>
                        {(() => {
                          /* 29/11/2026 (fútbol): los nuestros, a su ficha. */
                          const ficha = enlace?.(lado, p.jugadores.get(a.id)?.nombre ?? "")?.ficha;
                          return ficha ? <a href={ficha} className="block px-1 text-[12px] font-normal underline decoration-dotted" style={{ color: S.tenue }} aria-label={`Ficha de ${a.corto}`}>ficha ↗</a> : null;
                        })()}
                      </th>
                      {m.jugadores.map((b) => {
                        const n = a.id === b.id ? 0 : (m.celda.get(`${a.id}>${b.id}`) ?? 0);
                        const sel = foco?.k === "pareja" && foco.a === a.id && foco.b === b.id;
                        return (
                          <td key={b.id} className="p-0.5">
                            {a.id === b.id ? (
                              <span className="block h-8 w-8 rounded" style={{ background: "rgba(255,255,255,0.03)" }} />
                            ) : (
                              <button
                                type="button"
                                disabled={!n}
                                onClick={() => cambiaFoco({ k: "pareja", a: a.id, b: b.id })}
                                title={`${a.corto} → ${b.corto}: ${n}`}
                                className="h-8 w-8 rounded font-mono text-[14px] font-bold tabular-nums"
                                style={{ background: n ? mezcla(color, 12 + 78 * (n / Math.max(1, m.max))) : "rgba(255,255,255,0.02)", color: n ? S.texto : "transparent", outline: sel ? `2px solid ${S.oro}` : undefined }}
                              >
                                {n || ""}
                              </button>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-2 text-right font-mono tabular-nums" style={{ color: rojo }}>{a.intentos - a.completados || ""}</td>
                      <td className="whitespace-nowrap px-2 text-right font-mono tabular-nums" style={{ color: S.tenue }} title={a.intentos && a.intentos < MUESTRA_PASES ? `Sólo ${a.intentos} ${a.intentos === 1 ? "pase" : "pases"}: tendencia, no regla` : undefined}>
                        {a.intentos ? pc(a.completados, a.intentos) : ""}
                        {a.intentos > 0 && a.intentos < MUESTRA_PASES && <span className="ml-1 font-sans text-[12px] italic" style={{ color: S.tenue }}>tendencia</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* SECUENCIAS AL ÚLTIMO CUARTO */}
      <div className="mt-5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <h3 className="mr-2 fuente-club text-[15px] uppercase tracking-[0.14em]" style={{ color: S.texto }}>Secuencias que llegan al último cuarto</h3>
          {[1, 3, 5, 8].map((n) => (
            <Pastilla key={n} activa={minPases === n} onClick={() => { setMinPases(n); if (foco?.k === "secuencia") setFoco(null); }}>
              {n}+ pases
            </Pastilla>
          ))}
        </div>
        <p className="mt-1 text-[13px]" style={{ color: S.tenue }}>
          Una cadena de pases sin que el rival toque el balón, que empieza antes de la raya y la cruza con un pase completado. Por bloques de 15′, secuencias al último cuarto de{" "}
          <b style={{ color: S.texto }}>{corto("L")} – {corto("V")}</b> (no es un marcador). Toca un bloque para ver sólo sus secuencias.
        </p>
        {extremo && (
          <p className="mt-1 text-[14px] font-semibold" style={{ color: S.oro }}>
            {corto(extremo.l)} acumula {extremo.n} de sus {extremo.total} secuencias en el {BLOQUES[extremo.i].t}.
          </p>
        )}
        {/* 30/11/2026: la clave de color de cada barra, con su escudo (y «L-V» debajo, en ese orden). */}
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]" style={{ color: S.suave }} aria-label="Leyenda">
          {(["L", "V"] as Lado[]).map((l) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="inline-block h-3 w-2 rounded-sm" style={{ background: l === "L" ? p.local.color : p.visitante.color }} />
              <NombreEquipo p={p} l={l} lado={14} />
            </span>
          ))}
        </p>
        {/* Por tramos de 15′, los dos equipos (arriba el local). */}
        <div className="mt-2 grid grid-cols-6 gap-1.5">
          {BLOQUES.map((b, i) => (
            <button key={b.k} type="button" disabled={!hayBloque[i]} aria-pressed={bloqueSec === b.k} onClick={() => setBloqueSec(bloqueSec === b.k ? null : b.k)} className="rounded-lg px-1 py-1.5 text-center disabled:opacity-30" style={{ background: bloqueSec === b.k ? "rgba(120,190,255,0.16)" : extremo?.i === i ? "rgba(233,196,106,0.12)" : "rgba(255,255,255,0.03)", border: `1px solid ${bloqueSec === b.k ? "rgba(120,190,255,0.6)" : extremo?.i === i ? S.oro : S.borde}` }} title={`${b.t}: ${corto("L")} ${porBloque[i].L} · ${corto("V")} ${porBloque[i].V}`}>
              <div className="flex h-10 items-end justify-center gap-1">
                {(["L", "V"] as Lado[]).map((l) => (
                  <span key={l} className="w-3 rounded-t" style={{ height: `${Math.max(porBloque[i][l] ? 8 : 0, (100 * porBloque[i][l]) / maxBloque)}%`, background: l === "L" ? p.local.color : p.visitante.color, opacity: l === lado ? 1 : 0.45 }} />
                ))}
              </div>
              <p className="mt-0.5 font-mono text-[13px] tabular-nums" style={{ color: S.texto }}>{porBloque[i].L}-{porBloque[i].V}</p>
              <p className="text-[12px]" style={{ color: S.tenue }}>{b.t}</p>
            </button>
          ))}
        </div>
        <div className="mt-2 grid max-h-72 gap-1 overflow-y-auto">
          {bloqueSec && (
            <p className="flex flex-wrap items-center gap-2 text-[13px]" style={{ color: S.suave }}>
              Sólo las del {BLOQUES.find((b) => b.k === bloqueSec)?.t}
              <button type="button" onClick={() => setBloqueSec(null)} className="inline-flex min-h-[28px] items-center gap-1 rounded-full px-2.5 text-[12px] font-bold" style={{ border: `1px solid ${S.borde}`, color: S.texto }}>
                quitar <X size={12} aria-hidden />
              </button>
            </p>
          )}
          {susSecuencias.length === 0 && <p className="py-2 text-[14px]" style={{ color: S.tenue }}>{corto(lado)} no ha llegado al último cuarto con {minPases} pases o más en este tramo.</p>}
          {[...susSecuencias].reverse().slice(0, todasSec ? undefined : 5).map((s) => {
            const n = susSecuencias.indexOf(s);
            const on = foco?.k === "secuencia" && foco.n === n;
            const f = FINAL[s.final];
            const cadena = s.cadena.map(nombre);
            const corta = cadena.length > 7 ? [...cadena.slice(0, 3), "…", ...cadena.slice(-3)] : cadena;
            return (
              <div key={`${n}-${s.parte}-${s.desde}`} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-3 py-1.5" style={{ background: on ? "rgba(233,196,106,0.12)" : "rgba(255,255,255,0.03)", border: `1px solid ${on ? S.oro : S.borde}` }}>
                <button
                  type="button"
                  onClick={() => {
                    cambiaFoco({ k: "secuencia", n });
                    if (!on) {
                      setRep({ firma: `${lado}|${tramo}|${estado}|${conAbp}|${JSON.stringify({ k: "secuencia", n })}|${minPases}`, idx: 0 });
                      setPlay(true);
                    }
                  }}
                  className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 text-left text-[14px] sm:flex-nowrap"
                  title="Verla en el mapa, pase a pase"
                >
                  <span className="w-12 shrink-0 font-mono font-bold tabular-nums" style={{ color: on ? S.oro : S.texto }}>{reloj(s.relojDesde, s.parte)}</span>
                  <span className="shrink-0 font-mono tabular-nums" style={{ color: S.tenue }}>{s.completados} p</span>
                  <span className="w-full min-w-0 sm:w-auto sm:truncate" style={{ color: S.suave }}>{corta.join(" › ")}</span>
                </button>
                <span className="shrink-0 rounded-full px-2 py-0.5 text-[12px] font-bold" style={{ color: f.c, border: `1px solid ${f.c}` }}>{f.t}</span>
                {p.fecha && s.pases[0] && <VideoOpta evento={{ partido: p.id, fecha: p.fecha.slice(0, 10), parte: s.parte, segundo: Math.round(s.pases[0].reloj * 60) }} tipo="passes" etiqueta="▶ Opta" descripcion={`Secuencia de ${corto(lado)}, ${reloj(s.relojDesde, s.parte)}`} />}
              </div>
            );
          })}
        </div>
        {susSecuencias.length > 5 && (
          <button type="button" onClick={() => setTodasSec((x) => !x)} className="mt-1.5 text-[14px] font-semibold underline decoration-dotted underline-offset-2" style={{ color: S.suave }}>
            {todasSec ? "Ver sólo las 5 últimas" : `Ver las ${susSecuencias.length} secuencias`}
          </button>
        )}
      </div>

      {/* 27/12/2026 (análisis): fuera el pie con inglés y jerga («Pass, BlockedPass y OffsidePass», «x ≥ 75 de 100»); en castellano y al ⓘ. */}
      <p className="mt-3 flex items-center gap-1 text-[12px]" style={{ color: S.tenue }}>
        De dónde sale
        <InfoTip etiqueta="De dónde salen los pases" lado="arriba">
          Opta, acción a acción hasta el minuto que se ve. Cuentan los pases completados, los bloqueados y los que acaban en fuera de juego (estos dos, como fallados). Último cuarto = los 26 m finales del campo. «▶ Ver en Opta» abre ProVision en ese segundo con su vídeo (hace falta la sesión de Opta).
        </InfoTip>
      </p>
    </Panel>
  );
}

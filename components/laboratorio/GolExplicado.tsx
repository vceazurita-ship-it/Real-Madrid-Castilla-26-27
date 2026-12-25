"use client";

/*
| GOL EXPLICADO (13/12/2026, Laboratorio, sólo admin).
| Inspirado en el vídeo de Astra (X, @TrungTPhan): la IA coge un gol, dice dónde
| falló la defensa, pone nota a cada uno y lo cuenta con flechas y voz en off.
| Aquí sin adivinar: los nuestros salen del GPS (5 Hz, los 20 s previos), el balón
| y el rival de los eventos de Opta, y la nota de las reglas del experto de fútbol
| (lib/laboratorio/replica.ts, explicaGol). La nota es interna: en «vista
| jugador» sólo se ve clave, correcto o mejorable. La voz es la del navegador:
| un borrador; la buena es la del entrenador.
*/

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Clapperboard, ClipboardList, Copy, Film, Gauge, ListVideo, Pause, Play, RotateCcw, Target, Users, Volume2, VolumeX } from "lucide-react";

import { Cesped, H, W, aMedioCampo } from "@/components/condicional/Secuencias";
import { hrefFichaRival, hrefVista, useEstrecho } from "@/components/condicional/utiles";
import { SelectorJornada, hrefCodingPartido, hrefReplica, leeDireccion, partidoPedido, type PartidoIndice } from "@/components/laboratorio/ReplicaPartido";
import { AMARILLO, ChuletaTeclas, CurvaTV, Destello, EstelaVel, FichaDatoTV, LeyendaVel, PortadaTV, useRelojSala, useSincronia, useTeclasSala, useVideoDeLaParte } from "@/components/laboratorio/sala-tv";
import { lecturaGol, rotuloEn } from "@/lib/laboratorio/gps-sala";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { InfoTip, Pastilla } from "@/components/ui/kit";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aviso } from "@/lib/avisos";
import { CASTILLA_OPTA, type TablaOpta } from "@/lib/opta";
import { leeJugadores } from "@/lib/opta-directo-mapas";
import { balonEn, decodifica, entraDeCada100, explicaGol, tipoEs, type DocGoles, type Gol, type Punto } from "@/lib/laboratorio/replica";

import { useTextosEntrenar } from "@/components/ui/textos-analisis";
const COLOR_ETQ = { clave: "#C8A96B", correcto: "#F4F1EA", mejorable: "#FF6B6B" } as const;
const TEXTO_ETQ = { clave: "Clave", correcto: "Correcto", mejorable: "Mejorable" } as const;

function flecha(x1: number, y1: number, x2: number, y2: number, w: number) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const L = 7 + w * 3;
  return `M${x2},${y2} L${x2 - L * Math.cos(a - 0.45)},${y2 - L * Math.sin(a - 0.45)} L${x2 - L * Math.cos(a + 0.45)},${y2 - L * Math.sin(a + 0.45)} Z`;
}

/*
| 15/12/2026 (lo de «Ruptura» traído al gol): la jugada del equipo que marca,
| desde su último cambio de posesión hasta el remate. Metros hacia la
| portería, segundos, pases y ritmo ≈ km/h (el avance del balón, no la
| velocidad de nadie); la punta de velocidad sale del GPS de los nuestros.
*/
function jugadaDelGol(g: Gol) {
  const lado = g.aFavor ? 1 : 2;
  const evs = g.balon.filter((e) => e[1] != null && e[2] != null);
  const iRem = evs.findIndex((e) => /Goal/.test(e[3]) && e[4] === lado);
  const fin = iRem >= 0 ? iRem : evs.length - 1;
  let ini = fin;
  while (ini > 0 && evs[ini - 1][4] === lado) ini--;
  const tramo = evs.slice(ini, fin + 1);
  if (!tramo.length) return null;
  /* En el campo de la réplica atacamos a la derecha; el rival, a la izquierda. */
  const avance = (x: number) => (g.aFavor ? x : 100 - x);
  const metros = Math.max(0, ((avance(tramo[tramo.length - 1][1]!) - avance(tramo[0][1]!)) / 100) * 105);
  const segundos = Math.max(0, tramo[tramo.length - 1][0] - tramo[0][0]);
  return {
    t0: tramo[0][0],
    tRemate: tramo[tramo.length - 1][0],
    metros,
    segundos,
    pases: tramo.filter((e) => e[3] === "Pass").length,
    ritmo: segundos >= 1 && metros > 0 ? (metros / segundos) * 3.6 : null,
  };
}

/* 16/12/2026 (expertos): el recuento de goles de la jornada, a favor y en contra, para el desplegable. */
const recuento = (p: PartidoIndice) => {
  const a = p.goles?.nuestros ?? 0;
  const c = p.goles?.suyos ?? 0;
  return [a ? `${a} a favor` : "", c ? `${c} en contra` : ""].filter(Boolean).join(", ");
};
/** Verde si ganamos, rojo si perdimos, oro si empate. */
const colorResultado = (p: PartidoIndice) => {
  const a = p.goles?.nuestros ?? 0;
  const c = p.goles?.suyos ?? 0;
  return a > c ? "#2FBF71" : a < c ? "#E5484D" : "#C8A96B";
};
const ENLACE = "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-white/75 transition hover:bg-white/[0.06] hover:text-white";

/*
| LOS GOLES QUE NO ESTÁN EN EL DOCUMENTO DEL GPS (25/12/2026, los tres expertos:
| «la J17 anuncia 3 a favor y sólo hay fichas de 2»). La causa: el motor del
| Condicional (scripts/condicional/gps-partido.mjs) sólo preparaba los eventos
| «Goal», y Opta da el penalti marcado como «PenaltyGoal». Hasta que el partido
| se vuelva a procesar, el gol que falta sale del evento a evento de Opta
| (opta:directo:<partido>, que sólo se pide si el recuento no cuadra) con su
| vídeo, sin 2D ni relato.
*/
type GolSoloVideo = { parte: number; segundo: number; minuto: number; aFavor: boolean; autor: string; penalti: boolean };
type Ficha = { k: string; parte: number; segundo: number; minuto: number; aFavor: boolean; autor: string; gol: Gol | null; solo: GolSoloVideo | null };
const TIPOS_GOL = new Set(["Goal", "PenaltyGoal", "OwnGoal", "GolPropia"]);

function golesDeOpta(d: { eventos?: TablaOpta; jugadores?: TablaOpta } | null): GolSoloVideo[] {
  const t = d?.eventos;
  if (!t?.cols?.length || !Array.isArray(t.filas)) return [];
  const c = (n: string) => t.cols.indexOf(n);
  const [iT, iP, iS, iTi, iJ] = ["teamId", "parte", "segundo", "tipo", "jugadorId"].map(c);
  const nombres = new Map(leeJugadores(d?.jugadores).map((j) => [j.id, j.nombre]));
  const out: GolSoloVideo[] = [];
  for (const f of t.filas) {
    const tipo = String(f[iTi] ?? "");
    if (!TIPOS_GOL.has(tipo)) continue;
    const propia = tipo === "OwnGoal" || tipo === "GolPropia";
    const nuestro = String(f[iT] ?? "") === CASTILLA_OPTA;
    const segundo = Number(f[iS] ?? 0);
    out.push({ parte: Number(f[iP] ?? 1), segundo, minuto: Math.floor(segundo / 60), aFavor: nuestro !== propia, autor: nombres.get(String(f[iJ] ?? "")) ?? "", penalti: tipo === "PenaltyGoal" });
  }
  return out;
}

/**
 * Las cifras del gol (25/12/2026, ronda 2, marketing: «la rejilla de 3 deja una casilla vacía»): la
 * misma franja de la sala, pero con un número impar la última ocupa las dos columnas del móvil.
 */
function CifrasGol({ cifras }: { cifras: { etiqueta: string; valor: string; nota?: string; sentido?: string }[] }) {
  if (!cifras.length) return null;
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]" style={{ background: "rgba(255,255,255,.08)" }}>
      {cifras.map((c, k) => (
        <div key={c.etiqueta} className={`min-w-0 px-3 py-2.5 ${cifras.length % 2 && k === cifras.length - 1 ? "col-span-2 sm:col-span-1" : ""}`} style={{ background: "#0B0F14", color: "#FFFFFF" }}>
          <p className="line-clamp-2 text-[10px] font-bold uppercase leading-tight tracking-[0.14em]" style={{ color: "rgba(255,255,255,.55)" }}>
            {c.etiqueta}
          </p>
          <p className="fuente-club mt-0.5 text-2xl font-black tabular-nums leading-none sm:text-[28px]">{c.valor}</p>
          {c.nota && <p className="mt-1 line-clamp-2 text-[11px] leading-snug" style={{ color: "rgba(255,255,255,.62)" }}>{c.nota}</p>}
          {c.sentido && <p className="mt-1 text-[11px] font-semibold leading-snug" style={{ color: "rgba(255,255,255,.8)" }}>{c.sentido}</p>}
        </div>
      ))}
    </div>
  );
}

export function GolExplicado({ partidos }: { partidos: PartidoIndice[] }) {
  /* Sólo las jornadas con goles: las que no tienen ninguno no se nombran. */
  const conGoles = partidos.filter((p) => (p.goles?.nuestros ?? 0) + (p.goles?.suyos ?? 0) > 0);
  /* ?partido= o ?j= (16/12/2026) eligen la jornada; si la lista llega tarde, el primero con goles (no se queda vacío). */
  const [pedido] = useState(leeDireccion);
  const [elegido, setPartido] = useState("");
  const partido = conGoles.find((p) => p.partido === (elegido || partidoPedido(pedido, conGoles)))?.partido ?? conGoles[0]?.partido ?? "";
  const meta = conGoles.find((p) => p.partido === partido) ?? null;
  const { docs, cargando } = useDocsOpta<[DocGoles]>(...(partido ? [`condicional:goles:${partido}`] : []));
  const doc = docs[0] ?? null;
  const [i, setI] = useState(0);
  /* ¿Cuadra el recuento? Si faltan goles en el documento del GPS, el evento a evento de Opta los completa (sólo entonces se pide). */
  const goles = useMemo(() => doc?.goles ?? [], [doc]);
  const faltan = Boolean(doc && meta?.goles && goles.filter((g) => g.aFavor).length + goles.filter((g) => !g.aFavor).length < meta.goles.nuestros + meta.goles.suyos);
  const { docs: dOpta } = useDocsOpta<[{ eventos?: TablaOpta; jugadores?: TablaOpta }]>(...(faltan ? [`opta:directo:${partido}`] : []));
  const fichas = useMemo<Ficha[]>(() => {
    const deDoc: Ficha[] = goles.map((g, k) => ({ k: `g${k}`, parte: g.parte, segundo: g.segundo, minuto: g.minuto, aFavor: g.aFavor, autor: g.autor, gol: g, solo: null }));
    const extra: Ficha[] = faltan
      ? golesDeOpta(dOpta[0] ?? null)
          .filter((x) => !goles.some((g) => g.parte === x.parte && Math.abs(g.segundo - x.segundo) <= 5))
          .map((x, k) => ({ k: `o${k}`, parte: x.parte, segundo: x.segundo, minuto: x.minuto, aFavor: x.aFavor, autor: x.autor, gol: null, solo: x }))
      : [];
    return [...deDoc, ...extra].sort((a, b) => a.parte - b.parte || a.segundo - b.segundo);
  }, [goles, faltan, dOpta]);
  if (!conGoles.length) return <p className="text-white/60">Ningún partido con GPS procesado tiene goles todavía.</p>;
  const actual = fichas[Math.min(i, fichas.length - 1)] ?? null;
  const otroGol = (d: number) => setI((k) => Math.max(0, Math.min(fichas.length - 1, k + d)));
  return (
    <div className="space-y-4">
      {/* 15/12/2026 (expertos): partido y gol en una sola franja, para que el reproductor suba. */}
      {/* 16/12/2026 (expertos): un desplegable con el resultado y el recuento, y los goles como fichas. */}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <SelectorJornada partidos={conGoles} valor={partido} cambia={(p) => { setPartido(p); setI(0); }} color={colorResultado} etiqueta={(p) => `J${p.jornada ?? "?"} · ${p.rival} (${p.goles?.nuestros ?? 0}-${p.goles?.suyos ?? 0}) · ${recuento(p)}`} />
        {fichas.length > 0 && <span className="mx-1 hidden h-5 w-px bg-white/15 sm:block" />}
        {fichas.map((f, k) => (
          <button key={f.k} type="button" onClick={() => setI(k)} title={f.solo ? `${f.solo.penalti ? "De penalti" : "Gol"}: sólo vídeo (sin 2D del GPS)` : undefined} className={`rounded-full border px-3 py-1 text-left text-sm ${actual === f ? "border-white/40 bg-white/10" : "border-white/15 hover:border-white/30"}`}>
            <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${f.aFavor ? "bg-emerald-400" : "bg-red-400"}`} />
            <b className="tabular-nums">{f.minuto + 1}′</b> {f.autor || "—"}
            {f.solo && <span className="ml-1 text-xs text-white/55">· {f.solo.penalti ? "penalti, " : ""}vídeo</span>}
          </button>
        ))}
        <Link href="/analisis-goles" className={`${ENLACE} ml-auto`} title="Franjas, local y visitante y tipología de todos los goles de la temporada">
          <ListVideo size={13} className="text-[#C8A96B]" aria-hidden />
          Todos los goles
        </Link>
      </div>
      {cargando && !doc ? (
        <p className="text-white/60">Leyendo los goles…</p>
      ) : !actual ? (
        <p className="text-white/60">Este partido aún no tiene los goles preparados: se crean la próxima vez que se procese en el Condicional.</p>
      ) : (
        <>
          {meta && <EnlacesDelGol p={meta} g={actual} />}
          {actual.gol && doc ? (
            <Explicador key={`${partido}-${actual.k}`} doc={doc} g={actual.gol} fecha={meta?.fecha ?? doc.fecha} otroGol={otroGol} />
          ) : actual.solo ? (
            <SoloVideo key={`${partido}-${actual.k}`} partido={partido} rival={meta?.rival ?? doc?.rival ?? ""} fecha={meta?.fecha ?? doc?.fecha ?? ""} g={actual.solo} />
          ) : null}
        </>
      )}
    </div>
  );
}

/* El gol que sólo tiene vídeo: titular de una línea, su corte de Opta y por qué no hay 2D. */
function SoloVideo({ partido, rival, fecha, g }: { partido: string; rival: string; fecha: string; g: GolSoloVideo }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Pastilla color={g.aFavor ? "#2FBF71" : "#E5484D"}>{g.aFavor ? "A favor" : "En contra"}</Pastilla>
        {g.penalti && <Pastilla color="#C8A96B">De penalti</Pastilla>}
        <InfoTip etiqueta="Por qué este gol no tiene 2D">
          El motor del Condicional sólo preparaba la réplica 2D de los goles en jugada; Opta da el penalti marcado como otro tipo de evento y se quedaba fuera. Ya está corregido: en cuanto el partido se vuelva a procesar, este gol tendrá su 2D, su relato y sus cifras. Mientras, su vídeo.
        </InfoTip>
      </div>
      <p className="mt-2 text-lg font-semibold leading-snug text-white">
        {g.minuto + 1}′ · {g.penalti ? "Penalti" : "Gol"} de {g.autor || (g.aFavor ? "los nuestros" : rival || "el rival")}
        {rival ? <span className="text-white/60"> · vs {rival}</span> : null}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <VideoOpta evento={{ partido, fecha, parte: g.parte, segundo: g.segundo }} etiqueta="▶ Ver el gol" descripcion={`${g.penalti ? "Penalti" : "Gol"} del ${g.minuto + 1}′`} />
      </div>
    </section>
  );
}

/*
| ENLACES CON EL PARTIDO Y EL RIVAL YA ELEGIDOS (16/12/2026, expertos): la
| réplica de esta jugada (con el momento puesto), el Condicional de la jornada,
| el informe post, la ficha y el ABP del rival.
| 25/12/2026 (expertos): «Cortar en Coding» con el partido y el minuto.
*/
function EnlacesDelGol({ p, g }: { p: PartidoIndice; g: { parte: number; segundo: number; minuto: number } }) {
  const j = p.jornada != null ? ` J${p.jornada}` : "";
  return (
    <nav aria-label="Este gol en el resto de la plataforma" className="flex min-w-0 flex-wrap items-center gap-1.5">
      <Link href={hrefReplica(p.partido, g.parte, g.segundo - 15)} className={ENLACE} title={`La réplica del partido 15 s antes del gol del ${g.minuto + 1}′`}>
        <Film size={13} className="text-[#C8A96B]" aria-hidden />
        Réplica de esta jugada ({g.minuto + 1}′)
      </Link>
      <Link href={hrefCodingPartido(p.fecha, p.jornada, { parte: g.parte, s: g.segundo - 15 })} className={ENLACE} title={`El coding del partido: el gol es el ${g.minuto + 1}′ de la ${g.parte}.ª parte`}>
        <Clapperboard size={13} className="text-[#C8A96B]" aria-hidden />
        Cortar en Coding ({g.minuto + 1}′)
      </Link>
      <Link href={hrefVista(p.partido, { vista: "equipo" })} className={ENLACE}>
        <Gauge size={13} className="text-[#C8A96B]" aria-hidden />
        Condicional{j}
      </Link>
      <Link href="/microcycles?informe=post" className={ENLACE} title="El informe post del último partido, en Microciclos">
        <ClipboardList size={13} className="text-[#C8A96B]" aria-hidden />
        Informe post{j}
      </Link>
      <Link href={hrefFichaRival(p.rival)} className={ENLACE}>
        <Users size={13} className="text-[#C8A96B]" aria-hidden />
        Ficha del {p.rival}
      </Link>
      <Link href={`/scout-rival-abp?equipo=${encodeURIComponent(p.rival)}`} className={ENLACE}>
        <Target size={13} className="text-[#C8A96B]" aria-hidden />
        ABP del {p.rival}
      </Link>
    </nav>
  );
}

const fichaDe = (nombre: string) => `/individual?nombre=${encodeURIComponent(nombre)}`;

function enMedio(ps: (Punto | null)[], f: number): Punto | null {
  const a = ps[Math.floor(f)];
  const b = ps[Math.ceil(f)];
  if (!a) return b ?? null;
  if (!b) return a;
  const k = f - Math.floor(f);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

function Explicador({ doc, g, fecha, otroGol }: { doc: DocGoles; g: Gol; fecha: string; otroGol: (d: number) => void }) {
  /* 13/12/2026: «Para entrenar», sólo con «Qué entrenar» encendido en Ajustes. */
  const verEntrenar = useTextosEntrenar();
  const ex = useMemo(() => {
    const e = explicaGol(doc, g);
    return verEntrenar ? e : { ...e, frases: e.frases.filter((f) => !/^Para entrenar/.test(f.texto)) };
  }, [doc, g, verEntrenar]);
  const pos = useMemo(() => Object.fromEntries(Object.entries(g.pos).map(([k, t]) => [k, decodifica(t)])), [g]);
  const balonEvs = useMemo(() => g.balon.filter((e) => e[1] != null && e[2] != null).map((e) => ({ s: e[0], x: e[1]!, y: e[2]! })), [g]);
  const dur = (g.pasos - 1) / doc.hz;
  const tInicio = Math.max(0, g.segundo - g.ini - 15);
  const [juega, setJuega] = useState(false);
  const [lento, setLento] = useState(false);
  const [voz, setVoz] = useState(true);
  const [vistaJugador, setVistaJugador] = useState(false);
  const [hablando, setHablando] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const dicha = useRef(new Set<number>());
  /* La frase que suena ahora: el onend de una cancelada no reanuda el reloj. */
  const sonando = useRef<SpeechSynthesisUtterance | null>(null);
  const notaDe = useMemo(() => new Map(ex.notas.map((n) => [n.k, n])), [ex]);
  /* 25/12/2026 (ronda 2, fútbol: «en 390 px los dorsales no se leen»): por debajo de 640 px, fichas y rótulos más grandes. */
  const K = useEstrecho(640) ? 1.6 : 1;

  /*
  | 15/12/2026 (2.ª vuelta, «a trompicones»): un solo reloj (useRelojSala).
  | Con vídeo manda el vídeo; sin él, un reloj continuo. La voz PARA el reloj
  | y el vídeo sin saltar, y al acabar la frase sigue desde el mismo sitio.
  */
  const fuente = useVideoDeLaParte(doc.partido, g.parte);
  const [vista, setVista] = useState<"ambos" | "video" | "2d">("ambos");
  const [ajuste, cambiaAjuste] = useSincronia();
  const [sonido, setSonido] = useState(false);
  const reloj = useRelojSala({
    fuente,
    usarVideo: vista !== "2d",
    desde: g.ini,
    hasta: g.ini + dur,
    inicio: g.ini + tInicio,
    ajuste,
    ritmo: lento ? 0.4 : 1,
    sonido,
    marcha: juega && !hablando,
    onFin: () => setJuega(false),
  });
  const { enganchaVideo } = reloj;
  const t = reloj.t - g.ini;
  const frase = [...ex.frases].reverse().find((f) => f.t <= t + 0.01) ?? null;
  const ifrase = frase ? ex.frases.indexOf(frase) : -1;

  useEffect(() => {
    if (!juega || !voz || !frase || dicha.current.has(frase.t) || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    dicha.current.add(frase.t);
    const u = new SpeechSynthesisUtterance(frase.texto);
    u.lang = "es-ES";
    u.rate = 1.02;
    const es = window.speechSynthesis.getVoices().find((v) => v.lang?.startsWith("es"));
    if (es) u.voice = es;
    sonando.current = u;
    u.onend = () => {
      if (sonando.current === u) setHablando(false);
    };
    u.onerror = () => {
      if (sonando.current === u) setHablando(false);
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    const id = window.setTimeout(() => setHablando(true), 0);
    /* Si el navegador no avisa del final (sin voz en español), se sigue igual. */
    const tope = window.setTimeout(() => {
      if (sonando.current === u) setHablando(false);
    }, 1500 + frase.texto.length * 85);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(tope);
    };
  }, [juega, voz, frase]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  /* Al volver atrás, las frases de después se pueden volver a decir. */
  useEffect(() => {
    for (const k of [...dicha.current]) if (k > t + 0.01) dicha.current.delete(k);
  }, [t]);

  const callaYVe = (s: number, arranca = false) => {
    window.speechSynthesis?.cancel();
    sonando.current = null;
    setHablando(false);
    reloj.salta(g.ini + Math.max(0, Math.min(dur, s)));
    setJuega(arranca);
  };
  const reinicia = () => {
    dicha.current.clear();
    callaYVe(tInicio, true);
  };
  const alterna = () => {
    if (juega) {
      window.speechSynthesis?.cancel();
      sonando.current = null;
      setHablando(false);
      setJuega(false);
    } else if (t >= dur - 0.05) reinicia();
    else setJuega(true);
  };
  useTeclasSala({
    Espacio: alterna,
    ArrowRight: () => ex.frases[ifrase + 1] && callaYVe(ex.frases[ifrase + 1].t, juega),
    ArrowLeft: () => {
      const atras = frase && t - frase.t > 1.2 ? frase : ex.frases[Math.max(0, ifrase - 1)];
      if (atras) callaYVe(atras.t, juega);
    },
    r: reinicia,
    l: () => setLento((v) => !v),
    v: () => setVoz((v) => !v),
    j: () => otroGol(-1),
    k: () => otroGol(1),
  });

  const n = Math.max(0, Math.min(g.pasos - 1, t * doc.hz));
  const ni = Math.round(n);
  const b = balonEn(balonEvs, t);
  /* 16/12/2026 (el analista): gol de balón parado → el 2D al último tercio, para ver
     bien las posiciones. Lo es si el que marca saca un córner, una falta o un
     saque de banda en campo contrario como mucho 15 s antes del gol (en el
     documento todo va atacando a la derecha: lo nuestro x ≥ 50, lo suyo x ≤ 50). */
  const saqueAbp = useMemo(() => {
    const tGol = g.segundo - g.ini;
    const lado = g.aFavor ? 1 : 2;
    const saques = g.balon.filter((e) => /^(Corner|FreeKick|ThrowIn)$/.test(e[3]) && e[4] === lado && e[1] != null && e[0] <= tGol + 0.5 && tGol - e[0] <= 15 && (g.aFavor ? e[1] >= 50 : e[1] <= 50));
    return saques.length ? saques[saques.length - 1] : null;
  }, [g]);
  const [encuadre, setEncuadre] = useState<{ gol: Gol; medio: boolean } | null>(null);
  const medio = encuadre?.gol === g ? encuadre.medio : Boolean(saqueAbp);
  /* De (x, y) de Opta a la lámina: el último tercio, girado con la portería arriba. */
  const P = aMedioCampo(medio ? (g.aFavor ? "derecha" : "izquierda") : null);
  const hechos = g.balon.filter((e) => e[0] <= t && e[1] != null && e[2] != null);
  const relato = ex.frases.map((f) => f.texto).join(" ");
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(
        `${ex.titular}\n\n${relato}\n\n${ex.notas.map((x) => (x.papel ? `${x.nombre}: ${x.papel}` : `${x.nombre}: ${vistaJugador ? TEXTO_ETQ[x.etiqueta] : x.nota} · ${x.motivos.map((m) => m.t).join("; ") || "sin nada que señalar"}`)).join("\n")}`,
      );
      aviso.exito("Relato y notas copiados");
    } catch {
      aviso.error("No se ha podido copiar");
    }
  };

  const jg = useMemo(() => jugadaDelGol(g), [g]);
  const gx = g.aFavor ? 100 : 0;
  const aPorteria = useMemo(() => {
    const ps: [number, number][] = [];
    for (let k = 0; k <= 160; k++) {
      const s2 = (dur * k) / 160;
      const bb = balonEn(balonEvs, s2);
      if (bb) ps.push([g.ini + s2, Math.hypot((gx - bb[0]) * 1.05, (50 - bb[1]) * 0.68)]);
    }
    return ps;
  }, [balonEvs, dur, gx, g.ini]);
  const autorDoc = Object.values(doc.jugadores).find((j) => g.autor && j.nombre && (j.nombre === g.autor || j.nombre.endsWith(g.autor.split(" ").slice(-1)[0])));
  /* 15/12/2026 (expertos): el GPS que corrige — reacción tras perder, por detrás del balón, al que remata, hueco en la línea; a favor, llegada al área. */
  const lec = useMemo(() => lecturaGol(doc, g, ex), [doc, g, ex]);
  const rotulo = rotuloEn(lec.momentos, t);
  const enReaccion = lec.tPerdida != null && t >= lec.tPerdida && t <= lec.tPerdida + 8;
  const claveDestello = [ex.claves.pase, ex.claves.remate, ex.claves.perdida].filter((e): e is NonNullable<typeof e> => e != null).find((e) => t >= e[0] && t - e[0] < 0.9);
  /* Hay vídeo aunque ahora se vea sólo el 2D (en «2D» el reloj no lo usa):
     sin esto, al elegir «2D» desaparecían los botones para volver. */
  const hayVideo = reloj.conVideo || (vista === "2d" && fuente.listo && Boolean(fuente.url));
  const verVideo = reloj.conVideo && vista !== "2d";
  const ver2d = !reloj.conVideo || vista !== "video";
  const enCurso = juega && !hablando;

  /*
  | 16/12/2026 (expertos): por nota (en contra, el más responsable arriba; a
  | favor, el que más hizo), los «Correcto» plegados, cada nombre a su ficha y
  | su seguimiento y cada motivo con su segundo, al vídeo.
  */
  /* 25/12/2026: a favor, en el orden de la jugada (ya viene así), sin nota. */
  const ordenadas = g.aFavor ? ex.notas : [...ex.notas].sort((a, b2) => a.nota - b2.nota);
  const correctos = g.aFavor ? [] : ordenadas.filter((x) => x.etiqueta === "correcto");
  const arriba = g.aFavor ? ordenadas : ordenadas.filter((x) => x.etiqueta !== "correcto");
  const relojDe = (s2: number) => {
    const v = g.ini + s2;
    return `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")}`;
  };
  const filaNota = (x: (typeof ex.notas)[number]) => (
    <li key={x.k} className={`rounded-xl border p-2.5 ${sel === x.k ? "border-[#C8A96B]/70 bg-[#C8A96B]/10" : "border-white/10"}`}>
      <span className="flex items-center gap-2">
        <button type="button" onClick={() => setSel((v) => (v === x.k ? null : x.k))} aria-pressed={sel === x.k} title={`${x.nombre}: resaltarlo en el 2D`} className="min-w-0 truncate text-left font-semibold hover:underline">
          {/* 25/12/2026 (ronda 2): el mismo nombre que el relato y el 2D. */}
          {x.corto ?? x.nombre}
        </button>
        {x.papel ? (
          /* 25/12/2026 (expertos): a favor, lo que hizo, no una nota que sólo contaba toques. */
          <span className="ml-auto min-w-0 shrink truncate text-right text-xs font-semibold text-white/85" title={x.papel}>
            {x.papel}
          </span>
        ) : (
          <span className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${x.etiqueta === "correcto" ? "bg-white/10 text-white/80" : ""}`} style={x.etiqueta === "correcto" ? undefined : { background: `${COLOR_ETQ[x.etiqueta]}22`, color: x.etiqueta === "clave" ? "#A88540" : "#E5484D" }}>
            {vistaJugador ? TEXTO_ETQ[x.etiqueta] : `${x.nota} · ${TEXTO_ETQ[x.etiqueta]}`}
          </span>
        )}
      </span>
      {/* 25/12/2026 (ronda 2, análisis): ficha y seguimiento, botones de 36 px en el móvil. */}
      <span className="mt-1 flex flex-wrap gap-1.5 text-xs">
        <Link href={fichaDe(x.nombre)} className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 text-white/75 hover:bg-white/10 hover:text-white sm:min-h-7 sm:px-2.5" title={`La ficha de ${x.nombre} en Individual`}>
          Ficha
        </Link>
        <Link href={`${fichaDe(x.nombre)}&pestana=seguimiento`} className="inline-flex min-h-9 items-center rounded-full border border-white/15 px-3 text-white/75 hover:bg-white/10 hover:text-white sm:min-h-7 sm:px-2.5" title={`El seguimiento de ${x.nombre}`}>
          Seguimiento
        </Link>
      </span>
      {x.motivos.length > 0 && (
        <span className="mt-1 block space-y-0.5 text-xs text-white/65">
          {x.motivos.map((m, k) => {
            const signo = x.papel ? <span className="text-white/50">·</span> : <span className={m.d > 0 ? "text-emerald-300" : m.d < 0 ? "text-red-300" : "text-white/50"}>{vistaJugador ? (m.d > 0 ? "+" : m.d < 0 ? "−" : "·") : m.d > 0 ? `+${m.d}` : m.d < 0 ? `${m.d}` : "0"}</span>;
            return m.s != null ? (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setSel(x.k);
                  callaYVe(Math.max(0, m.s! - 1), false);
                }}
                className="block w-full rounded text-left hover:bg-white/[0.06]"
                title="Ir a ese momento del vídeo y del 2D"
              >
                {signo} {m.t} <span className="whitespace-nowrap text-white/50 underline decoration-white/25 underline-offset-2">▶ {relojDe(m.s)}</span>
              </button>
            ) : (
              <span key={k} className="block">
                {signo} {m.t}
              </span>
            );
          })}
        </span>
      )}
    </li>
  );

  const campo2d = (
    <div className="relative overflow-hidden">
      <Cesped etiqueta={`Gol del ${g.minuto + 1}′ explicado`} mitad={medio ? (g.aFavor ? "derecha" : "izquierda") : undefined} altoMax={medio ? "78vh" : undefined}>
        {/* Lo que ya pasó con el balón: pases con flecha, remates hacia la portería. */}
        {hechos.map((e, k) => {
          const nos = e[4] === 1;
          const col = nos ? "#7FB3F0" : "#FF8A8A";
          const [x1, y1] = P(e[1]!, e[2]!);
          const tiro = /Goal|AttemptSaved|Miss|Post/.test(e[3]);
          const fx = tiro ? (g.aFavor ? 100 : 0) : e[6];
          const fy = tiro ? 50 : e[7];
          const reciente = t - e[0] < 3;
          const [x2, y2] = fx != null && fy != null ? P(fx, fy) : [0, 0];
          return (
            <g key={k} opacity={reciente ? 1 : 0.45}>
              {fx != null && fy != null && (e[3] === "Pass" || tiro) && (
                <>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={col} strokeWidth={tiro ? 5 : 3} strokeDasharray={tiro ? undefined : "10 6"} />
                  <path d={flecha(x1, y1, x2, y2, tiro ? 5 : 3)} fill={col} />
                </>
              )}
              <circle cx={x1} cy={y1} r={6 * K} fill={col} />
              {/* 25/12/2026 (marketing: «pase · Ruiz» no salía en el relato): el nombre de los dos equipos, el rival marcado como tal. */}
              {/* 25/12/2026 (ronda 2: «pase · Ruiz (Huesca)» se salía por la derecha): cerca de la banda derecha, el rótulo va hacia dentro. */}
              {reciente && (
                <text x={x1 > (medio ? H : W) * 0.6 ? x1 - 10 : x1 + 10} y={y1 < 40 * K ? y1 + 28 * K : y1 - 10} textAnchor={x1 > (medio ? H : W) * 0.6 ? "end" : "start"} fontSize={18 * K} fontWeight={800} fill={col} stroke="#0B0F14" strokeWidth={4} paintOrder="stroke">
                  {tipoEs(e[3])}
                  {e[4] === 1 ? (e[5] && doc.jugadores[e[5]] ? ` · ${doc.jugadores[e[5]].nombre.split(" ").slice(-1)[0]}` : e[9] ? ` · ${e[9].split(" ").slice(-1)[0]}` : "") : e[9] ? ` · ${e[9].split(" ").slice(-1)[0]} (${doc.rival})` : ` · ${doc.rival}`}
                </text>
              )}
            </g>
          );
        })}
        {/* Los nuestros: estela de 2 s, color de su nota; el elegido, con aro y nombre. */}
        {Object.entries(pos).map(([k, ps]) => {
          const p = enMedio(ps, n);
          if (!p) return null;
          const estela: [number, number][] = [];
          const vEst: (number | null)[] = [];
          for (let j = Math.max(0, ni - 2 * doc.hz); j <= ni; j++)
            if (ps[j]) {
              estela.push(P(ps[j]![0], ps[j]![1]));
              vEst.push(lec.vel[k]?.[j] ?? null);
            }
          const [cx0, cy0] = P(p[0], p[1]);
          estela.push([cx0, cy0]);
          vEst.push(lec.vel[k]?.[ni] ?? null);
          const nt = notaDe.get(k);
          const col = nt ? COLOR_ETQ[nt.etiqueta] : "rgba(244,241,234,0.55)";
          const J = doc.jugadores[k];
          const v = lec.vel[k]?.[ni] ?? null;
          const marcado = sel === k;
          const clave = marcado || k === lec.marca?.k || nt?.etiqueta === "mejorable";
          /* Se muestra cuando ya se sabe: su tiempo al arrancar; «no corre», pasados 3 s sin hacerlo. */
          const r0 = enReaccion && lec.reaccion.has(k) ? lec.reaccion.get(k)! : undefined;
          const desdePerdida = t - (lec.tPerdida ?? 0);
          const reac = r0 === undefined ? undefined : r0 == null ? (desdePerdida >= 3 ? null : undefined) : desdePerdida >= r0 ? r0 : undefined;
          return (
            <g key={k} opacity={sel && !marcado ? 0.45 : 1} onClick={() => setSel((x) => (x === k ? null : k))} style={{ cursor: "pointer" }}>
              {estela.length > 1 && <EstelaVel pts={estela} vs={vEst} ancho={marcado ? 6 : 4} />}
              <circle cx={cx0} cy={cy0} r={(marcado ? 20 : 16) * K} fill={col} stroke={marcado ? AMARILLO : "#0B0F14"} strokeWidth={marcado ? 4 : 2.5} />
              <text x={cx0} y={cy0 + 5.5 * K} textAnchor="middle" fontSize={14 * K} fontWeight={800} fill="#0B0F14">
                {J?.dorsal ?? ""}
              </text>
              {/* Nombre sólo del que importa (elegido, el que marca al que remata, los mejorables): antes se pisaban todos. */}
              {clave && (
                <text x={cx0} y={cy0 - 24 * K} textAnchor="middle" fontSize={16 * K} fontWeight={800} fill={marcado ? "#FFFFFF" : col} stroke="#0B0F14" strokeWidth={4} paintOrder="stroke">
                  {J?.nombre.split(" ").slice(-1)[0]}
                  {marcado && v != null && v >= 19.8 ? ` · ${Math.round(v)} km/h` : ""}
                </text>
              )}
              {/* Tras la pérdida: cuánto tarda en correr hacia atrás (rojo si más de 2 s o no corre). */}
              {reac !== undefined && (
                <text x={cx0} y={cy0 + 36 * K} textAnchor="middle" fontSize={15 * K} fontWeight={800} fill={reac == null || reac > 2 ? "#FF8A8A" : "#FFFFFF"} stroke="#0B0F14" strokeWidth={4} paintOrder="stroke">
                  {reac == null ? "no corre" : `${reac.toFixed(1).replace(".", ",")} s`}
                </text>
              )}
            </g>
          );
        })}
        {b && <circle cx={P(b[0], b[1])[0]} cy={P(b[0], b[1])[1]} r={9 * Math.sqrt(K)} fill="#FFD84D" stroke="#0B0F14" strokeWidth={2} />}
      </Cesped>
      {frase && !verVideo && (
        <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-xl bg-black/70 px-4 py-2.5 text-center text-[15px] font-semibold leading-snug text-white backdrop-blur sm:text-lg">{frase.texto}</div>
      )}
      {!verVideo && claveDestello && <Destello key={`d2-${claveDestello[0]}`} />}
    </div>
  );

  return (
    <div className="space-y-3">
      {/* 25/12/2026 (kit y expertos): el titular de una línea con la cifra clave, antes del vídeo. */}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Pastilla color={g.aFavor ? "#2FBF71" : "#E5484D"}>{g.aFavor ? "A favor" : "En contra"}</Pastilla>
        <h2 className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg">{ex.titular}</h2>
      </div>
    <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-3">
        <div className="siempre-oscuro overflow-hidden rounded-2xl" style={{ background: "#05080B", color: "#FFFFFF" }}>
          {/* Vídeo y 2D lado a lado (experto de fútbol: «nunca se ven a la vez»); en el móvil, uno debajo del otro. */}
          {/* Con el último tercio, las dos columnas iguales y las dos en 16:9: el mismo alto que el vídeo. */}
          <div className={verVideo && ver2d ? `grid lg:items-center ${medio ? "lg:grid-cols-2" : "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]"}` : ""}>
            {verVideo && (
              <div className="relative aspect-video w-full">
                <video ref={enganchaVideo} playsInline muted preload="auto" className="absolute inset-0 h-full w-full object-contain" onClick={alterna} />
                <div className="pointer-events-none absolute left-[3%] top-[18%] flex max-w-[52%] items-stretch overflow-hidden rounded-md" style={{ background: "rgba(5,8,11,.85)" }}>
                  <span className="fuente-club grid place-items-center px-2.5 text-lg font-black sm:text-2xl" style={{ background: g.aFavor ? AMARILLO : "#FF5A5A", color: "#0B0F14" }}>
                    {g.minuto + 1}′
                  </span>
                  <span className="min-w-0 px-3 py-1">
                    <span className="block text-[9px] font-bold uppercase tracking-[0.25em] sm:text-[10px]" style={{ color: AMARILLO }}>
                      <span style={{ color: g.aFavor ? AMARILLO : "#FF8A8A" }}>{g.aFavor ? "A favor" : "En contra"}</span> · vs {doc.rival}
                    </span>
                    <span className="fuente-club block truncate text-sm font-bold uppercase sm:text-xl">{g.autor || "—"}</span>
                  </span>
                </div>
                {/* El relato como subtítulo, abajo: arriba tapaba el marcador de la tele. */}
                {frase && (
                  <div className="pointer-events-none absolute inset-x-[8%] bottom-[4%] rounded-lg px-3 py-1.5 text-center text-xs font-semibold leading-snug text-white sm:text-base" style={{ background: "rgba(5,8,11,.78)" }}>
                    {frase.texto}
                  </div>
                )}
                {rotulo && !(jg && t < tInicio + 2.6 && enCurso) && <FichaDatoTV m={rotulo} />}
                {jg && t < tInicio + 2.6 && enCurso && (
                  <PortadaTV
                    key={reloj.vuelta}
                    antetitulo={`Gol explicado · ${g.aFavor ? "a favor" : "en contra"} · ${g.minuto + 1}′ · vs ${doc.rival}`}
                    dorsal={autorDoc?.dorsal != null ? String(autorDoc.dorsal) : "⚽"}
                    nombre={g.autor || "Gol"}
                    cifras={[
                      ["xG", g.xG != null ? g.xG.toFixed(2).replace(".", ",") : "—"],
                      ["segundos", jg ? `${Math.round(jg.segundos)} s` : "—"],
                      ["pases", jg ? String(jg.pases) : "—"],
                    ]}
                  />
                )}
                {claveDestello && <Destello key={`d-${claveDestello[0]}`} />}
                {!fuente.listo && <div className="absolute inset-0 grid place-items-center text-sm text-white/60">Buscando el vídeo de Opta…</div>}
              </div>
            )}
            {ver2d && campo2d}
          </div>
          {/* Una sola barra de mandos. */}
          <div className="flex flex-wrap items-center gap-2 px-3 pt-3">
            <button type="button" aria-label={juega ? "Pausa" : "Reproducir"} onClick={alterna} className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-bold" style={{ background: AMARILLO, color: "#0B0F14" }}>
              {juega ? <Pause size={16} /> : <Play size={16} />} {juega ? (hablando ? "Hablando…" : "Pausa") : "Ver"}
            </button>
            <button type="button" onClick={reinicia} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/85 hover:bg-white/10">
              <RotateCcw size={14} /> Desde el principio
            </button>
            <button type="button" onClick={() => setLento((v) => !v)} className={`rounded-full border px-3 py-1.5 text-sm ${lento ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/75"}`}>
              Cámara lenta
            </button>
            <button type="button" onClick={() => setVoz((v) => !v)} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/80 hover:bg-white/10" title="La voz del relato: para el vídeo en cada frase">
              {voz ? <Volume2 size={14} /> : <VolumeX size={14} />} {voz ? "Con voz" : "Sin voz"}
            </button>
            {hayVideo && (
              <span className="inline-flex overflow-hidden rounded-full border border-white/15 text-xs">
                {(
                  [
                    ["ambos", "Vídeo + 2D"],
                    ["video", "Vídeo"],
                    ["2d", "2D"],
                  ] as const
                ).map(([v, tx]) => (
                  <button key={v} type="button" onClick={() => setVista(v)} className={`px-2.5 py-1.5 ${vista === v ? "bg-white/15 text-white" : "text-white/60"}`}>
                    {tx}
                  </button>
                ))}
              </span>
            )}
            {ver2d && (
              <button
                type="button"
                onClick={() => setEncuadre({ gol: g, medio: !medio })}
                title={saqueAbp ? `Gol a balón parado (${tipoEs(saqueAbp[3])}): por defecto, el último tercio` : "Ver sólo el último tercio, donde acaba el gol"}
                className={`rounded-full border px-3 py-1.5 text-xs ${medio ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/70 hover:bg-white/10"}`}
              >
                {medio ? "Campo entero" : "Último tercio"}
              </button>
            )}
            <span className="ml-auto font-mono text-sm tabular-nums text-white/70">
              {Math.floor(reloj.t / 60)}:{String(Math.floor(reloj.t % 60)).padStart(2, "0")}
            </span>
            <details className="relative">
              <summary className="cursor-pointer list-none rounded-full border border-white/15 px-2.5 py-1.5 text-sm text-white/75" aria-label="Más opciones">
                ⋯
              </summary>
              <div className="absolute right-0 z-20 mt-2 w-72 space-y-2 rounded-xl border border-white/15 p-3 text-xs text-white/75" style={{ background: "#0B0F14" }}>
                {reloj.conVideo && (
                  <>
                    <button type="button" onClick={() => setSonido((v) => !v)} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1">
                      {sonido ? <Volume2 size={13} /> : <VolumeX size={13} />} Sonido del vídeo
                    </button>
                    <div className="flex items-center gap-1.5">
                      Sincronía
                      <button type="button" aria-label="Rótulos antes" onClick={() => cambiaAjuste(-0.5)} className="rounded-full border border-white/15 px-2">
                        −
                      </button>
                      <span className="tabular-nums">
                        {ajuste > 0 ? "+" : ""}
                        {ajuste.toFixed(1).replace(".", ",")} s
                      </span>
                      <button type="button" aria-label="Rótulos después" onClick={() => cambiaAjuste(0.5)} className="rounded-full border border-white/15 px-2">
                        +
                      </button>
                    </div>
                    <p>Si el 2D y el vídeo no van a la par, ajusta la sincronía (se recuerda en este aparato).</p>
                  </>
                )}
                {!hayVideo && fuente.listo && <p>Sin vídeo vigente de este partido (el ordenador del club lo renueva cada 6 h).</p>}
                <VideoOpta evento={{ partido: doc.partido, fecha, parte: g.parte, segundo: g.segundo }} etiqueta="Abrir en Opta" descripcion={`Gol del ${g.minuto + 1}′`} />
              </div>
            </details>
          </div>
          {/* La curva hace de barra: se pincha para saltar; los rayas son las frases. */}
          <CurvaTV
            titulo={`Metros del balón a la portería ${g.aFavor ? "rival" : "nuestra"}`}
            valor={(() => {
              const a = aPorteria.reduce((x, q) => (q[0] <= reloj.t ? q : x), aPorteria[0]);
              return a ? `${Math.round(a[1])} m` : "—";
            })()}
            puntos={aPorteria}
            t={reloj.t}
            desde={g.ini}
            hasta={g.ini + dur}
            marcas={ex.frases.map((f) => ({ t: g.ini + f.t, color: "rgba(255,255,255,.6)" }))}
            salta={(s2) => callaYVe(s2 - g.ini, false)}
            etiqueta="Distancia del balón a la portería en los 20 s del gol"
            invertida
          />
          <div className="px-3 pb-2 pt-1">
            {/* 25/12/2026 (ronda 2): el xG con su lectura («entra 2 de cada 100»), sin repetir pases y segundos (van en el titular y el relato); sin casilla vacía con un número impar de cifras. */}
            <CifrasGol cifras={[...(g.xG != null ? [{ etiqueta: "Goles esperados (xG) del remate", valor: g.xG.toFixed(2).replace(".", ","), nota: entraDeCada100(g.xG) }] : []), ...lec.cifras]} />
            {verEntrenar && ex.leccion && (
              <p className="mt-2 rounded-lg px-3 py-2 text-[13px] font-semibold leading-snug" style={{ background: "rgba(255,255,255,.06)", color: "#FFFFFF" }}>
                <span style={{ color: g.aFavor ? "#5DD39E" : "#FF8A8A" }}>{ex.leccion.split(":")[0]}:</span>
                {ex.leccion.slice(ex.leccion.indexOf(":") + 1)}
              </p>
            )}
            <div className="mt-2">
              <LeyendaVel />
            </div>
          </div>
          <ChuletaTeclas
            teclas={[
              ["Espacio", "ver / pausa"],
              ["← →", "frase anterior / siguiente"],
              ["J K", "gol anterior / siguiente"],
              ["R", "desde el principio"],
              ["L", "cámara lenta"],
              ["V", "voz"],
            ]}
          />
        </div>
        {/* Las frases: la que suena, encendida; se pincha para ir. */}
        <ol className="flex flex-wrap gap-1.5">
          {ex.frases.map((f, k) => (
            <li key={k}>
              {/* 25/12/2026 (ronda 2, los tres jueces: «…en campo r»): cada hito con su rótulo corto propio, sin recortar. */}
              <button type="button" onClick={() => callaYVe(f.t, juega)} title={f.texto} className={`min-h-9 max-w-full rounded-full border px-3 py-1 text-left text-xs sm:min-h-0 sm:py-0.5 ${frase === f ? "border-[#C8A96B] text-[#C8A96B]" : "border-white/15 text-white/60"}`}>
                {k + 1}. {f.rotulo ?? f.texto.split(/[.:]/)[0]}
              </button>
            </li>
          ))}
        </ol>
      </div>

      <aside className="min-w-0 space-y-3">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{g.aFavor ? "Quién la hizo" : "Responsabilidades"}</h3>
            <InfoTip etiqueta={g.aFavor ? "Cómo se lee: quién la hizo" : "Cómo se puntúa"}>
              {g.aFavor
                ? "Los nuestros que tocan el balón en la jugada del gol (desde que la tenemos hasta el remate), en orden, con lo que hizo cada uno. Cada acción lleva al vídeo un segundo antes. Sin nota: en un gol a favor contar toques no mide nada."
                : "Nota sobre 10: se parte de 6 y cada motivo suma o resta. 7 o más, Clave · 6, Correcto · 5 o menos, Mejorable. Arriba, el más responsable. Sólo cuentan los que pasaron a menos de 25 m del balón en los 15 s previos. Reglas del experto de fútbol; el GPS se equivoca unos 4 m, así que las distancias cortas son orientativas. La nota es interna: en «vista jugador», sólo clave, correcto o mejorable. Un solo gol: tendencia."}
            </InfoTip>
            {!g.aFavor && (
              <label className="ml-auto flex items-center gap-1.5 rounded-full border border-white/15 px-2 py-0.5 text-xs text-white/70">
                <input type="checkbox" checked={vistaJugador} onChange={(e) => setVistaJugador(e.target.checked)} className="accent-[#C8A96B]" />
                Vista jugador
              </label>
            )}
          </div>
          {/* 25/12/2026 (kit): la escala, al ⓘ; a la vista sólo la línea que se lee. */}
          {ex.notas.length > 0 && !g.aFavor && (
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs leading-snug text-white/65">
              Arriba, el más responsable · 7 o más Clave, 5 o menos Mejorable
              <Pastilla color="#8A8F98">tendencia · un solo gol</Pastilla>
            </p>
          )}
          {/* 25/12/2026 (ronda 2, análisis): «2 pases y 9 s…» ya va en el titular y en el relato; aquí sólo quién hizo qué. */}
          {!ex.notas.length && <p className="mt-2 text-sm text-white/55">{g.aFavor ? "Ninguno de los que tocan el balón en la jugada lleva GPS." : "Ninguno de los nuestros con GPS pasó a menos de 25 m del balón en los 15 s previos."}</p>}
          <ul className="mt-3 space-y-2">{arriba.map(filaNota)}</ul>
          {correctos.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-white/60 hover:text-white/80">
                Ver {correctos.length === 1 ? "el correcto" : `los ${correctos.length} correctos`}
              </summary>
              <ul className="mt-2 space-y-2">{correctos.map(filaNota)}</ul>
            </details>
          )}
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2">
            <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">El relato</h3>
            <InfoTip etiqueta="Cómo se escribe el relato">Sale solo de los eventos de Opta (quién toca, dónde y cuándo) y del GPS de los nuestros, frase a frase con su segundo: se pincha una frase arriba para ir a ella. La voz es la del navegador, de borrador; para el vestuario, mejor la del entrenador.</InfoTip>
            <button type="button" onClick={copia} className="ml-auto inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-white/75 hover:bg-white/10">
              <Copy size={12} /> Copiar
            </button>
          </div>
          {/* La frase que suena, encendida. */}
          <p className="mt-2 text-sm leading-relaxed text-white/60">
            {ex.frases.map((f, k) => (
              <span key={k} className={frase === f ? "rounded bg-[#C8A96B]/20 text-white" : ""}>
                {f.texto}{" "}
              </span>
            ))}
          </p>
        </div>
      </aside>
    </div>
    </div>
  );
}

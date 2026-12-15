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
import { Copy, Film, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";

import { Cesped, sx, sy } from "@/components/condicional/Secuencias";
import { SelectorPartido, type PartidoIndice } from "@/components/laboratorio/ReplicaPartido";
import { AMARILLO, CurvaTV, Destello, PortadaTV, VideoEsclavo, useSincronia, useVideoDeLaParte } from "@/components/laboratorio/sala-tv";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aviso } from "@/lib/avisos";
import { balonEn, decodifica, explicaGol, tipoEs, type DocGoles, type Gol, type Punto } from "@/lib/laboratorio/replica";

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

export function GolExplicado({ partidos }: { partidos: PartidoIndice[] }) {
  const conGoles = partidos.filter((p) => (p.goles?.nuestros ?? 0) + (p.goles?.suyos ?? 0) > 0);
  /* Si la lista llega tarde, el primero con goles (no se queda vacío). */
  const [elegido, setPartido] = useState("");
  const partido = conGoles.find((p) => p.partido === elegido)?.partido ?? conGoles[0]?.partido ?? "";
  const meta = conGoles.find((p) => p.partido === partido) ?? null;
  const { docs, cargando } = useDocsOpta<[DocGoles]>(...(partido ? [`condicional:goles:${partido}`] : []));
  const doc = docs[0] ?? null;
  const [i, setI] = useState(0);
  if (!conGoles.length) return <p className="text-white/60">Ningún partido con GPS procesado tiene goles todavía.</p>;
  return (
    <div className="space-y-5">
      <SelectorPartido partidos={conGoles} valor={partido} cambia={(p) => { setPartido(p); setI(0); }} etiqueta={(p) => `J${p.jornada ?? "?"} · ${p.rival} (${p.goles?.nuestros ?? 0}-${p.goles?.suyos ?? 0})`} />
      {cargando && !doc ? (
        <p className="text-white/60">Leyendo los goles…</p>
      ) : !doc?.goles?.length ? (
        <p className="text-white/60">Este partido aún no tiene los goles preparados: se crean la próxima vez que se procese en el Condicional.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {doc.goles.map((g, k) => (
              <button key={k} type="button" onClick={() => setI(k)} className={`rounded-xl border px-3 py-2 text-left text-sm ${i === k ? "border-white/40 bg-white/10" : "border-white/15 hover:border-white/30"}`}>
                <span className={`mr-2 inline-block h-2.5 w-2.5 rounded-full ${g.aFavor ? "bg-emerald-400" : "bg-red-400"}`} />
                <b className="tabular-nums">{g.minuto + 1}′</b> · {g.aFavor ? "a favor" : "en contra"} · {g.autor || "—"}
              </button>
            ))}
          </div>
          <Explicador key={`${partido}-${i}`} doc={doc} g={doc.goles[Math.min(i, doc.goles.length - 1)]} fecha={meta?.fecha ?? doc.fecha} />
        </>
      )}
    </div>
  );
}

function Explicador({ doc, g, fecha }: { doc: DocGoles; g: Gol; fecha: string }) {
  /* 13/12/2026: «Para entrenar», sólo con «Qué entrenar» encendido en Ajustes. */
  const verEntrenar = useTextosEntrenar();
  const ex = useMemo(() => {
    const e = explicaGol(doc, g);
    return verEntrenar ? e : { ...e, frases: e.frases.filter((f) => !/^Para entrenar/.test(f.texto)) };
  }, [doc, g, verEntrenar]);
  const pos = useMemo(() => Object.fromEntries(Object.entries(g.pos).map(([k, t]) => [k, decodifica(t)])), [g]);
  const balonEvs = useMemo(() => g.balon.filter((e) => e[1] != null && e[2] != null).map((e) => ({ s: e[0], x: e[1]!, y: e[2]! })), [g]);
  const dur = (g.pasos - 1) / doc.hz;
  const [t, setT] = useState(Math.max(0, g.segundo - g.ini - 15));
  const [juega, setJuega] = useState(false);
  const [lento, setLento] = useState(false);
  const [voz, setVoz] = useState(true);
  const [vistaJugador, setVistaJugador] = useState(false);
  const [hablando, setHablando] = useState(false);
  const dicha = useRef(new Set<number>());
  /* La frase que suena ahora: el onend de una cancelada no reanuda el reloj. */
  const sonando = useRef<SpeechSynthesisUtterance | null>(null);
  const notaDe = useMemo(() => new Map(ex.notas.map((n) => [n.k, n])), [ex]);
  /* 15/12/2026: el vídeo de Opta, siguiendo al relato (se para mientras habla la voz). */
  const fuente = useVideoDeLaParte(doc.partido, g.parte);
  const [fallo, setFallo] = useState(false);
  const conVideo = fuente.listo && Boolean(fuente.url) && !fallo;
  const [vista, setVista] = useState<"ambos" | "video" | "2d">("ambos");
  const [ajuste, cambiaAjuste] = useSincronia();
  const [sonido, setSonido] = useState(false);
  const jg = useMemo(() => jugadaDelGol(g), [g]);
  const gx = g.aFavor ? 100 : 0;
  /* Metros del balón a la portería que se ataca, a lo largo de la ventana. */
  const aPorteria = useMemo(() => {
    const ps: [number, number][] = [];
    for (let k = 0; k <= 160; k++) {
      const s = (dur * k) / 160;
      const b = balonEn(balonEvs, s);
      if (b) ps.push([s, Math.hypot((gx - b[0]) * 1.05, (50 - b[1]) * 0.68)]);
    }
    return ps;
  }, [balonEvs, dur, gx]);
  const autorDoc = Object.values(doc.jugadores).find((j) => g.autor && j.nombre && (j.nombre === g.autor || j.nombre.endsWith(g.autor.split(" ").slice(-1)[0])));
  const frase = [...ex.frases].reverse().find((f) => f.t <= t + 0.01) ?? null;

  /* Reproduce; con voz, se para en cada frase hasta que la acaba (modo explicación). */
  useEffect(() => {
    if (!juega || hablando) return;
    const paso = 1 / doc.hz;
    const id = window.setInterval(() => {
      setT((v) => {
        const nv = v + paso;
        if (nv >= dur) {
          setJuega(false);
          return dur;
        }
        return nv;
      });
    }, (1000 / doc.hz) * (lento ? 2.5 : 1));
    return () => window.clearInterval(id);
  }, [juega, hablando, lento, dur, doc.hz]);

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
    /* 15/12/2026: si el navegador no avisa del final (sin voz en español), se sigue igual. */
    const tope = window.setTimeout(() => {
      if (sonando.current === u) setHablando(false);
    }, 1500 + frase.texto.length * 85);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(tope);
    };
  }, [juega, voz, frase]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  /* Al volver atrás con la barra, las frases de después se pueden volver a decir. */
  useEffect(() => {
    for (const k of [...dicha.current]) if (k > t + 0.01) dicha.current.delete(k);
  }, [t]);

  const reinicia = () => {
    window.speechSynthesis?.cancel();
    dicha.current.clear();
    setHablando(false);
    setT(Math.max(0, g.segundo - g.ini - 15));
    setJuega(true);
  };
  const n = Math.round(t * doc.hz);
  /* La punta de velocidad de los nuestros (GPS) hasta este momento. */
  let punta: { k: string; v: number } | null = null;
  for (const [k, vs] of Object.entries(g.vel)) for (let j = 0; j <= n && j < vs.length; j++) if (vs[j] != null && (!punta || vs[j]! > punta.v)) punta = { k, v: vs[j]! };
  const enMarcha = juega && !hablando;
  const claveDestello = [ex.claves.pase, ex.claves.remate, ex.claves.perdida].filter((e): e is NonNullable<typeof e> => e != null).find((e) => t >= e[0] && t - e[0] < 0.9);
  const verVideo = conVideo && vista !== "2d";
  const ver2d = !conVideo || vista !== "video";
  const b = balonEn(balonEvs, t);
  const hechos = g.balon.filter((e) => e[0] <= t && e[1] != null && e[2] != null);
  const relato = ex.frases.map((f) => f.texto).join(" ");
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(`${relato}\n\n${ex.notas.map((x) => `${x.nombre}: ${vistaJugador ? TEXTO_ETQ[x.etiqueta] : x.nota} · ${x.motivos.map((m) => m.t).join("; ") || "sin nada que señalar"}`).join("\n")}`);
      aviso.exito("Relato y notas copiados");
    } catch {
      aviso.error("No se ha podido copiar");
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-3">
        <div className="siempre-oscuro overflow-hidden rounded-2xl" style={{ background: "#05080B", color: "#FFFFFF" }}>
          {verVideo && (
            <div className="relative aspect-video w-full">
              <VideoEsclavo fuente={fuente} s={g.ini + t} enMarcha={enMarcha} ritmo={lento ? 0.4 : 1} sonido={sonido} ajuste={ajuste} onFallo={() => setFallo(true)} />
              {/* El rótulo de abajo: minuto, gol y autor. */}
              <div className="pointer-events-none absolute left-[3%] top-[78%] flex max-w-[94%] items-stretch overflow-hidden rounded-md" style={{ background: "rgba(5,8,11,.85)" }}>
                <span className="fuente-club grid place-items-center px-2.5 text-lg font-black sm:text-3xl" style={{ background: g.aFavor ? AMARILLO : "#FF5A5A", color: "#0B0F14" }}>
                  {g.minuto + 1}′
                </span>
                <span className="min-w-0 px-3 py-1">
                  <span className="block text-[9px] font-bold uppercase tracking-[0.25em] sm:text-[11px]" style={{ color: AMARILLO }}>
                    Gol explicado · {g.aFavor ? "a favor" : "en contra"} · vs {doc.rival}
                  </span>
                  <span className="fuente-club block truncate text-sm font-bold uppercase sm:text-2xl">{g.autor || "—"}</span>
                </span>
              </div>
              {frase && vista === "video" && (
                <div className="pointer-events-none absolute inset-x-4 top-4 rounded-xl bg-black/70 px-4 py-2 text-center text-sm font-semibold leading-snug text-white sm:text-lg">{frase.texto}</div>
              )}
              {jg && t < Math.max(0, g.segundo - g.ini - 15) + 2.6 && enMarcha && (
                <PortadaTV
                  antetitulo={`Gol explicado · ${g.aFavor ? "a favor" : "en contra"} · ${g.minuto + 1}′ · vs ${doc.rival}`}
                  dorsal={autorDoc?.dorsal != null ? String(autorDoc.dorsal) : "⚽"}
                  nombre={g.autor || "Gol"}
                  cifras={[
                    ["xG", g.xG != null ? g.xG.toFixed(2).replace(".", ",") : "—"],
                    ["segundos", `${Math.round(jg.segundos)} s`],
                    ["pases", String(jg.pases)],
                  ]}
                />
              )}
              {claveDestello && <Destello key={`d-${claveDestello[0]}`} />}
            </div>
          )}
          {ver2d && (
        <div className="relative overflow-hidden">
          <Cesped etiqueta={`Gol del ${g.minuto + 1}′ explicado`}>
            {/* Lo que ya pasó con el balón: pases con flecha, remates hacia la portería. */}
            {hechos.map((e, k) => {
              const nos = e[4] === 1;
              const col = nos ? "#7FB3F0" : "#FF8A8A";
              const x1 = sx(e[1]!);
              const y1 = sy(e[2]!);
              const tiro = /Goal|AttemptSaved|Miss|Post/.test(e[3]);
              const fx = tiro ? (g.aFavor ? 100 : 0) : e[6];
              const fy = tiro ? 50 : e[7];
              const reciente = t - e[0] < 3;
              return (
                <g key={k} opacity={reciente ? 1 : 0.45}>
                  {fx != null && fy != null && (e[3] === "Pass" || tiro) && (
                    <>
                      <line x1={x1} y1={y1} x2={sx(fx)} y2={sy(fy)} stroke={col} strokeWidth={tiro ? 5 : 3} strokeDasharray={tiro ? undefined : "10 6"} />
                      <path d={flecha(x1, y1, sx(fx), sy(fy), tiro ? 5 : 3)} fill={col} />
                    </>
                  )}
                  <circle cx={x1} cy={y1} r={6} fill={col} />
                  {reciente && (
                    <text x={x1 + 10} y={y1 - 10} fontSize={18} fontWeight={800} fill={col}>
                      {tipoEs(e[3])}{e[4] === 2 && e[9] ? ` · ${e[9].split(" ").slice(-1)[0]}` : ""}
                    </text>
                  )}
                </g>
              );
            })}
            {/* Los nuestros: estela de 2 s y color de su nota. */}
            {Object.entries(pos).map(([k, ps]) => {
              const p = ps[n];
              if (!p) return null;
              const estela: Punto[] = [];
              for (let j = Math.max(0, n - 2 * doc.hz); j <= n; j++) if (ps[j]) estela.push(ps[j]!);
              const nt = notaDe.get(k);
              const col = nt ? COLOR_ETQ[nt.etiqueta] : "rgba(244,241,234,0.55)";
              const J = doc.jugadores[k];
              const v = g.vel[k]?.[n];
              return (
                <g key={k}>
                  {estela.length > 1 && <polyline points={estela.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} fill="none" stroke={col} strokeOpacity={0.35} strokeWidth={4} strokeLinecap="round" />}
                  <circle cx={sx(p[0])} cy={sy(p[1])} r={16} fill={col} stroke="#0B0F14" strokeWidth={2.5} />
                  <text x={sx(p[0])} y={sy(p[1]) + 5.5} textAnchor="middle" fontSize={14} fontWeight={800} fill="#0B0F14">
                    {J?.dorsal ?? ""}
                  </text>
                  {nt && (
                    <text x={sx(p[0])} y={sy(p[1]) - 22} textAnchor="middle" fontSize={15} fontWeight={700} fill={col}>
                      {J?.nombre.split(" ").slice(-1)[0]}{v != null && v > 19.8 ? ` · ${Math.round(v)} km/h` : ""}
                    </text>
                  )}
                </g>
              );
            })}
            {b && <circle cx={sx(b[0])} cy={sy(b[1])} r={9} fill="#FFD84D" stroke="#0B0F14" strokeWidth={2} />}
          </Cesped>
          {frase && (
            <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-xl bg-black/70 px-4 py-2.5 text-center text-[15px] font-semibold leading-snug text-white backdrop-blur sm:text-lg">
              {frase.texto}
            </div>
          )}
          {!verVideo && claveDestello && <Destello key={`d2-${claveDestello[0]}`} />}
        </div>
          )}
          <CurvaTV
            titulo={`Metros del balón a la portería ${g.aFavor ? "rival" : "nuestra"}`}
            valor={(() => {
              const a = aPorteria.reduce((x, p) => (p[0] <= t ? p : x), aPorteria[0]);
              return a ? `${Math.round(a[1])} m` : "—";
            })()}
            puntos={aPorteria}
            t={t}
            desde={0}
            hasta={dur}
            marcas={ex.frases.map((f) => ({ t: f.t, color: "rgba(255,255,255,.6)" }))}
            salta={(s) => {
              setT(Math.max(0, Math.min(dur, s)));
              setJuega(false);
            }}
            etiqueta="Distancia del balón a la portería en los 20 s del gol"
            invertida
          />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-px" style={{ background: "rgba(255,255,255,.08)" }}>
            {[
              ["Metros ganados", jg ? `${Math.round(jg.metros)} m` : "—"],
              ["Segundos", jg ? `≈ ${Math.round(jg.segundos)} s` : "—"],
              ["Pases", jg ? String(jg.pases) : "—"],
              ["Ritmo hacia portería", jg?.ritmo != null ? `≈ ${Math.round(jg.ritmo)} km/h` : "—"],
              ["xG del remate", g.xG != null ? g.xG.toFixed(2).replace(".", ",") : "—"],
              ["Punta de los nuestros (GPS)", punta ? `${Math.round(punta.v)} km/h · ${doc.jugadores[punta.k]?.nombre.split(" ").slice(-1)[0] ?? ""}` : "—"],
            ].map(([k, v]) => (
              <div key={k} className="px-3 py-2.5" style={{ background: "#0B0F14" }}>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: "rgba(255,255,255,.55)" }}>
                  {k}
                </p>
                <p className="fuente-club text-xl font-bold tabular-nums">{v}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-label={juega ? "Pausa" : "Reproducir"} onClick={() => { if (juega) window.speechSynthesis?.cancel(); setHablando(false); setJuega((v) => !v); }} className="rounded-full bg-[#C8A96B] p-2.5 text-[#0B0F14]">
            {juega ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button type="button" onClick={reinicia} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/80 hover:bg-white/10">
            <RotateCcw size={14} /> Desde el principio
          </button>
          <button type="button" onClick={() => setVoz((v) => !v)} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/80 hover:bg-white/10">
            {voz ? <Volume2 size={14} /> : <VolumeX size={14} />} {voz ? "Con voz" : "Sin voz"}
          </button>
          <button type="button" onClick={() => setLento((v) => !v)} className={`rounded-full border px-3 py-1.5 text-sm ${lento ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/70"}`}>
            Cámara lenta
          </button>
          <span className="ml-2 font-mono text-sm tabular-nums text-white/70">
            {Math.floor((g.ini + t) / 60)}:{String(Math.floor((g.ini + t) % 60)).padStart(2, "0")}
          </span>
          <VideoOpta evento={{ partido: doc.partido, fecha, parte: g.parte, segundo: g.segundo }} etiqueta="Abrir en Opta" descripcion={`Gol del ${g.minuto + 1}′`} />
        </div>
        {conVideo ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Film size={15} className="text-white/55" aria-hidden />
            {(
              [
                ["ambos", "Vídeo y 2D"],
                ["video", "Sólo vídeo"],
                ["2d", "Sólo 2D"],
              ] as const
            ).map(([v, tx]) => (
              <button key={v} type="button" onClick={() => setVista(v)} className={`rounded-full border px-3 py-1 ${vista === v ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/65"}`}>
                {tx}
              </button>
            ))}
            <button type="button" onClick={() => setSonido((v) => !v)} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-white/75">
              {sonido ? <Volume2 size={14} /> : <VolumeX size={14} />} Sonido del vídeo
            </button>
            <span className="ml-auto inline-flex items-center gap-1 text-xs text-white/60">
              Sincronía
              <button type="button" aria-label="Rótulos antes" onClick={() => cambiaAjuste(-0.5)} className="rounded-full border border-white/15 px-2">
                −
              </button>
              <span className="tabular-nums">{ajuste > 0 ? "+" : ""}{ajuste.toFixed(1).replace(".", ",")} s</span>
              <button type="button" aria-label="Rótulos después" onClick={() => cambiaAjuste(0.5)} className="rounded-full border border-white/15 px-2">
                +
              </button>
            </span>
          </div>
        ) : (
          fuente.listo && <p className="text-xs text-white/50">Sin vídeo vigente de este partido (el ordenador del club lo renueva cada 6 h): sólo el 2D.</p>
        )}
        <input type="range" min={0} max={dur} step={1 / doc.hz} value={t} onChange={(e) => { setT(Number(e.target.value)); setJuega(false); }} className="w-full accent-[#C8A96B]" aria-label="Momento de la jugada" />
        <div className="flex flex-wrap gap-1.5">
          {ex.frases.map((f, k) => (
            <button key={k} type="button" onClick={() => { setT(f.t); setJuega(false); }} className={`rounded-full border px-2.5 py-0.5 text-xs ${frase === f ? "border-[#C8A96B] text-[#C8A96B]" : "border-white/15 text-white/60"}`}>
              {k + 1}. {f.texto.split(/[.:,]/)[0].slice(0, 38)}
            </button>
          ))}
        </div>
      </div>

      <aside className="space-y-3">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-white/60">{g.aFavor ? "Protagonistas" : "Responsabilidades"}</h3>
            <label className="ml-auto flex items-center gap-1.5 text-xs text-white/60">
              <input type="checkbox" checked={vistaJugador} onChange={(e) => setVistaJugador(e.target.checked)} className="accent-[#C8A96B]" />
              Vista jugador
            </label>
          </div>
          {!ex.notas.length && <p className="mt-2 text-sm text-white/55">Ninguno de los nuestros con GPS pasó a menos de 25 m del balón en los 15 s previos.</p>}
          <ul className="mt-3 space-y-2.5">
            {ex.notas.map((x) => (
              <li key={x.k} className="rounded-xl border border-white/10 p-2.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{x.nombre}</span>
                  <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-bold ${x.etiqueta === "correcto" ? "bg-white/10 text-white/80" : ""}`} style={x.etiqueta === "correcto" ? undefined : { background: `${COLOR_ETQ[x.etiqueta]}22`, color: x.etiqueta === "clave" ? "#A88540" : "#E5484D" }}>
                    {vistaJugador ? TEXTO_ETQ[x.etiqueta] : `${x.nota} · ${TEXTO_ETQ[x.etiqueta]}`}
                  </span>
                </div>
                {x.motivos.length > 0 && (
                  <ul className="mt-1 space-y-0.5 text-xs text-white/65">
                    {x.motivos.map((m, k) => (
                      <li key={k}>
                        <span className={m.d > 0 ? "text-emerald-300" : m.d < 0 ? "text-red-300" : "text-white/50"}>{vistaJugador ? (m.d > 0 ? "+" : m.d < 0 ? "−" : "·") : m.d > 0 ? `+${m.d}` : m.d < 0 ? `${m.d}` : "0"}</span> {m.t}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-snug text-white/45">
            {g.aFavor ? "A favor: quién intervino con balón y cuántos vigilaban atrás." : "Se parte de 6 (de 0 a 10). Sólo cuentan los que pasaron a menos de 25 m del balón en los 15 s previos. Reglas del experto de fútbol; el GPS se equivoca unos 4 m, así que las distancias cortas son orientativas. La nota es interna: en «vista jugador», sólo clave, correcto o mejorable."}
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-white/60">El relato</h3>
            <button type="button" onClick={copia} className="ml-auto inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-white/75 hover:bg-white/10">
              <Copy size={12} /> Copiar
            </button>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-white/80">{relato}</p>
          <p className="mt-2 text-[11px] text-white/45">La voz es la del navegador, de borrador; para el vestuario, mejor la del entrenador.</p>
        </div>
      </aside>
    </div>
  );
}

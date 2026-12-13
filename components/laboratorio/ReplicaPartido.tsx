"use client";

/*
| RÉPLICA DEL PARTIDO (13/12/2026, Laboratorio, sólo admin).
| Inspirada en «pitch-replay» (X, @tokufxug): el partido entero en 2D, con la
| forma del equipo en vivo y los momentos en que se rompe, cada uno con su vídeo.
| Los nuestros, del GPS; el balón, de Opta; del rival no hay posiciones.
| Cuentas en lib/laboratorio/replica.ts; el documento lo escribe el motor del
| Condicional (condicional:replica:<partido>) y aquí sólo se lee al abrir.
*/

import { useEffect, useMemo, useState } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";

import { Cesped, sx, sy } from "@/components/condicional/Secuencias";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import {
  FASES,
  NOMBRE_FASE,
  OBJETIVO,
  UMBRAL,
  castigo,
  gravedades,
  nombreRotura,
  responsable,
  tiempoRoto,
  type Castigo,
  type Responsable,
  preparaReplica,
  resumenFases,
  roturas,
  type DocReplica,
  type Punto,
  type Rotura,
} from "@/lib/laboratorio/replica";

export type PartidoIndice = { partido: string; jornada?: number; rival: string; fecha: string; goles?: { nuestros: number; suyos: number } };

const COLOR_FASE: Record<number, string> = { 1: "#4F8FE8", 2: "#2FBF71", 3: "#8E7CF0", 4: "#E8A33D", 5: "#E5484D", 6: "#C46BD0" };
const FILTROS: { v: number; t: string }[] = [
  { v: 0, t: "Todo" },
  { v: 4, t: "Defensa organizada" },
  { v: 5, t: "Tras perder" },
  { v: 1, t: "Ataque organizado" },
  { v: 2, t: "Tras robar" },
];
const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function envolvente(ps: Punto[]): Punto[] {
  if (ps.length < 3) return ps;
  const p = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cruz = (o: Punto, a: Punto, b: Punto) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Punto[] = [];
  for (const q of p) {
    while (lo.length >= 2 && cruz(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  const up: Punto[] = [];
  for (const q of [...p].reverse()) {
    while (up.length >= 2 && cruz(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}

export function SelectorPartido({ partidos, valor, cambia, etiqueta }: { partidos: PartidoIndice[]; valor: string; cambia: (p: string) => void; etiqueta: (p: PartidoIndice) => string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {partidos.map((p) => (
        <button
          key={p.partido}
          type="button"
          onClick={() => cambia(p.partido)}
          className={`rounded-full border px-3 py-1.5 text-sm transition ${valor === p.partido ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]" : "border-white/15 text-white/70 hover:border-white/30 hover:text-white"}`}
        >
          {etiqueta(p)}
        </button>
      ))}
    </div>
  );
}

export function ReplicaPartido({ partidos }: { partidos: PartidoIndice[] }) {
  /* ?partido= (desde el Condicional) elige el partido; si no, el último. Se monta tras cargar el índice: sin desajuste al hidratar. */
  const [partido, setPartido] = useState(() => {
    const pedido = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("partido");
    return partidos.find((p) => p.partido === pedido)?.partido ?? partidos[0]?.partido ?? "";
  });
  const meta = partidos.find((p) => p.partido === partido) ?? null;
  const { docs, cargando } = useDocsOpta<[DocReplica]>(...(partido ? [`condicional:replica:${partido}`] : []));
  const doc = docs[0] ?? null;
  if (!partido) return <p className="text-white/60">Todavía no hay partidos con GPS procesado.</p>;
  return (
    <div className="space-y-5">
      <SelectorPartido partidos={partidos} valor={partido} cambia={setPartido} etiqueta={(p) => `J${p.jornada ?? "?"} · ${p.rival}`} />
      {cargando && !doc ? (
        <p className="text-white/60">Leyendo el partido entero (unos 500 KB)…</p>
      ) : !doc?.partes ? (
        <p className="text-white/60">Este partido aún no tiene réplica: se crea la próxima vez que se procese en el Condicional.</p>
      ) : (
        [1, 2].some((p) => (doc.partes?.[String(p)]?.pasos ?? 0) > 0) ? (
          <Replica key={partido} doc={doc} fecha={meta?.fecha ?? doc.fecha} partidos={partidos} />
        ) : (
          <p className="text-white/60">Este partido no tiene posiciones guardadas.</p>
        )
      )}
    </div>
  );
}

/* ----------- tiempo con la forma rota, frente a los partidos anteriores (experto de análisis) ----------- */

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

function FrenteAnteriores({ doc, actual, partidos }: { doc: DocReplica; actual: TiempoRotoT[]; partidos: PartidoIndice[] }) {
  const [ver, setVer] = useState(false);
  /* Los 3 anteriores a éste (por fecha); sólo se piden al pulsar (~500 KB cada uno). */
  const previos = useMemo(
    () => partidos.filter((p) => p.partido !== doc.partido && p.fecha < doc.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 3),
    [partidos, doc],
  );
  const { docs, cargando } = useDocsOpta<DocReplica[]>(...(ver ? previos.map((p) => `condicional:replica:${p.partido}`) : []));
  const ref = useMemo(() => {
    const suma = new Map<number, { segundos: number; rotos: number; n: number; rotas: number }>();
    let usados = 0;
    for (const d of docs) {
      if (!d?.partes) continue;
      usados++;
      const pr = preparaReplica(d);
      for (const t of tiempoRoto(d, pr.instante)) {
        const a = suma.get(t.fase) ?? { segundos: 0, rotos: 0, n: 0, rotas: 0 };
        a.segundos += t.segundos;
        a.rotos += t.rotos;
        a.n += t.perdidas?.n ?? 0;
        a.rotas += t.perdidas?.rotas ?? 0;
        suma.set(t.fase, a);
      }
    }
    return { suma, usados };
  }, [docs]);
  const nombres = previos.map((p) => `J${p.jornada ?? "?"}`).join("-");
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-2 text-sm font-semibold uppercase tracking-[0.14em] text-white/60">Tiempo con la forma rota, sin balón</h3>
        {previos.length > 0 && !ver && (
          <button type="button" onClick={() => setVer(true)} className="ml-auto rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-white/75 hover:bg-white/10">
            Frente a los anteriores ({nombres})
          </button>
        )}
        {ver && cargando && <span className="ml-auto text-xs text-white/50">Leyendo {nombres}…</span>}
      </div>
      <div className="mt-3 space-y-3">
        {actual.map((t) => {
          const r = ref.suma.get(t.fase);
          const yo = pct(t.rotos, t.segundos);
          const ellos = r && r.segundos ? pct(r.rotos, r.segundos) : null;
          return (
            <div key={t.fase}>
              <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_FASE[t.fase] }} />
                <b className="text-white/90">{NOMBRE_FASE[FASES[t.fase]]}:</b>
                <span className="text-white/85">
                  forma rota el <b>{yo} %</b> de {Math.round(t.segundos / 60)}′
                  {ellos != null ? ` (${nombres}: ${ellos} %)` : ""}
                </span>
              </div>
              {/* Una sola escala (%), con la marca de los anteriores encima. */}
              <div className="relative mt-1 h-2.5 w-full rounded-full bg-white/10">
                <div className="h-2.5 rounded-full" style={{ width: `${yo}%`, background: ellos != null && yo > ellos ? "#E5484D" : "#C8A96B" }} />
                {ellos != null && <div className="absolute -top-1 h-[18px] w-[3px] rounded" style={{ left: `calc(${ellos}% - 1px)`, background: "rgb(var(--rmcf-ink-rgb, 255 255 255))" }} title={`${nombres}: ${ellos} %`} />}
              </div>
              {t.perdidas && t.perdidas.n > 0 && (
                <p className="mt-1 text-[13px] text-white/75">
                  Tras perder: en <b>{t.perdidas.rotas} de {t.perdidas.n}</b> pérdidas, menos de {UMBRAL.detras} por detrás del balón a los 5 s
                  {r && r.n ? ` (${nombres}: ${r.rotas} de ${r.n})` : ""}.
                </p>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-white/45">
        Rota: más de {UMBRAL.lineas} m entre líneas, bloque de más de {UMBRAL.longitud} m (en defensa organizada) o el bloque a más de {UMBRAL.basculacion} m del balón a lo ancho (salvo con el balón pegado a la banda). Segundo a segundo con el balón en juego. Las pérdidas recuperadas antes de 5 s cuentan como bien.
        {ref.usados > 0 && ref.usados < 3 ? ` Con ${ref.usados} partido${ref.usados === 1 ? "" : "s"} detrás, tendencia.` : ref.usados === 3 ? " Tres partidos: tendencia, no regla." : ""}
      </p>
    </section>
  );
}

type TiempoRotoT = ReturnType<typeof tiempoRoto>[number];
const NIVEL_COLOR = ["#8A8F98", "#C8A96B", "#E8A33D", "#E5484D", "#E5484D", "#E5484D"];

function Replica({ doc, fecha, partidos }: { doc: DocReplica; fecha: string; partidos: PartidoIndice[] }) {
  const prep = useMemo(() => preparaReplica(doc), [doc]);
  const rots = useMemo(() => roturas(doc, prep.instante), [doc, prep]);
  /* Cada rotura: si el rival la castigó, quién la abrió y su gravedad (0-100 dentro de su tipo). */
  const info = useMemo(() => {
    const g = gravedades(rots);
    return new Map(rots.map((r) => [r, { cas: castigo(doc, r, prep.instante), resp: responsable(doc, r, prep.instante), grav: g.get(r) ?? 0 }] as [Rotura, { cas: Castigo; resp: Responsable | null; grav: number }]));
  }, [rots, doc, prep]);
  const roto = useMemo(() => tiempoRoto(doc, prep.instante), [doc, prep]);
  const resumen = useMemo(() => resumenFases(doc, prep.instante), [doc, prep]);
  /* Sólo las partes con posiciones (si falta una, no se ofrece). */
  const conDatos = [1, 2].filter((p) => (doc.partes[String(p)]?.pasos ?? 0) > 0);
  const [parte, setParte] = useState(conDatos[0] ?? 1);
  const [n, setN] = useState(0);
  const [juega, setJuega] = useState(false);
  const [vel, setVel] = useState(4);
  const [filtro, setFiltro] = useState(0);
  const [tipoRot, setTipoRot] = useState<Rotura["que"] | "">("");
  const [todas, setTodas] = useState(false);
  const [verSin, setVerSin] = useState(false);
  const P = doc.partes[String(parte)];
  const fases = doc.fase[String(parte)] ?? "";

  /* Avanza; con filtro, salta a la siguiente décima de esa fase. */
  useEffect(() => {
    if (!juega) return;
    const id = window.setInterval(() => {
      setN((v) => {
        let k = v + 1;
        if (filtro) while (k < P.pasos && Number(fases[k]) !== filtro) k++;
        if (k >= P.pasos) {
          setJuega(false);
          return v;
        }
        return k;
      });
    }, 1000 / (doc.hz * vel));
    return () => window.clearInterval(id);
  }, [juega, vel, filtro, P.pasos, fases, doc.hz]);

  const it = prep.instante(parte, Math.min(n, P.pasos - 1));
  const F = it.forma;
  const puesto = (k: string) => doc.jugadores[k]?.puesto ?? null;
  const campo = it.jugadores.filter((j) => puesto(j.k) !== "Goalkeeper");
  const casco = envolvente(campo.map((j) => j.p));
  const xMedia = (pu: string) => {
    const xs = campo.filter((j) => puesto(j.k) === pu).map((j) => j.p[0]);
    return xs.length >= 2 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const xDef = xMedia("Defender");
  const xMed = xMedia("Midfielder");
  /* Estela: los últimos 4 s de cada uno. */
  const estelas = useMemo(() => {
    const out: { k: string; pts: Punto[] }[] = [];
    for (const k of Object.keys(doc.pos)) {
      const arr = prep.pos[k]?.[String(parte)] ?? [];
      const pts: Punto[] = [];
      for (let i = Math.max(0, n - 4 * doc.hz); i <= n; i++) if (arr[i]) pts.push(arr[i]!);
      if (pts.length > 1) out.push({ k, pts });
    }
    return out;
  }, [doc, prep, parte, n]);
  const enEsta = rots.filter((r) => r.parte === parte);
  /*
  | 13/12/2026 (experto de fútbol): por defecto, las que el rival castigó (más
  | castigo primero, luego más gravedad), hasta 12; con menos de 4, se completan
  | con las más graves sin consecuencia. «Sin consecuencia» y «Todas, por minuto», aparte.
  */
  const filtradas = rots.filter((r) => !tipoRot || r.que === tipoRot);
  const de = (r: Rotura) => info.get(r)!;
  const nombreCorto = (k: string) => {
    const j = doc.jugadores[k];
    return j ? `${j.dorsal != null ? `${j.dorsal} ` : ""}${j.nombre.split(" ").slice(-1)[0]}` : k;
  };
  /* El texto del responsable lleva dorsales; se le añade el apellido del primero. */
  const quien = (x: Responsable) => {
    const k = x.claves[0];
    const j = doc.jugadores[k];
    return j ? `${x.texto} (${x.claves.map(nombreCorto).join(", ")})` : x.texto;
  };
  const orden = (a: Rotura, b: Rotura) => de(b).cas.nivel - de(a).cas.nivel || de(b).grav - de(a).grav;
  const castigadas = filtradas.filter((r) => de(r).cas.nivel > 0).sort(orden);
  const sinCons = filtradas.filter((r) => de(r).cas.nivel === 0).sort(orden);
  const lista = todas ? filtradas : verSin ? sinCons.slice(0, 12) : castigadas.length >= 4 ? castigadas.slice(0, 12) : [...castigadas, ...sinCons.slice(0, 4 - castigadas.length)];
  /* Quién abre la forma: sólo en las castigadas. */
  const quienes = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of rots) {
      const i = info.get(r)!;
      /* El bloque largo nombra a dos (el más adelantado y el último): no cuenta para nadie. */
      if (i.cas.nivel > 0 && r.que !== "longitud") for (const k of i.resp?.claves ?? []) c.set(k, (c.get(k) ?? 0) + 1);
    }
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [rots, info]);
  const ve = (r: Rotura) => {
    setParte(r.parte);
    setN(Math.max(0, Math.round((r.desde - 2 - doc.partes[String(r.parte)].ini) * doc.hz)));
    setJuega(false);
  };
  const tarjeta = (t: string, v: number | null, u: number | null, unidad = "m", obj?: number, alReves = false) => {
    const rota = v != null && u != null && (alReves ? v < u : v > u);
    return (
      <div className={`rounded-2xl border p-3 ${rota ? "border-red-400/50 bg-red-500/10" : "border-white/10 bg-white/[0.03]"}`}>
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">{t}</div>
        <div className={`mt-1 text-2xl font-extrabold tabular-nums ${rota ? "text-red-300" : "text-white"}`}>
          {v == null ? "·" : Math.round(v)}
          <span className="ml-1 text-sm font-medium text-white/50">{unidad}</span>
        </div>
        {(obj != null || u != null) && <div className="text-[11px] text-white/45">{obj != null ? `objetivo ${alReves ? "≥" : "≤"} ${obj}` : ""}{u != null ? `${obj != null ? " · " : ""}roto ${alReves ? "<" : ">"} ${u}` : ""}</div>}
      </div>
    );
  };
  const minuto = Math.floor(it.s / 60);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {conDatos.map((p) => (
              <button key={p} type="button" onClick={() => { setParte(p); setN(0); }} className={`rounded-full border px-3 py-1 text-sm ${parte === p ? "border-[#C8A96B] text-[#C8A96B]" : "border-white/15 text-white/60"}`}>
                {p === 1 ? "1.ª parte" : "2.ª parte"}
              </button>
            ))}
            <span className="mx-1 h-5 w-px bg-white/15" />
            {FILTROS.map((f) => (
              <button key={f.v} type="button" onClick={() => setFiltro(f.v)} className={`rounded-full border px-3 py-1 text-sm ${filtro === f.v ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/60"}`}>
                {f.v ? <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: COLOR_FASE[f.v] }} /> : null}
                {f.t}
              </button>
            ))}
          </div>
          <div className="overflow-hidden rounded-2xl">
            <Cesped etiqueta={`Réplica, minuto ${minuto + 1}`}>
              {casco.length >= 3 && <polygon points={casco.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} fill={COLOR_FASE[it.fase] ?? "#ffffff"} fillOpacity={0.12} stroke={COLOR_FASE[it.fase] ?? "#ffffff"} strokeOpacity={0.6} strokeWidth={2} strokeDasharray="8 6" />}
              {xDef != null && <line x1={sx(xDef)} x2={sx(xDef)} y1={0} y2={680} stroke="#E8A33D" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="4 6" />}
              {xMed != null && <line x1={sx(xMed)} x2={sx(xMed)} y1={0} y2={680} stroke="#4F8FE8" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="4 6" />}
              {xDef != null && xMed != null && F?.lineas != null && (
                <text x={(sx(xDef) + sx(xMed)) / 2} y={22} textAnchor="middle" fontSize={20} fontWeight={800} fill={F.lineas > UMBRAL.lineas ? "#FF8A8A" : "rgba(255,255,255,0.8)"}>
                  {Math.round(F.lineas)} m entre líneas
                </text>
              )}
              {estelas.map((e) => (
                <polyline key={`e${e.k}`} points={e.pts.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} fill="none" stroke="#ffffff" strokeOpacity={0.18} strokeWidth={3} strokeLinecap="round" />
              ))}
              {it.jugadores.map((j) => {
                const J = doc.jugadores[j.k];
                const portero = J?.puesto === "Goalkeeper";
                return (
                  <g key={j.k}>
                    <circle cx={sx(j.p[0])} cy={sy(j.p[1])} r={15} fill={portero ? "#2FBF71" : "#F4F1EA"} stroke="#0B0F14" strokeWidth={2.5} />
                    <text x={sx(j.p[0])} y={sy(j.p[1]) + 5.5} textAnchor="middle" fontSize={14} fontWeight={800} fill="#0B0F14">
                      {J?.dorsal ?? ""}
                    </text>
                    <title>{J?.nombre}</title>
                  </g>
                );
              })}
              {it.balon && <circle cx={sx(it.balon[0])} cy={sy(it.balon[1])} r={8} fill="#FFD84D" stroke="#0B0F14" strokeWidth={2} />}
            </Cesped>
          </div>
          {/* Controles y línea del partido (cada segundo, del color de su fase; en rojo, las roturas). */}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" aria-label="Atrás 10 s" onClick={() => setN((v) => Math.max(0, v - 10 * doc.hz))} className="rounded-full border border-white/15 p-2 text-white/80 hover:bg-white/10">
              <SkipBack size={16} />
            </button>
            <button type="button" aria-label={juega ? "Pausa" : "Reproducir"} onClick={() => setJuega((v) => !v)} className="rounded-full bg-[#C8A96B] p-2.5 text-[#0B0F14]">
              {juega ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <button type="button" aria-label="Adelante 10 s" onClick={() => setN((v) => Math.min(P.pasos - 1, v + 10 * doc.hz))} className="rounded-full border border-white/15 p-2 text-white/80 hover:bg-white/10">
              <SkipForward size={16} />
            </button>
            <span className="ml-2 font-mono text-lg font-bold tabular-nums">{reloj(it.s)}</span>
            <span className="text-sm text-white/55">{it.fase ? NOMBRE_FASE[FASES[it.fase]] : "balón parado"}</span>
            <span className="ml-auto flex gap-1">
              {[1, 4, 8, 16].map((v) => (
                <button key={v} type="button" onClick={() => setVel(v)} className={`rounded-md border px-2 py-0.5 text-xs ${vel === v ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/55"}`}>
                  ×{v}
                </button>
              ))}
            </span>
          </div>
          <svg viewBox={`0 0 ${P.pasos} 34`} preserveAspectRatio="none" className="block h-9 w-full cursor-pointer rounded-lg bg-white/[0.04]" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setN(Math.round(((e.clientX - r.left) / r.width) * (P.pasos - 1))); }}>
            {Array.from({ length: Math.ceil(P.pasos / doc.hz) }, (_, s) => {
              const f = Number(fases[s * doc.hz] ?? 0);
              return f ? <rect key={s} x={s * doc.hz} y={10} width={doc.hz} height={14} fill={COLOR_FASE[f]} opacity={filtro && filtro !== f ? 0.15 : 0.7} /> : null;
            })}
            {enEsta.map((r, i) => (
              <rect key={`r${i}`} x={(r.desde - P.ini) * doc.hz} y={0} width={Math.max(doc.hz * 2, (r.hasta - r.desde) * doc.hz)} height={7} fill="#FF5A5A" />
            ))}
            <rect x={n - 1} y={0} width={Math.max(3, P.pasos / 400)} height={34} fill="#ffffff" />
          </svg>
          <div className="flex flex-wrap items-center gap-3">
            <VideoOpta evento={{ partido: doc.partido, fecha, parte, segundo: Math.round(it.s) }} etiqueta="▶ Vídeo de Opta en este momento" descripcion={`Réplica, ${reloj(it.s)}`} />
            <span className="text-xs text-white/45">Barra roja: la forma se rompió (3 s o más con el balón en juego). Pincha la línea para saltar.</span>
          </div>
        </div>

        <aside className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {tarjeta("Entre líneas", F?.lineas ?? null, UMBRAL.lineas, "m", OBJETIVO.lineas)}
            {tarjeta("Largo del bloque", F?.longitud ?? null, it.fase === 4 ? UMBRAL.longitud : null, "m", OBJETIVO.longitud)}
            {tarjeta("Basculación", F?.basculacion ?? null, it.fase === 4 || it.fase === 5 ? UMBRAL.basculacion : null, "m", OBJETIVO.basculacion)}
            {tarjeta("Por detrás del balón", F?.detras ?? null, it.fase === 5 ? UMBRAL.detras : null, "", undefined, true)}
            {tarjeta("Ancho", F?.anchura ?? null, null)}
            {tarjeta("Altura defensiva", F?.altura ?? null, null)}
          </div>
          <p className="text-[11px] leading-snug text-white/45">GPS de los nuestros (±4 m) y balón de Opta. Basculación: lo que el centro del bloque se aleja del balón a lo ancho. Sin posiciones del rival.</p>
        </aside>
      </div>

      <FrenteAnteriores doc={doc} actual={roto} partidos={partidos} />

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-white/60">Lo que buscábamos y lo que hicimos, por fase</h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-white/45">
              <tr>
                <th className="py-1.5">Fase</th>
                <th>Tiempo</th>
                <th>Entre líneas (≤ {OBJETIVO.lineas})</th>
                <th>Largo (≤ {OBJETIVO.longitud})</th>
                <th>Ancho</th>
                <th>Altura</th>
                <th>Basculación (≤ {OBJETIVO.basculacion})</th>
              </tr>
            </thead>
            <tbody>
              {resumen.map((r) => {
                /* 13/12/2026 (expertos): el objetivo sólo sin balón (defensa organizada, tras perder, ABP en contra); con balón, en gris y sin objetivo. */
                const sinBalon = r.fase === 4 || r.fase === 5 || r.fase === 6;
                const c = (v: number | null, o?: number) => <td className={`py-1.5 tabular-nums ${o != null && v != null && v > o ? "font-bold text-red-300" : o == null && !sinBalon ? "text-white/50" : "text-white/85"}`}>{v == null ? "·" : `${Math.round(v)} m`}</td>;
                return (
                  <tr key={r.fase} className="border-t border-white/10">
                    <td className="py-1.5">
                      <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_FASE[r.fase] }} />
                      {NOMBRE_FASE[FASES[r.fase]]}
                    </td>
                    <td className="tabular-nums text-white/60">{Math.round(r.segundos / 60)}′</td>
                    {c(r.lineas, sinBalon ? OBJETIVO.lineas : undefined)}
                    {c(r.longitud, r.fase === 4 ? OBJETIVO.longitud : undefined)}
                    {c(r.anchura)}
                    {c(r.altura)}
                    {c(r.basculacion, r.fase === 4 || r.fase === 5 ? OBJETIVO.basculacion : undefined)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-white/45">Medianas, segundo a segundo, con el balón en juego. Los objetivos son de las fases sin balón; en rojo, peor que el objetivo. Con balón, en gris: ahí se busca ocupar entre líneas.</p>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-2 text-sm font-semibold uppercase tracking-[0.14em] text-white/60">{todas ? `La forma se rompe: las ${filtradas.length}, por minuto` : verSin ? "Roturas sin consecuencia (las más graves)" : "Momentos clave: las roturas que el rival castigó"}</h3>
          {(["", "lineas", "longitud", "basculacion", "detras"] as const).map((q) => (
            <button key={q || "todas"} type="button" onClick={() => setTipoRot(q)} className={`rounded-full border px-2.5 py-0.5 text-xs ${tipoRot === q ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/55"}`}>
              {q ? `${nombreRotura({ que: q } as Rotura)} (${rots.filter((r) => r.que === q).length})` : "Todas"}
            </button>
          ))}
          <span className="ml-auto flex flex-wrap gap-1.5">
            <button type="button" onClick={() => { setTodas(false); setVerSin(false); }} className={`rounded-full border px-2.5 py-0.5 text-xs ${!todas && !verSin ? "border-[#C8A96B] text-[#C8A96B]" : "border-white/15 text-white/70 hover:bg-white/10"}`}>
              Castigadas ({castigadas.length})
            </button>
            <button type="button" onClick={() => { setTodas(false); setVerSin(true); }} className={`rounded-full border px-2.5 py-0.5 text-xs ${!todas && verSin ? "border-[#C8A96B] text-[#C8A96B]" : "border-white/15 text-white/70 hover:bg-white/10"}`}>
              Sin consecuencia ({sinCons.length})
            </button>
            <button type="button" onClick={() => setTodas(true)} className={`rounded-full border px-2.5 py-0.5 text-xs ${todas ? "border-[#C8A96B] text-[#C8A96B]" : "border-white/15 text-white/70 hover:bg-white/10"}`}>
              Todas, por minuto ({filtradas.length})
            </button>
          </span>
        </div>
        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {lista.slice(0, 60).map((r, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 px-3 py-2" style={{ borderLeft: `3px solid ${NIVEL_COLOR[de(r).cas.nivel]}` }}>
              <span className="font-mono text-sm font-bold tabular-nums">{Math.floor(r.desde / 60) + 1}′</span>
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR_FASE[r.fase] }} />
              <span className="text-sm text-white/85">
                {nombreRotura(r)}: {r.que === "detras" ? `${r.peor} de 10 por detrás a los 5 s` : `${Math.round(r.peor)} m · ${Math.max(1, Math.round(r.hasta - r.desde))} s`}{r.lado !== "centro" ? ` · balón ${r.lado === "izquierda" ? "a la izquierda" : "a la derecha"}` : ""}
              </span>
              <span className="basis-full text-[13px] leading-snug">
                {de(r).cas.nivel > 0 ? (
                  <b style={{ color: NIVEL_COLOR[de(r).cas.nivel] }}>→ Lo castigan: {de(r).cas.texto}.</b>
                ) : (
                  <span className="text-white/45">Sin consecuencia.</span>
                )}
                {de(r).resp ? <span className="text-white/75"> Abre la forma: {quien(de(r).resp!)}.</span> : null}
                <span className="text-white/40"> · gravedad {de(r).grav}</span>
              </span>
              <span className="ml-auto flex items-center gap-2">
                <button type="button" onClick={() => ve(r)} className="rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-white/80 hover:bg-white/10">
                  Ver en 2D
                </button>
                <VideoOpta evento={{ partido: doc.partido, fecha, parte: r.parte, segundo: Math.round(r.desde) }} etiqueta="▶ Vídeo" descripcion={`${nombreRotura(r)}, ${Math.floor(r.desde / 60) + 1}′`} />
              </span>
            </li>
          ))}
        </ul>
        {todas && lista.length > 60 && <p className="mt-2 text-xs text-white/45">Se ven las 60 primeras; filtra por tipo para el resto.</p>}
        {quienes.length > 0 && (
          <p className="mt-3 text-sm text-white/85">
            <b className="text-white">Quién abre la forma</b> <span className="text-white/50">(en las castigadas)</span>:{" "}
            {quienes.slice(0, 8).map(([k, c], j) => (
              <span key={k}>
                {j ? " · " : ""}
                {nombreCorto(k)} ×{c}
              </span>
            ))}
          </p>
        )}
        <p className="mt-2 text-xs text-white/45">
          Castigo: lo que hace el rival (Opta) desde que se rompe hasta 8 s después de cerrarse: marca, remata, toca en nuestra área, llega a nuestro último tercio o recibe entre nuestras líneas. Abre la forma: con el GPS del peor instante, el que más se separa de su línea (sólo si son 6 m o más, por el margen del GPS). Gravedad de 0 a 100 dentro de su tipo: cuánto pasa del umbral y cuánto dura. Las del mismo tipo a menos de 5 s cuentan como una.
        </p>
      </section>
    </div>
  );
}

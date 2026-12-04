"use client";

/*
| LA ESTRUCTURA DEL EQUIPO (04/12/2026). Petición del analista: «distancias
| entre líneas con balón diferenciando la altura de la base y los cuadrados (los
| que aparecen en la mediapunta), por ubicaciones en el juego y no por la
| etiqueta del puesto; sin balón, según defienda en bloque bajo, medio o alto.
| Para la sala y para "Cómo juega" el rival, perfectos, completos y más top».
|
| Lo calcula lib/sala/estructura.ts; aquí sólo se pinta, igual en las dos:
|   · Con balón: el campo con la BASE (franja dorada, de 2, 3 o 4), la zona
|     ENTRE LÍNEAS del rival iluminada con cada recepción, la PUNTA y las
|     flechas de distancia; las cifras clave y la frase.
|   · Sin balón: tres campos en paralelo —presión alta, bloque medio, bloque
|     bajo— con lo que juega el rival en cada tercio, las tres líneas a su
|     altura, las distancias y la franja del equipo entero.
| Nombres: Destacados · Todos · Ninguno (como el resto de gráficos).
*/

import { useEffect, useMemo, useState } from "react";

import { Segmented } from "@/components/abp/ui";
import { BLOQUES, NOMBRE_BLOQUE, leeCon, leeSin, type Bloque, type Estructura, type LineaUb } from "@/lib/sala/estructura";

const L = 105;
const A = 68;
const ORO = "#C8A96B";
const ENTRE = "#8E7CF0";
const COLOR_LINEA: Record<LineaUb, string> = { atras: "#4F8FE8", medio: "#2EC4B6", arriba: "#E5484D" };
const NOMBRE_LINEA: Record<LineaUb, string> = { atras: "Atrás", medio: "Medio", arriba: "Arriba" };
const COLOR_BLOQUE: Record<Bloque, string> = { alto: "#E5484D", medio: ORO, bajo: "#4F8FE8" };
const m = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v)} m`);
const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)} %`);
const corto = (n: string) => {
  const p = String(n ?? "").trim().split(/\s+/);
  return p.length > 1 ? p[p.length - 1] : p[0] ?? "";
};

/** Un campo horizontal en metros (su portería a la izquierda), oscuro en los dos temas. */
function Campo({ children, alto = 340, etiqueta }: { children: React.ReactNode; alto?: number; etiqueta: string }) {
  const k = alto / A;
  const W = L * k;
  const linea = { stroke: "rgba(255,255,255,0.3)", strokeWidth: 1.4, fill: "none" };
  return (
    <svg viewBox={`-8 ${-12 * k} ${W + 16} ${alto + 20 * k}`} className="block w-full" role="img" aria-label={etiqueta}>
      <defs>
        <linearGradient id="est-cesped" x1="0" x2="1">
          <stop offset="0" stopColor="#0C3524" />
          <stop offset="1" stopColor="#0A2B1F" />
        </linearGradient>
        <filter id="est-luz" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect x={-8} y={-8} width={W + 16} height={alto + 16} rx={12} fill="#07211A" />
      <rect x={0} y={0} width={W} height={alto} fill="url(#est-cesped)" />
      {Array.from({ length: 10 }, (_, i) => (i % 2 ? <rect key={i} x={(i * W) / 10} y={0} width={W / 10} height={alto} fill="rgba(255,255,255,0.025)" /> : null))}
      <rect x={0} y={0} width={W} height={alto} {...linea} />
      <line x1={W / 2} x2={W / 2} y1={0} y2={alto} {...linea} />
      <circle cx={W / 2} cy={alto / 2} r={9.15 * k} {...linea} />
      <rect x={0} y={alto / 2 - 20.16 * k} width={16.5 * k} height={40.32 * k} {...linea} />
      <rect x={W - 16.5 * k} y={alto / 2 - 20.16 * k} width={16.5 * k} height={40.32 * k} {...linea} />
      <g transform={`scale(${k})`}>{children}</g>
    </svg>
  );
}

/** Una flecha de distancia (metros) por encima del campo. */
function Distancia({ x1, x2, y, texto, color }: { x1: number; x2: number; y: number; texto: string; color: string }) {
  return (
    <g>
      <line x1={x1} x2={x2} y1={y} y2={y} stroke={color} strokeWidth={0.5} markerStart="url(#est-punta)" />
      <line x1={x1} x2={x1} y1={y - 1.6} y2={y + 1.6} stroke={color} strokeWidth={0.5} />
      <line x1={x2} x2={x2} y1={y - 1.6} y2={y + 1.6} stroke={color} strokeWidth={0.5} />
      <rect x={(x1 + x2) / 2 - 6} y={y - 2.6} width={12} height={5.2} rx={2.6} fill="#07211A" stroke={color} strokeWidth={0.35} />
      <text x={(x1 + x2) / 2} y={y + 1.4} textAnchor="middle" fontSize={3.3} fontWeight={700} fill="#fff">
        {texto}
      </text>
    </g>
  );
}

type Nombres = "destacados" | "todos" | "ninguno";

export function EstructuraEquipo({ e, nombre, nosotros = false, contra }: { e: Estructura; nombre: string; nosotros?: boolean; contra?: { nombre: string; e: Estructura } | null }) {
  const [fase, setFase] = useState<"con" | "sin">("con");
  const [nombres, setNombres] = useState<Nombres>("destacados");
  const con = useMemo(() => leeCon(e), [e]);
  const sin = useMemo(() => leeSin(e), [e]);
  const conRef = useMemo(() => (contra ? leeCon(contra.e) : null), [contra]);
  const sinRef = useMemo(() => (contra ? leeSin(contra.e) : null), [contra]);
  const nombreDe = (id: string) => corto(e.nombres?.[id] ?? "");
  const varios = e.partidos > 1;
  /* Pantalla completa (04/12/2026, el analista): todo a la vista sin bajar; también en el móvil (no usa la API de pantalla completa, que el iPhone no deja). */
  const [grande, setGrande] = useState(false);
  useEffect(() => {
    if (!grande) return;
    const tecla = (ev: KeyboardEvent) => ev.key === "Escape" && setGrande(false);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [grande]);

  return (
    <div className={grande ? "fixed inset-0 z-50 space-y-3 overflow-auto bg-[#0B0F14] p-3 sm:p-5" : "space-y-3"} role={grande ? "dialog" : undefined} aria-label={grande ? `Estructura de ${nombre}` : undefined}>
      {grande && <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Estructura · {nombre}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          ariaLabel="Fase"
          value={fase}
          onChange={setFase}
          options={[
            { key: "con", label: "Con balón" },
            { key: "sin", label: "Sin balón" },
          ]}
        />
        <button type="button" onClick={() => setGrande((g) => !g)} className="order-last inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs text-white/85 hover:bg-white/[0.06] sm:order-none">
          {grande ? "✕ Cerrar" : "⛶ Pantalla completa"}
        </button>
        {fase === "con" && (
          <span className="ml-auto">
            <Segmented
              ariaLabel="Nombres"
              value={nombres}
              onChange={setNombres}
              options={[
                { key: "destacados", label: "Destacados" },
                { key: "todos", label: "Todos" },
                { key: "ninguno", label: "Ninguno" },
              ]}
            />
          </span>
        )}
      </div>
      {fase === "con" ? <ConBalon e={e} c={con} ref_={conRef} nombreRef={contra?.nombre} nombre={nombre} nosotros={nosotros} nombreDe={nombreDe} nombres={nombres} varios={varios} grande={grande} /> : <SinBalon s={sin} ref_={sinRef} nombreRef={contra?.nombre} nombre={nombre} nosotros={nosotros} varios={varios} partidos={e.partidos} />}
    </div>
  );
}

function Cifra({ t, v, sub, color }: { t: string; v: string; sub?: string; color?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
      <p className="text-[11px] uppercase tracking-[0.12em] text-white/50">{t}</p>
      <p className="font-['Barlow_Condensed_Club',sans-serif] text-2xl font-semibold leading-tight tabular-nums" style={color ? { color } : undefined}>
        {v}
      </p>
      {sub && <p className="text-[11px] leading-snug text-white/50">{sub}</p>}
    </div>
  );
}

function ConBalon({ e, c, ref_, nombreRef, nombre, nosotros, nombreDe, nombres, varios, grande }: { e: Estructura; c: ReturnType<typeof leeCon>; ref_: ReturnType<typeof leeCon> | null; nombreRef?: string; nombre: string; nosotros: boolean; nombreDe: (id: string) => string; nombres: Nombres; varios: boolean; grande: boolean }) {
  const top = c.quien.slice(0, 3);
  const sujeto = nosotros ? "Salimos" : `${nombre} sale`;
  const frase =
    c.base == null
      ? null
      : `${sujeto} de ${c.nBase ?? "?"} a ${m(c.base)} de ${nosotros ? "nuestra" : "su"} portería${c.anchoBase != null ? `, abiertos ${m(c.anchoBase)}` : ""}. ` +
        (c.recepciones
          ? `Entre líneas ${nosotros ? "recibimos" : "recibe"} ${c.porPartido.toLocaleString("es-ES")} ${varios ? "balones por partido" : "balones"} (${pct(c.parte)} de lo que ${nosotros ? "recibimos" : "recibe"} en campo rival)${top.length ? `, sobre todo ${top.map((q) => `${nombreDe(q.id)} (${q.n})`).join(", ")}` : ""}. `
          : "Casi no recibe entre líneas. ") +
        (c.baseEntre != null ? `De la base a esa zona hay ${m(c.baseEntre)}${c.largo != null ? `; de la base a la punta, ${m(c.largo)}` : ""}.` : "");
  const destacadosIds = new Set([...e.jugadores.filter((j) => j.base).map((j) => j.id), ...top.map((q) => q.id)]);
  /* Sin bajar (04/12/2026): en pantallas anchas, la frase y las cifras a la izquierda y el campo a la derecha, con su alto tope a la pantalla. */
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(260px,330px)_minmax(0,1fr)] lg:items-start">
      <div className="space-y-2">
      {frase && <p className="text-sm leading-relaxed text-white/85">{frase}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
        <Cifra t="Altura de la base" v={m(c.base)} sub={ref_?.base != null && nombreRef ? `${nombreRef}: ${m(ref_.base)}` : "desde su portería"} color={ORO} />
        <Cifra t="En la base" v={c.nBase != null ? `Salida de ${c.nBase}` : "—"} sub={c.anchoBase != null ? `${m(c.anchoBase)} de ancho` : undefined} />
        <Cifra t="Entre líneas" v={c.recepciones ? `${c.porPartido.toLocaleString("es-ES")}` : "0"} sub={`recepciones${varios ? " por partido" : ""} · ${pct(c.parte)} de las de campo rival`} color={ENTRE} />
        <Cifra t="Base → entre líneas" v={m(c.baseEntre)} sub={ref_?.baseEntre != null && nombreRef ? `${nombreRef}: ${m(ref_.baseEntre)}` : "lo que tiene que saltar el pase"} />
        <Cifra t="Entre líneas → punta" v={m(c.entrePunta)} />
        <Cifra t="Base → punta" v={m(c.largo)} sub={ref_?.largo != null && nombreRef ? `${nombreRef}: ${m(ref_.largo)}` : "largo del equipo"} />
      </div>
      </div>
      <div className="min-w-0 space-y-2">
      <div className={`mx-auto overflow-hidden rounded-2xl ${grande ? "max-w-[calc((100vh-150px)*1.45)]" : "max-w-[calc((100vh-260px)*1.45)]"}`}>
        <Campo etiqueta="Estructura con balón: base, entre líneas y punta">
          <defs>
            <marker id="est-punta" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto">
              <path d="M0,0 L4,2 L0,4 Z" fill="#fff" />
            </marker>
          </defs>
          {/* La zona entre líneas del rival (pasillo central). */}
          <rect x={c.zona[0]} y={A - 54} width={c.zona[1] - c.zona[0]} height={40} fill={ENTRE} fillOpacity={0.16} stroke={ENTRE} strokeOpacity={0.7} strokeWidth={0.4} strokeDasharray="1.5 1" rx={1.5} />
          <text x={(c.zona[0] + c.zona[1]) / 2} y={A - 14 + 3.4} textAnchor="middle" fontSize={2.6} fontWeight={700} fill={ENTRE} letterSpacing={0.3}>
            ENTRE LÍNEAS DEL RIVAL
          </text>
          {e.con.entre.slice(0, 260).map((r, i) => (
            <circle key={i} cx={r[0]} cy={A - r[1]} r={0.75} fill={ENTRE} opacity={0.75} />
          ))}
          {/* La base. */}
          {c.base != null && (
            <>
              <rect x={c.base - 2.5} y={0} width={5} height={A} fill={ORO} fillOpacity={0.16} />
              <line x1={c.base} x2={c.base} y1={0} y2={A} stroke={ORO} strokeWidth={2.4} strokeOpacity={0.25} />
              <line x1={c.base} x2={c.base} y1={0} y2={A} stroke={ORO} strokeWidth={0.7} />
              <text x={c.base} y={A + 4.2} textAnchor="middle" fontSize={2.8} fontWeight={700} fill={ORO}>
                BASE · {m(c.base)}
              </text>
            </>
          )}
          {c.punta != null && (
            <>
              <line x1={c.punta} x2={c.punta} y1={0} y2={A} stroke="#E5484D" strokeWidth={0.5} strokeDasharray="2 1.2" />
              <text x={c.punta} y={A + 4.2} textAnchor="middle" fontSize={2.8} fontWeight={700} fill="#E5484D">
                PUNTA · {m(c.punta)}
              </text>
            </>
          )}
          {/* Las distancias, arriba. */}
          {c.base != null && c.entreX != null && <Distancia x1={c.base} x2={c.entreX} y={-6} texto={m(c.baseEntre)} color={ORO} />}
          {c.entreX != null && c.punta != null && c.punta > c.entreX && <Distancia x1={c.entreX} x2={c.punta} y={-6} texto={m(c.entrePunta)} color="#E5484D" />}
          {/* Los jugadores (del último partido) en su sitio con balón, del color de su línea por ubicación. */}
          {e.jugadores.map((j) => {
            const dest = destacadosIds.has(j.id);
            const rot = nombres === "todos" || (nombres === "destacados" && dest);
            return (
              <g key={j.id}>
                <circle cx={j.x} cy={A - j.y} r={j.base ? 1.9 : j.entre >= 2 ? 1.7 : 1.3} fill={j.base ? ORO : j.entre >= 2 ? ENTRE : COLOR_LINEA[j.linea]} stroke="#fff" strokeWidth={dest ? 0.4 : 0.15} />
                {rot && (
                  <text x={j.x} y={A - j.y - 2.4} textAnchor="middle" fontSize={2.5} fontWeight={600} fill="#fff" stroke="#07211A" strokeWidth={0.6} paintOrder="stroke">
                    {nombreDe(j.id)}
                  </text>
                )}
              </g>
            );
          })}
          <text x={1} y={A + 4.2} fontSize={2.4} fill="rgba(255,255,255,0.5)">
            ← su portería
          </text>
        </Campo>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/60">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: ORO }} /> base de la salida</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: ENTRE }} /> entre líneas (puntos pequeños: cada recepción)</span>
        {(["atras", "medio", "arriba"] as LineaUb[]).map((l) => (
          <span key={l} className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_LINEA[l] }} /> {NOMBRE_LINEA[l].toLowerCase()} (por dónde juega)</span>
        ))}
      </div>
      </div>
    </div>
  );
}

function SinBalon({ s, ref_, nombreRef, nombre, nosotros, varios, partidos }: { s: ReturnType<typeof leeSin>; ref_: ReturnType<typeof leeSin> | null; nombreRef?: string; nombre: string; nosotros: boolean; varios: boolean; partidos: number }) {
  const principal = [...s.bloques].sort((a, b) => (b.parteTiempo ?? b.parte) - (a.parteTiempo ?? a.parte))[0];
  const alto = s.bloques.find((b) => b.bloque === "alto");
  const sujeto = nosotros ? "Defendemos" : `${nombre} defiende`;
  const frase = principal
    ? `${sujeto} sobre todo en ${NOMBRE_BLOQUE[principal.bloque].toLowerCase()} (${principal.minutos != null ? `${principal.minutos.toLocaleString("es-ES")} minutos ${varios ? "por partido" : "en el partido"}, el ${pct(principal.parteTiempo)} del tiempo sin balón, ${principal.duracion ?? "?"} s cada vez` : `el rival juega ahí el ${pct(principal.parte)} del tiempo`})${principal.atras != null && principal.medio != null && principal.arriba != null ? `: sus líneas intervienen a ${m(principal.atras)}, ${m(principal.medio)} y ${m(principal.arriba)} de su portería` : ""}${principal.largoEquipo != null ? `, con el equipo en ${m(principal.largoEquipo)}` : ""}.` +
      (alto && alto.bloque !== principal.bloque && alto.largoEquipo != null ? ` Cuando presiona arriba se estira a ${m(alto.largoEquipo)}.` : "")
    : null;
  return (
    <div className="space-y-3">
      {frase && <p className="text-sm leading-relaxed text-white/85">{frase}</p>}
      <div className="grid gap-3 lg:grid-cols-3">
        {BLOQUES.map((b) => {
          const d = s.bloques.find((x) => x.bloque === b)!;
          const r = ref_?.bloques.find((x) => x.bloque === b);
          const col = COLOR_BLOQUE[b];
          const lineas: [LineaUb, number | null][] = [
            ["atras", d.atras],
            ["medio", d.medio],
            ["arriba", d.arriba],
          ];
          return (
            <div key={b} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-3">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: col }}>
                  {NOMBRE_BLOQUE[b]}
                </p>
                <p className="text-xs text-white/60">
                  <b className="text-base text-white tabular-nums">{pct(d.parteTiempo ?? d.parte)}</b> del tiempo
                </p>
              </div>
              {/* El tiempo en ese bloque (04/12/2026, el analista): minutos, veces y cuánto dura cada una. */}
              {d.minutos != null && (
                <div className="mb-2 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/20 px-2 py-1.5 text-center">
                  <div>
                    <p className="font-['Barlow_Condensed_Club',sans-serif] text-xl font-semibold leading-none tabular-nums" style={{ color: col }}>
                      {d.minutos.toLocaleString("es-ES")}′
                    </p>
                    <p className="text-[11px] text-white/50">{varios ? "por partido" : "en el partido"}</p>
                  </div>
                  <div>
                    <p className="font-['Barlow_Condensed_Club',sans-serif] text-xl font-semibold leading-none text-white tabular-nums">{d.veces != null ? Math.round(d.veces) : "—"}</p>
                    <p className="text-[11px] text-white/50">veces</p>
                  </div>
                  <div>
                    <p className="font-['Barlow_Condensed_Club',sans-serif] text-xl font-semibold leading-none text-white tabular-nums">{d.duracion != null ? `${d.duracion} s` : "—"}</p>
                    <p className="text-[11px] text-white/50">cada vez</p>
                  </div>
                </div>
              )}
              <Campo alto={200} etiqueta={`${NOMBRE_BLOQUE[b]}: líneas sin balón`}>
                {/* La franja del equipo entero (p20-p80) en ese bloque. */}
                {d.altura != null && d.largoEquipo != null && <rect x={Math.max(0, d.altura - d.largoEquipo / 2)} y={0} width={d.largoEquipo} height={A} fill={col} fillOpacity={0.12} />}
                {lineas.map(([l, x]) =>
                  x == null ? null : (
                    <g key={l}>
                      <line x1={x} x2={x} y1={3} y2={A - 3} stroke={COLOR_LINEA[l]} strokeWidth={4} strokeOpacity={0.22} strokeLinecap="round" />
                      <line x1={x} x2={x} y1={3} y2={A - 3} stroke={COLOR_LINEA[l]} strokeWidth={1.4} strokeLinecap="round" />
                      <circle cx={x} cy={A / 2} r={2.4} fill={COLOR_LINEA[l]} stroke="#fff" strokeWidth={0.4} />
                    </g>
                  ),
                )}
              </Campo>
              <div className="mt-2 flex justify-center gap-3 text-xs">
                {lineas.map(([l, x]) => (
                  <span key={l} className="inline-flex items-center gap-1 tabular-nums" style={{ color: COLOR_LINEA[l] }}>
                    <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: COLOR_LINEA[l] }} />
                    {NOMBRE_LINEA[l]} {m(x)}
                  </span>
                ))}
              </div>
              <dl className="mt-1.5 grid grid-cols-3 gap-1 text-center text-xs">
                <div>
                  <dt className="text-white/45">Atrás–medio</dt>
                  <dd className="font-semibold tabular-nums text-white">{m(d.atrasMedio)}</dd>
                </div>
                <div>
                  <dt className="text-white/45">Medio–arriba</dt>
                  <dd className="font-semibold tabular-nums text-white">{m(d.medioArriba)}</dd>
                </div>
                <div>
                  <dt className="text-white/45">Largo del equipo</dt>
                  <dd className="font-semibold tabular-nums text-white">{m(d.largoEquipo ?? d.largo)}</dd>
                </div>
              </dl>
              {r && nombreRef && (r.largoEquipo ?? r.largo) != null && <p className="mt-1 text-center text-[11px] text-white/45">{nombreRef}: {m(r.largoEquipo ?? r.largo)} de largo</p>}
              {d.acciones < 12 && <p className="mt-1 text-center text-[11px] text-[#D95F02]">Pocas acciones aquí ({d.acciones}): tendencia</p>}
            </div>
          );
        })}
      </div>
      <p className="text-[11px] leading-5 text-white/50">
        Tiempo: cada intervalo entre dos acciones seguidas del rival (misma posesión: sin cortes de más de 10 s ni balón nuestro) suma al bloque del tercio donde estaba el balón, más 2 s al final de cada posesión; «cada vez» es la mediana de los tramos seguidos en un bloque (un paso de menos de 3 s por otro tercio no corta). Es tiempo con el balón en juego, sin las paradas. Sin tracking: las líneas son dónde intervienen sus jugadores (entradas, recuperaciones, intercepciones, despejes) según dónde tenía el balón el rival: en su primer tercio, presión alta; en el central, bloque medio; en el nuestro, bloque bajo. Cada jugador va a su línea por dónde juega
        (no por su puesto). La franja, donde pasan 6 de cada 10 acciones del equipo entero.{varios ? ` ${partidos} partidos juntos.` : " Un partido: tendencia."}
      </p>
    </div>
  );
}

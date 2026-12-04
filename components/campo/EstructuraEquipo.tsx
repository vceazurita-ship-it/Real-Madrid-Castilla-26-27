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
  /* La píldora siempre dentro del campo (revisión 04/12: en el móvil se montaba sobre el borde). */
  const cx = Math.min(L - 7, Math.max(7, (x1 + x2) / 2));
  return (
    <g>
      <line x1={x1} x2={x2} y1={y} y2={y} stroke={color} strokeWidth={0.5} markerStart="url(#est-punta)" />
      <line x1={x1} x2={x1} y1={y - 1.6} y2={y + 1.6} stroke={color} strokeWidth={0.5} />
      <line x1={x2} x2={x2} y1={y - 1.6} y2={y + 1.6} stroke={color} strokeWidth={0.5} />
      <rect x={cx - 6} y={y - 2.6} width={12} height={5.2} rx={2.6} fill="#07211A" stroke={color} strokeWidth={0.35} />
      <text x={cx} y={y + 1.4} textAnchor="middle" fontSize={3.3} fontWeight={700} fill="#fff">
        {texto}
      </text>
    </g>
  );
}

type Nombres = "destacados" | "todos" | "ninguno";

type Caja = { x0: number; x1: number; y0: number; y1: number };
const choca = (a: Caja, b: Caja) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
/** Rótulos que no se pisan (revisión 04/12, los tres jueces: «Martos y Keita tapados»): arriba del punto, y si choca, abajo o más lejos. */
function colocaRotulos<T extends { x: number; y: number; texto: string }>(items: T[], ocupado: Caja[] = []): (T & { ty: number })[] {
  const puestos = [...ocupado];
  return items.map((it) => {
    const w = it.texto.length * 1.35 + 1;
    for (const d of [-2.4, 4.6, -5.4, 7.6, -8.4]) {
      const ty = it.y + d;
      const caja = { x0: it.x - w / 2, x1: it.x + w / 2, y0: ty - 2.3, y1: ty + 0.6 };
      if (ty < 2.5 || ty > A - 0.5) continue;
      if (!puestos.some((b) => choca(b, caja))) {
        puestos.push(caja);
        return { ...it, ty };
      }
    }
    return { ...it, ty: it.y - 2.4 };
  });
}

export function EstructuraEquipo({ e, nombre, nosotros = false, contra, centrales }: { e: Estructura; nombre: string; nosotros?: boolean; contra?: { nombre: string; e: Estructura } | null; /** La altura de los centrales solos del bloque de líneas, para explicar por qué la base no es la misma cifra. */ centrales?: number | null }) {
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
      {fase === "con" ? <ConBalon e={e} c={con} ref_={conRef} nombreRef={contra?.nombre} nombre={nombre} nosotros={nosotros} nombreDe={nombreDe} nombres={nombres} varios={varios} grande={grande} centrales={centrales ?? null} /> : <SinBalon s={sin} ref_={sinRef} nombreRef={contra?.nombre} nombre={nombre} nosotros={nosotros} varios={varios} partidos={e.partidos} />}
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

function ConBalon({ e, c, ref_, nombreRef, nombre, nosotros, nombreDe, nombres, varios, grande, centrales }: { e: Estructura; c: ReturnType<typeof leeCon>; ref_: ReturnType<typeof leeCon> | null; nombreRef?: string; nombre: string; nosotros: boolean; nombreDe: (id: string) => string; nombres: Nombres; varios: boolean; grande: boolean; centrales: number | null }) {
  const top = c.quien.slice(0, 3);
  const sujeto = nosotros ? "Salimos" : `${nombre} sale`;
  const frase =
    c.base == null
      ? null
      : `${sujeto}${c.nBase != null ? ` de ${c.nBase}` : ""} a ${m(c.base)} de ${nosotros ? "nuestra" : "su"} portería${c.anchoBase != null ? `, abiertos ${m(c.anchoBase)}` : ""}. ` +
        (c.recepciones
          ? `Entre líneas ${nosotros ? "recibimos" : "recibe"} ${c.porPartido.toLocaleString("es-ES")} ${varios ? "balones por partido" : "balones"} (${pct(c.parte)} de lo que ${nosotros ? "recibimos" : "recibe"} en campo rival)${top.length ? `, sobre todo ${top.map((q) => `${nombreDe(q.id)} (${q.n})`).join(", ")}` : ""}. `
          : "Casi no recibe entre líneas. ") +
        (c.baseEntre != null ? `De la base a esa zona hay ${m(c.baseEntre)}${c.largo != null ? `; de la base a la punta, ${m(c.largo)}` : ""}.` : "");
  const destacadosIds = new Set([...e.jugadores.filter((j) => j.base).map((j) => j.id), ...top.map((q) => q.id)]);
  const pintadosBase = e.jugadores.filter((j) => j.base).length;
  /* Lo que no tiene dato no sale (revisión 04/12: «Entre líneas → punta —»). */
  const cifras: { t: string; v: number | string | null; sub?: string; color?: string }[] = [
    { t: "Altura de la base", v: c.base != null ? m(c.base) : null, sub: [ref_?.base != null && nombreRef ? `${nombreRef}: ${m(ref_.base)}` : "desde su portería", centrales != null ? `centrales solos: ${m(centrales)}` : null].filter(Boolean).join(" · "), color: ORO },
    { t: "En la base", v: c.nBase != null ? `Salida de ${c.nBase}` : null, sub: [c.anchoBase != null ? `${m(c.anchoBase)} de ancho` : null, varios && pintadosBase && pintadosBase !== c.nBase ? `media de ${e.partidos}; en el campo, el último (${pintadosBase})` : null].filter(Boolean).join(" · ") || undefined },
    { t: "Entre líneas", v: c.recepciones ? `${c.porPartido.toLocaleString("es-ES")}` : "0", sub: `recepciones${varios ? " por partido" : ""}${c.parte != null ? ` · ${pct(c.parte)} de las de campo rival` : ""}`, color: ENTRE },
    { t: "Base → entre líneas", v: c.baseEntre != null ? m(c.baseEntre) : null, sub: ref_?.baseEntre != null && nombreRef ? `${nombreRef}: ${m(ref_.baseEntre)}` : "lo que tiene que saltar el pase" },
    { t: "Entre líneas → punta", v: c.entrePunta != null ? m(c.entrePunta) : null, sub: ref_?.entrePunta != null && nombreRef ? `${nombreRef}: ${m(ref_.entrePunta)}` : "hasta su delantera" },
    { t: "Base → punta", v: c.largo != null ? m(c.largo) : null, sub: ref_?.largo != null && nombreRef ? `${nombreRef}: ${m(ref_.largo)}` : "largo del equipo" },
  ];
  /* Para el plan (revisión 04/12, juez de fútbol: «Estructura tiene que acabar en una orden atada al dato»): sólo del rival. */
  /* Con un solo partido no se da una orden (revisión 04/12, comunicación): se marca como tendencia. */
  const plan = nosotros || !varios
    ? null
    : [
        c.nBase != null && c.base != null ? `Su salida es de ${c.nBase} a ${m(c.base)}: presionarla con ${c.nBase} para igualar o con ${Math.max(1, c.nBase - 1)} cerrando el pase interior.` : null,
        top[0] && c.recepciones >= 3 ? `Recibe ${c.porPartido.toLocaleString("es-ES")} ${varios ? "por partido" : "balones"} entre líneas, sobre todo ${nombreDe(top[0].id)} (${top[0].n}): nuestro pivote no pierde su espalda.` : null,
      ].filter(Boolean).join(" ");
  const zonaRot = { x0: (c.zona[0] + c.zona[1]) / 2 - 22, x1: (c.zona[0] + c.zona[1]) / 2 + 22, y0: A - 54 - 0.5, y1: A - 54 + 4.2 };
  const rotulos = colocaRotulos(
    [...e.jugadores]
      .filter((j) => nombres === "todos" || (nombres === "destacados" && destacadosIds.has(j.id)))
      .sort((a, b) => Number(destacadosIds.has(b.id)) - Number(destacadosIds.has(a.id)) || b.n - a.n)
      .map((j) => ({ id: j.id, x: j.x, y: A - j.y, texto: nombreDe(j.id) })),
    [zonaRot],
  );
  /* Sin bajar (04/12/2026): en pantallas anchas, la frase y las cifras a la izquierda y el campo a la derecha, con su alto tope a la pantalla. */
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(260px,330px)_minmax(0,1fr)] lg:items-start">
      <div className="space-y-2">
      {frase && <p className="text-sm leading-relaxed text-white/85">{frase}</p>}
      {!varios && <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D95F02]">Un partido: tendencia</p>}
      {plan && (
        <p className="rounded-xl border border-[#C8A96B]/35 bg-[#C8A96B]/10 px-3 py-2 text-sm leading-relaxed text-white/90">
          <b className="text-[#C8A96B]">Para el plan · </b>
          {plan}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2">
        {cifras
          .filter((x) => x.v != null)
          .map((x) => (
            <Cifra key={x.t} t={x.t} v={String(x.v)} sub={x.sub} color={x.color} />
          ))}
      </div>
      <p className="text-[11px] leading-snug text-white/50">
        La base son los {c.nBase ?? 2}-{(c.nBase ?? 2) + 1} más retrasados cuando {nosotros ? "tenemos" : "tiene"} el balón (los de atrás y el medio que baja a su altura), por eso no es la misma cifra que la altura de los centrales solos del bloque de líneas.
      </p>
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
          {e.con.entre.slice(0, 260).map((r, i) => (
            <circle key={i} cx={r[0]} cy={A - r[1]} r={0.75} fill={ENTRE} opacity={0.75} />
          ))}
          {/* El rótulo de la zona, encima de los puntos y con fondo propio (revisión 04/12). */}
          <rect x={zonaRot.x0} y={zonaRot.y0} width={zonaRot.x1 - zonaRot.x0} height={zonaRot.y1 - zonaRot.y0} rx={1.6} fill="#07211A" fillOpacity={0.85} />
          <text x={(c.zona[0] + c.zona[1]) / 2} y={A - 54 + 2.9} textAnchor="middle" fontSize={2.5} fontWeight={700} fill="#B9ADF7" letterSpacing={0.3}>
            ENTRE LÍNEAS DEL RIVAL
          </text>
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
          {e.jugadores.map((j) => (
            <circle key={j.id} cx={j.x} cy={A - j.y} r={j.base ? 1.9 : j.entre >= 2 ? 1.7 : 1.3} fill={j.base ? ORO : j.entre >= 2 ? ENTRE : COLOR_LINEA[j.linea]} stroke="#fff" strokeWidth={destacadosIds.has(j.id) ? 0.4 : 0.15} />
          ))}
          {rotulos.map((r) => (
            <g key={`r-${r.id}`}>
              {Math.abs(r.ty - r.y) > 3 && <line x1={r.x} x2={r.x} y1={r.y} y2={r.ty + (r.ty > r.y ? -2.2 : 0.4)} stroke="rgba(255,255,255,0.45)" strokeWidth={0.2} />}
              <text x={r.x} y={r.ty} textAnchor="middle" fontSize={2.5} fontWeight={600} fill="#fff" stroke="#07211A" strokeWidth={0.7} paintOrder="stroke">
                {r.texto}
              </text>
            </g>
          ))}
          <text x={1} y={A + 4.2} fontSize={2.4} fill="rgba(255,255,255,0.5)">
            ← su portería
          </text>
        </Campo>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/60">
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: ORO }} /> base de la salida{varios ? " (jugadores: su último partido)" : ""}</span>
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: ENTRE }} /> entre líneas: de su línea de medios a su defensa (puntos pequeños: cada recepción)</span>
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
    ? `${sujeto} sobre todo en ${NOMBRE_BLOQUE[principal.bloque].toLowerCase()} (${principal.minutos != null ? `${principal.minutos.toLocaleString("es-ES")} minutos ${varios ? "por partido" : "en el partido"}, el ${pct(principal.parteTiempo)} del tiempo sin balón${principal.duracion != null ? `, ${principal.duracion} s cada vez` : ""}` : `el rival juega ahí el ${pct(principal.parte)} del tiempo`})${principal.atras != null && principal.medio != null && principal.arriba != null ? `: sus líneas intervienen a ${m(principal.atras)}, ${m(principal.medio)} y ${m(principal.arriba)} de su portería` : ""}${principal.largoEquipo != null ? `; 6 de cada 10 acciones del equipo caen en una franja de ${m(principal.largoEquipo)}` : ""}.` +
      (alto && alto.bloque !== principal.bloque && alto.largoEquipo != null ? ` Cuando presiona arriba, esa franja se estira a ${m(alto.largoEquipo)}.` : "")
    : null;
  return (
    <div className="space-y-3">
      {frase && <p className="text-sm leading-relaxed text-white/85">{frase}</p>}
      <p className="text-xs text-white/60">
        {varios ? `${partidos} partidos de Opta` : "Un partido (tendencia)"} · los tres porcentajes suman el tiempo {nosotros ? "que defendemos" : "que defiende"} con el balón en juego, según el tercio donde lo tiene el rival{nombreRef ? ` · rayas finas en cada campo: ${nombreRef}` : ""}.
      </p>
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
          const refLineas: [LineaUb, number | null][] = r ? [["atras", r.atras], ["medio", r.medio], ["arriba", r.arriba]] : [];
          return (
            <div key={b} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-3">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em]" style={{ color: col }}>
                  {NOMBRE_BLOQUE[b]}
                </p>
                <p className="text-xs text-white/60">
                  <b className="text-base text-white tabular-nums">{pct(d.parteTiempo ?? d.parte)}</b> {d.parteTiempo != null ? "del tiempo defendiendo" : "del juego rival"}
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
                    <p className="font-['Barlow_Condensed_Club',sans-serif] text-xl font-semibold leading-none text-white tabular-nums">{d.veces != null ? Math.round(d.veces) : 0}</p>
                    <p className="text-[11px] text-white/50">{varios ? "veces por partido" : "veces"}</p>
                  </div>
                  <div>
                    <p className="font-['Barlow_Condensed_Club',sans-serif] text-xl font-semibold leading-none text-white tabular-nums">{d.duracion != null ? `${d.duracion} s` : "<1 s"}</p>
                    <p className="text-[11px] text-white/50">cada vez (mediana)</p>
                  </div>
                </div>
              )}
              <Campo alto={200} etiqueta={`${NOMBRE_BLOQUE[b]}: líneas sin balón`}>
                {/* La referencia (el otro equipo, normalmente el Castilla): sus líneas en ese bloque, rayas finas (revisión 04/12: comparar a ojo). */}
                {refLineas.map(([l, x]) => (x == null ? null : <line key={`ref-${l}`} x1={x} x2={x} y1={2} y2={A - 2} stroke="#fff" strokeOpacity={0.55} strokeWidth={0.6} strokeDasharray="1.6 1.4" />))}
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
                {lineas.filter(([, x]) => x != null).map(([l, x]) => (
                  <span key={l} className="inline-flex items-center gap-1 tabular-nums" style={{ color: COLOR_LINEA[l] }}>
                    <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: COLOR_LINEA[l] }} />
                    {l === "medio" && d.fundidas ? "Medio y arriba" : NOMBRE_LINEA[l]} {m(x)}
                  </span>
                ))}
              </div>
              <dl className="mt-1.5 flex justify-around gap-1 text-center text-xs">
                {(
                  [
                    ["Atrás–medio", d.atrasMedio],
                    ["Medio–arriba", d.medioArriba],
                    ["De atrás a arriba", d.atras != null && (d.arriba ?? d.medio) != null ? (d.arriba ?? d.medio)! - d.atras : null],
                    ["Franja (6 de 10)", d.largoEquipo],
                  ] as [string, number | null][]
                )
                  .filter(([, v]) => v != null)
                  .map(([t, v]) => (
                    <div key={t}>
                      <dt className="text-white/45">{t}</dt>
                      <dd className="font-semibold tabular-nums text-white">{m(v)}</dd>
                    </div>
                  ))}
              </dl>
              {d.fundidas && <p className="mt-1 text-center text-[11px] text-white/45">Medio y delantera defienden a la misma altura: una sola línea</p>}
              {r && nombreRef && r.largoEquipo != null && <p className="mt-1 text-center text-[11px] text-white/45">Rayas finas: {nombreRef}{varios ? ` (sus ${partidos} partidos)` : ""} · franja {m(r.largoEquipo)}</p>}
              {d.acciones < 12 && <p className="mt-1 text-center text-[11px] text-[#D95F02]">Pocas acciones aquí ({d.acciones}): tendencia</p>}
            </div>
          );
        })}
      </div>
      <p className="text-[11px] leading-5 text-white/50">
        Tiempo: cada intervalo entre dos acciones seguidas del rival (misma posesión: sin cortes de más de 10 s ni balón nuestro) suma al bloque del tercio donde estaba el balón, más 2 s al final de cada posesión; «cada vez» es la mediana de los tramos seguidos en un bloque (un paso de menos de 3 s por otro tercio no corta). Es tiempo con el balón en juego, sin las paradas. Sin tracking: las líneas son dónde intervienen sus jugadores (entradas, recuperaciones, intercepciones, despejes) según dónde tenía el balón el rival: en su primer tercio, presión alta; en el central, bloque medio; en el nuestro, bloque bajo. Cada jugador va a su línea por dónde juega
        (no por su puesto). La franja, donde pasan 6 de cada 10 acciones del equipo entero; «de atrás a arriba», la distancia entre su primera y su última línea.{varios ? ` ${partidos} partidos juntos.` : " Un partido: tendencia."}
      </p>
    </div>
  );
}

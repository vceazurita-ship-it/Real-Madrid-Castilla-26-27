"use client";

/*
| RÉPLICA DEL PARTIDO (13/12/2026, Laboratorio, sólo admin).
| Inspirada en «pitch-replay» (X, @tokufxug): el partido entero en 2D, con la
| forma del equipo en vivo y los momentos en que se rompe, cada uno con su vídeo.
| Los nuestros, del GPS; el balón, de Opta; del rival no hay posiciones.
| Cuentas en lib/laboratorio/replica.ts; el documento lo escribe el motor del
| Condicional (condicional:replica:<partido>) y aquí sólo se lee al abrir.
*/

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Clapperboard, ClipboardList, Film, Gauge, Maximize2, Pause, Play, SkipBack, SkipForward, Swords, Target, Users } from "lucide-react";

import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { AccionesPorFase } from "@/components/laboratorio/AccionesPorFase";

import { Cesped, sx, sy } from "@/components/condicional/Secuencias";
import { useComoTele } from "@/lib/sentido-tele";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { AvisoTV, ChuletaTeclas, Destello, EstelaVel, FichaDatoTV, LeyendaVel, enMedio, useRelojSala, useSincronia, useTeclasSala, useVideoDeLaParte, type FuenteVideo } from "@/components/laboratorio/sala-tv";
import { lecturaReplica, type MomentoTV } from "@/lib/laboratorio/gps-sala";
import { hrefVista, useEstrecho } from "@/components/condicional/utiles";
import { InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import { useTextosEntrenar } from "@/components/ui/textos-analisis";
import { aviso } from "@/lib/avisos";
import { CASTILLA_OPTA, type TablaOpta } from "@/lib/opta";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { enlaceConPartido } from "@/lib/post-partido";
import {
  FASES,
  balonEn,
  NOMBRE_FASE,
  UMBRAL,
  analizaPartido,
  clavePatron,
  controlCastigo,
  nombreRotura,
  type Analisis,
  type Responsable,
  resumenFases,
  faseEnFrase,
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

export function SelectorPartido({ partidos, valor, cambia, etiqueta, fila }: { partidos: PartidoIndice[]; valor: string; cambia: (p: string) => void; etiqueta: (p: PartidoIndice) => string; /** En el móvil, una sola fila con desplazamiento (réplica, 14/12/2026). */ fila?: boolean }) {
  return (
    <div className={fila ? "-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-none sm:flex-wrap sm:overflow-visible" : "flex flex-wrap gap-2"}>
      {partidos.map((p) => (
        <button
          key={p.partido}
          type="button"
          onClick={() => cambia(p.partido)}
          className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm transition ${valor === p.partido ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]" : "border-white/15 text-white/70 hover:border-white/30 hover:text-white"}`}
        >
          {etiqueta(p)}
        </button>
      ))}
    </div>
  );
}

/*
| SELECTOR DE JORNADA COMPACTO (16/12/2026, expertos: «dos filas de chips»).
| Flechas y un desplegable, como en el Condicional. La lista llega de la más
| reciente a la más antigua: ‹ va a la jornada anterior y › a la siguiente.
*/
export function SelectorJornada({ partidos, valor, cambia, etiqueta, color }: { partidos: PartidoIndice[]; valor: string; cambia: (p: string) => void; etiqueta: (p: PartidoIndice) => string; /** El color del punto (resultado o goles), si lo hay. */ color?: (p: PartidoIndice) => string | null }) {
  const i = partidos.findIndex((p) => p.partido === valor);
  const antes = i >= 0 ? partidos[i + 1] : undefined;
  const despues = i > 0 ? partidos[i - 1] : undefined;
  const actual = i >= 0 ? partidos[i] : null;
  const punto = actual && color ? color(actual) : null;
  const flecha = "grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/15 text-white/80 hover:bg-white/10 disabled:opacity-30";
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <button type="button" aria-label={antes ? `Jornada anterior: ${etiqueta(antes)}` : "No hay jornada anterior"} title={antes ? etiqueta(antes) : undefined} disabled={!antes} onClick={() => antes && cambia(antes.partido)} className={flecha}>
        <ChevronLeft size={16} aria-hidden />
      </button>
      {punto && <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: punto }} aria-hidden />}
      <select aria-label="Jornada" value={valor} onChange={(e) => cambia(e.target.value)} className="min-h-[36px] min-w-0 max-w-full rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white">
        {partidos.map((p) => (
          <option key={p.partido} value={p.partido}>
            {etiqueta(p)}
          </option>
        ))}
      </select>
      <button type="button" aria-label={despues ? `Jornada siguiente: ${etiqueta(despues)}` : "No hay jornada siguiente"} title={despues ? etiqueta(despues) : undefined} disabled={!despues} onClick={() => despues && cambia(despues.partido)} className={flecha}>
        <ChevronRight size={16} aria-hidden />
      </button>
    </div>
  );
}

/** Lo que pide la dirección: ?partido=ID o ?j=NN, y el momento (?parte=&s= en segundos de partido, o ?min=). */
export type PedidoDireccion = { id: string | null; j: number | null; parte: number | null; s: number | null };
export function leeDireccion(): PedidoDireccion {
  if (typeof window === "undefined") return { id: null, j: null, parte: null, s: null };
  const q = new URLSearchParams(window.location.search);
  const num = (k: string) => {
    const v = q.get(k);
    return v != null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
  };
  const min = num("min");
  return { id: q.get("partido"), j: num("j"), parte: num("parte"), s: num("s") ?? (min != null ? Math.max(0, (min - 1) * 60) : null) };
}
/** El partido que pide la dirección, entre los de la lista. */
export const partidoPedido = (d: PedidoDireccion, partidos: PartidoIndice[]) => (d.id ? (partidos.find((p) => p.partido === d.id)?.partido ?? null) : d.j != null ? (partidos.find((p) => p.jornada === d.j)?.partido ?? null) : null);

/** La dirección de la réplica con el partido y el momento puestos (segundos de partido). */
export const hrefReplica = (partido: string, parte?: number, s?: number) => `/laboratorio/replica?partido=${encodeURIComponent(partido)}${parte ? `&parte=${parte}` : ""}${s != null ? `&s=${Math.max(0, Math.round(s))}` : ""}`;

export function ReplicaPartido({ partidos }: { partidos: PartidoIndice[] }) {
  /* ?partido= (desde el Condicional) o ?j= eligen el partido; si no, el último. Se monta tras cargar el índice: sin desajuste al hidratar. */
  const [pedido] = useState<PedidoDireccion>(leeDireccion);
  /* Lo elegido (o lo pedido en la dirección); si aún no está en la lista (llega tarde), el último. */
  const [elegido, setPartido] = useState<string | null>(null);
  const deLaDireccion = partidoPedido(pedido, partidos);
  const partido = partidos.find((p) => p.partido === (elegido ?? deLaDireccion))?.partido ?? partidos[0]?.partido ?? "";
  const meta = partidos.find((p) => p.partido === partido) ?? null;
  const { docs, cargando } = useDocsOpta<[DocReplica]>(...(partido ? [`condicional:replica:${partido}`] : []));
  const doc = docs[0] ?? null;
  if (!partido) return <p className="text-white/60">Todavía no hay partidos con GPS procesado.</p>;
  return (
    <div className="space-y-5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <SelectorJornada partidos={partidos} valor={partido} cambia={setPartido} etiqueta={(p) => `J${p.jornada ?? "?"} · ${p.rival}${p.goles ? ` (${p.goles.nuestros}-${p.goles.suyos})` : ""}`} />
        {meta && <EnlacesVisibles p={meta} />}
      </div>
      {meta && <EstePartido p={meta} />}
      {cargando && !doc ? (
        <p className="text-white/60">Leyendo el partido entero (unos 500 KB)…</p>
      ) : !doc?.partes ? (
        <p className="text-white/60">Este partido aún no tiene réplica: se crea la próxima vez que se procese en el Condicional.</p>
      ) : (
        [1, 2].some((p) => (doc.partes?.[String(p)]?.pasos ?? 0) > 0) ? (
          <Replica key={partido} doc={doc} fecha={meta?.fecha ?? doc.fecha} partidos={partidos} momento={!elegido && deLaDireccion === partido ? pedido : null} />
        ) : (
          <p className="text-white/60">Este partido no tiene posiciones guardadas.</p>
        )
      )}
    </div>
  );
}

/* ----------- este partido en el resto de la app (14/12/2026, los tres expertos) ----------- */

/*
| 16/12/2026 (expertos): lo que completa la réplica, a la vista y con la
| jornada elegida: Condicional, Informe post y Vídeo del partido. El resto,
| plegado en «Ir a…».
*/
function EnlacesVisibles({ p }: { p: PartidoIndice }) {
  const j = p.jornada != null ? ` J${p.jornada}` : "";
  return (
    <nav aria-label="Lo que completa la réplica" className="flex min-w-0 flex-wrap items-center gap-1.5">
      <Link href={hrefVista(p.partido, { vista: "equipo" })} className={ENLACE}>
        <Gauge size={13} className="text-[#C8A96B]" aria-hidden />
        Condicional{j}
      </Link>
      <Link href="/microcycles?informe=post" className={ENLACE} title={`El informe post del último partido, en Microciclos`}>
        <ClipboardList size={13} className="text-[#C8A96B]" aria-hidden />
        Informe post{j}
      </Link>
      <Link href="/match-plans" className={ENLACE} title={`El vídeo del partido contra el ${p.rival}, en Vídeos de partidos`}>
        <Film size={13} className="text-[#C8A96B]" aria-hidden />
        Vídeo del partido{j}
      </Link>
    </nav>
  );
}

const ENLACE = "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-white/75 transition hover:bg-white/[0.06] hover:text-white";

function EstePartido({ p }: { p: PartidoIndice }) {
  const rival = encodeURIComponent(p.rival);
  const j = p.jornada != null ? ` J${p.jornada}` : "";
  const enlaces: { href: string; texto: string; icono: ReactNode }[] = [
    { href: enlaceConPartido("/laboratorio/transiciones", { fecha: String(p.fecha).slice(0, 10), rival: p.rival }), texto: `Robos, pérdidas y faltas${j}`, icono: <Swords size={13} className="text-[#C8A96B]" aria-hidden /> },
    { href: `/rivals?equipo=${rival}`, texto: `Ficha del ${p.rival}`, icono: <Users size={13} className="text-[#C8A96B]" aria-hidden /> },
    { href: `/scout-rival-abp?equipo=${rival}`, texto: `Balón parado del ${p.rival}`, icono: <Target size={13} className="text-[#C8A96B]" aria-hidden /> },
    /* 14/12/2026 (2.ª vuelta, marketing y análisis): el coding de la misma jornada, por su día. */
    { href: codingDelPartido(p.fecha), texto: `Coding${j}`, icono: <Clapperboard size={13} className="text-[#C8A96B]" aria-hidden /> },
  ];
  return (
    /* 15/12/2026 (expertos): los enlaces empujaban el 2D fuera de pantalla; plegados en «Ir a…». */
    <details className="min-w-0">
      <summary className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-white/75 hover:bg-white/[0.06]">
        Más de este partido: robos, ficha y balón parado del rival, coding y sus goles
      </summary>
    <nav aria-label="Este partido en el resto de la plataforma" className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
      {enlaces.map((e) => (
        <Link key={e.href} href={e.href} className={ENLACE}>
          {e.icono}
          {e.texto}
        </Link>
      ))}
      {/* Los goles del rival en vídeo, en el pop-up de siempre (sin salir de la réplica). */}
      <BotonGolesEnVideo equipo={p.rival} lado="favor" className={ENLACE}>
        <Film size={13} className="text-[#C8A96B]" aria-hidden />
        Goles del {p.rival} en vídeo
      </BotonGolesEnVideo>
    </nav>
    </details>
  );
}

/* El coding de nuestro partido de ese día (/coding elige el partido por ?dia=). */
const codingDelPartido = (fecha: string) => `/coding?ambito=partido&dia=${encodeURIComponent(String(fecha).slice(0, 10))}`;
/** «34:30» de un segundo de partido (el formato de ?minutos= de Coding). */
const minutoCoding = (s: number) => {
  const v = Math.max(0, Math.round(s));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, "0")}`;
};
/**
 * El coding de nuestro partido de ese día (?fecha=AAAA-MM-DD) con la grabación táctica de la jornada (?tactica=)
 * y los momentos para cortar (?minutos=12:05,34:30, hasta 30): Coding enseña «N momentos para cortar», un botón por
 * momento que salta a ese minuto del vídeo abierto (supone que el vídeo empieza en el saque inicial). 25/12/2026.
 */
export const hrefCodingPartido = (fecha: string, jornada?: number | null, momento?: { parte: number; s: number }, charla?: { cortes: { parte: number; desde: number; hasta: number }[]; titulo: string }) => {
  const minutos = [...(momento ? [momento.s] : []), ...(charla?.cortes.map((c) => c.desde) ?? [])].slice(0, 30);
  const q = `ambito=partido&fecha=${encodeURIComponent(String(fecha).slice(0, 10))}${jornada ? `&tactica=${jornada}` : ""}${minutos.length ? `&minutos=${[...new Set(minutos.map(minutoCoding))].join(",")}` : ""}`;
  return `/coding?${q}`;
};

/* Un nombre de jugador que lleva a su ficha en Individual (resuelve por nombre, no por ID). */
function NombreJugador({ nombre, texto }: { nombre: string | null; texto: string }) {
  if (!nombre) return <>{texto}</>;
  return (
    <Link href={`/individual?nombre=${encodeURIComponent(nombre)}`} title={`La ficha de ${nombre} en Individual`} className="underline decoration-white/30 underline-offset-2 hover:decoration-current">
      {texto}
    </Link>
  );
}

/* ----------- tiempo con la forma rota, frente a los partidos anteriores (experto de análisis) ----------- */

const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);

type Previo = { etiqueta: string; a: Analisis };

function FrenteAnteriores({ actual, prev, nombres, hayPrevios, ver, pide, cargando }: { actual: Analisis; prev: Previo[]; nombres: string; hayPrevios: boolean; ver: boolean; pide: () => void; cargando: boolean }) {
  const ref = useMemo(() => {
    const suma = new Map<number, { segundos: number; rotos: number; n: number; rotas: number }>();
    for (const { a } of prev) {
      for (const t of a.roto) {
        const s = suma.get(t.fase) ?? { segundos: 0, rotos: 0, n: 0, rotas: 0 };
        s.segundos += t.segundos;
        s.rotos += t.rotos;
        s.n += t.perdidas?.n ?? 0;
        s.rotas += t.perdidas?.rotas ?? 0;
        suma.set(t.fase, s);
      }
    }
    return suma;
  }, [prev]);
  /* ¿Cuesta caro romperla? (2.ª ronda, análisis): por jugada, rota frente a entera; con los anteriores, sumados. */
  const ctl = useMemo(() => {
    const todos = [actual, ...prev.map((x) => x.a)].map(controlCastigo);
    const suma = (k: "rota" | "entera") => todos.reduce((s, c) => ({ n: s.n + c[k].n, ultimo: s.ultimo + c[k].ultimo, remate: s.remate + c[k].remate }), { n: 0, ultimo: 0, remate: 0 });
    return { rota: suma("rota"), entera: suma("entera"), partidos: todos.length };
  }, [actual, prev]);
  const usados = prev.length;
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="mr-2 text-sm font-semibold uppercase tracking-[0.14em] text-white/60">Tiempo con la forma rota, sin balón</h3>
        {hayPrevios && !ver && (
          <button type="button" onClick={pide} className="ml-auto rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-white/75 hover:bg-white/10">
            Frente a los anteriores ({nombres})
          </button>
        )}
        {ver && cargando && <span className="ml-auto text-xs text-white/50">Leyendo {nombres}…</span>}
      </div>
      <p className="mt-1 text-xs text-white/60">
        <b className="text-white/75">↓ menos es mejor</b>
        {usados > 0 ? ` · raya: ${nombres}, ${usados} partido${usados === 1 ? "" : "s"} sumados${usados < 3 ? " (tendencia)" : ""}` : ""}
      </p>
      <div className="mt-3 space-y-3">
        {actual.roto.map((t) => {
          const r = ref.get(t.fase);
          const yo = pct(t.rotos, t.segundos);
          const ellos = r && r.segundos ? pct(r.rotos, r.segundos) : null;
          const episodios = actual.rots.filter((x) => x.fase === t.fase && x.que !== "detras").length;
          return (
            <div key={t.fase}>
              <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_FASE[t.fase] }} />
                <b className="text-white/90">{NOMBRE_FASE[FASES[t.fase]]}:</b>
                <span className="text-white/85">
                  forma rota el <b>{yo} %</b> de {Math.round(t.segundos / 60)}′, en {episodios} {episodios === 1 ? "episodio" : "episodios"}
                  {ellos != null ? ` (${nombres}, ${usados} sumados: ${ellos} %)` : ""}
                </span>
              </div>
              {/* Una sola escala (%), con la marca de los anteriores encima. */}
              <div className="relative mt-1 h-2.5 w-full rounded-full bg-white/10">
                <div className="h-2.5 rounded-full" style={{ width: `${yo}%`, background: ellos != null && yo > ellos + 5 ? "#E5484D" : "#C8A96B" }} />
                {ellos != null && <div className="absolute -top-1 h-[18px] w-[3px] rounded" style={{ left: `calc(${ellos}% - 1px)`, background: "rgb(var(--rmcf-ink-rgb, 255 255 255))" }} title={`${nombres}: ${ellos} %`} />}
              </div>
              {t.perdidas && t.perdidas.n > 0 && (
                <p className="mt-1 text-[13px] text-white/75">
                  Tras perder: de {t.perdidas.n} pérdidas, en <b>{t.perdidas.rotas}</b> ({pct(t.perdidas.rotas, t.perdidas.n)} %) seguíamos con menos de {UMBRAL.detras} por detrás del balón a los 5 s
                  {r && r.n ? ` (${nombres}: ${r.rotas} de ${r.n}, ${pct(r.rotas, r.n)} %${Math.abs(pct(t.perdidas.rotas, t.perdidas.n) - pct(r.rotas, r.n)) < 5 ? ": lo mismo" : ""})` : ""}.
                </p>
              )}
            </div>
          );
        })}
      </div>
      {ctl.rota.n > 0 && ctl.entera.n > 0 && (
        <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-sm text-white/85">
          <b className="text-white">¿Cuesta caro romperla?</b>
          {ctl.entera.n < 25 && <span className="ml-1.5 rounded-full border border-white/20 px-1.5 text-[11px] text-white/60">tendencia · {ctl.entera.n} jugadas con la forma entera</span>}{" "}
          Con la forma rota, el rival llegó a nuestro último tercio en <b>{ctl.rota.ultimo} de {ctl.rota.n}</b> jugadas ({pct(ctl.rota.ultimo, ctl.rota.n)} %); con la forma entera, en <b>{ctl.entera.ultimo} de {ctl.entera.n}</b> ({pct(ctl.entera.ultimo, ctl.entera.n)} %). Remate: {ctl.rota.remate} de {ctl.rota.n} frente a {ctl.entera.remate} de {ctl.entera.n}.
          {pct(ctl.entera.ultimo, ctl.entera.n) > 0 && pct(ctl.rota.ultimo, ctl.rota.n) > pct(ctl.entera.ultimo, ctl.entera.n) ? (
            <span className="text-white/70"> Romperla multiplica por {(pct(ctl.rota.ultimo, ctl.rota.n) / pct(ctl.entera.ultimo, ctl.entera.n)).toFixed(1).replace(".", ",")} la llegada.</span>
          ) : (
            <span className="text-white/70"> Con estos partidos, romperla no se ha pagado más que tenerla entera{ctl.entera.n < 25 ? ", pero con tan pocas jugadas enteras es una tendencia y no desmiente el indicador" : ": o el umbral es exigente o el rival llega igual"}. Lo que sí se castiga está en los patrones de arriba.</span>
          )}
          <span className="mt-1 block text-xs text-white/45">
            {ctl.partidos === 1 ? "Este partido" : `${ctl.partidos} partidos sumados`}. Por jugada: cada rotura una vez (sin las que comparten jugada ni las de riesgo asumido) frente a tramos sin ninguna medida rota de la misma duración, en defensa organizada o tras perder; sólo las que empiezan con el balón fuera de nuestro último tercio.{ctl.rota.n < 20 ? " Menos de 20 roturas: tendencia." : ""}
          </span>
        </div>
      )}
      <details className="mt-2 text-xs text-white/45">
        <summary className="cursor-pointer text-white/55 hover:text-white/75">Cómo se calcula</summary>
        Rota: más de {UMBRAL.lineas} m entre líneas, bloque de más de {UMBRAL.longitud} m (en defensa organizada) o el bloque a más de {UMBRAL.basculacion} m del balón a lo ancho (salvo con el balón pegado a la banda). Segundo a segundo con el balón en juego. Las pérdidas recuperadas antes de 5 s cuentan como bien.
        {usados > 0 && usados < 3 ? ` Con ${usados} partido${usados === 1 ? "" : "s"} detrás, tendencia.` : usados === 3 ? " Tres partidos: tendencia, no regla." : ""}
      </details>
    </section>
  );
}

/* ------------- «Para el vídeo del lunes»: lo que se repite (2.ª ronda, experto de fútbol) ------------- */

const LADO_TXT: Record<Rotura["lado"], string> = { izquierda: "balón a la izquierda", derecha: "balón a la derecha", centro: "balón por dentro" };

/* 14/12/2026 (experto de análisis): con menos de 5 casos es una tendencia, no una orden. */
const TENDENCIA = 5;
type Patron = { k: string; rs: Rotura[]; cas: Rotura[]; peso: number };
/** Los 3 patrones que más se repiten y más se castigan (sin riesgo asumido ni la misma jugada dos veces). */
function patronesDe(an: Analisis): Patron[] {
  const g = new Map<string, Rotura[]>();
  for (const r of an.rots) {
    const i = an.info.get(r)!;
    if (i.riesgo || i.cas.repetida) continue;
    const k = clavePatron(r, i);
    g.set(k, [...(g.get(k) ?? []), r]);
  }
  const castig = (rs: Rotura[]) => rs.filter((r) => an.info.get(r)!.cas.nivel > 0);
  return [...g.entries()]
    .filter(([, rs]) => rs.length >= 3 || castig(rs).length >= 2)
    .map(([k, rs]) => ({ k, rs, cas: castig(rs), peso: castig(rs).reduce((s, r) => s + an.info.get(r)!.grav, 0) }))
    .sort((a, b) => b.peso - a.peso || b.rs.length - a.rs.length)
    .slice(0, 3);
}
/** «Pocos por detrás del balón tras perder el balón en el centro del campo, balón a la izquierda». */
const tituloPatron = (an: Analisis, p: Patron) => {
  const r0 = p.rs[0];
  const t = `${nombreRotura(r0)} ${an.info.get(r0)!.disp.texto}, ${LADO_TXT[r0.lado]}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/*
| «QUÉ ENTRENAMOS» (25/12/2026, ronda 2, fútbol y marketing): cada patrón acaba
| en la tarea del martes, lo que se cuenta en ella y el objetivo sacado del dato.
| Tras perder: las pérdidas con 8 o más por detrás a los 5 s (todas las del
| partido), con objetivo la referencia de los anteriores sumados si es mejor.
| El resto: cuántas veces pasa ESTE patrón, con objetivo el mejor de los
| anteriores (lo que ya se hizo). Sin anteriores, sólo de dónde se parte.
*/
const TAREA: Record<Rotura["que"], string> = {
  detras: "pérdida provocada y repliegue: 8 por detrás del balón antes de 5 s",
  lineas: "defensa en bloque contra circulación, con las líneas a menos de 15 m",
  longitud: "bloque corto: menos de 40 m del último al más adelantado (sin delanteros)",
  basculacion: "basculación juntos hacia el balón: el bloque a menos de 15 m a lo ancho",
};
const CUENTA: Record<Rotura["que"], string> = {
  detras: "pérdidas con menos de 8 por detrás a los 5 s",
  lineas: "veces que las líneas se separan más de 15 m",
  longitud: "veces que el bloque pasa de 40 m",
  basculacion: "veces que el bloque se queda a más de 15 m del balón a lo ancho",
};
function queEntrenamos(an: Analisis, g: Patron, prev: Previo[], nombres: string): string {
  const r0 = g.rs[0];
  const tarea = `${TAREA[r0.que]}, ${LADO_TXT[r0.lado]}`;
  if (r0.que === "detras") {
    const p = an.roto.find((t) => t.fase === 5)?.perdidas;
    if (!p || !p.n) return `${tarea}.`;
    const bien = p.n - p.rotas;
    const hoy = pct(bien, p.n);
    const ant = prev.map((x) => x.a.roto.find((t) => t.fase === 5)?.perdidas).filter((x): x is { n: number; rotas: number } => Boolean(x && x.n));
    const nA = ant.reduce((s, x) => s + x.n, 0);
    const ref = nA ? pct(ant.reduce((s, x) => s + x.n - x.rotas, 0), nA) : null;
    const objetivo = ref == null ? "" : ref > hoy ? ` → objetivo ${ref} % (${nombres}, ${ant.length} sumados)` : ` → objetivo: no bajar del ${hoy} % (${nombres}: ${ref} %)`;
    return `${tarea}. Se cuenta: pérdidas con 8 o más por detrás a los 5 s. Partimos de ${bien} de ${p.n} (${hoy} %)${objetivo}.`;
  }
  const hoy = g.rs.length;
  const ant = prev.map((x) => ({ e: x.etiqueta, n: x.a.rots.filter((r) => !x.a.info.get(r)!.riesgo && clavePatron(r, x.a.info.get(r)!) === g.k).length }));
  const mejor = [...ant].sort((a, b) => a.n - b.n)[0];
  const objetivo = !mejor ? "" : mejor.n < hoy ? ` → objetivo: ${mejor.n} o menos, lo de ${mejor.e}` : ` → objetivo: no pasar de ${hoy}`;
  return `${tarea}. Se cuenta: ${CUENTA[r0.que]} en esa situación. Partimos de ${hoy}${objetivo}.`;
}

function Patrones({ doc, fecha, jornada, an, grupos, prev, nombres, nombreCorto, ve }: { doc: DocReplica; fecha: string; jornada?: number | null; an: Analisis; grupos: Patron[]; prev: Previo[]; nombres: string; nombreCorto: (k: string) => string; ve: (r: Rotura) => void }) {
  /* «El martes: …» es un consejo de entrenamiento: sólo con «Qué entrenar y microciclo» encendido en Ajustes. */
  const verEntrenar = useTextosEntrenar();
  if (!grupos.length) return null;
  return (
    <section className="rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.05] p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em]" style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}>
          Para el vídeo del lunes: lo que se repite
        </h3>
        <InfoTip etiqueta="Cómo se calcula: lo que se repite">
          Un patrón: lo que se rompe, en qué fase, hacia dónde iba el balón y qué la desencadena (nuestra pérdida en los 10 s antes, y dónde, o su posesión). Salen los que pasan 3 veces o más o tienen 2 castigadas, ordenados por la gravedad de las castigadas; sin las de riesgo asumido. «Mal»: las dos más graves; «Bien»: la misma situación sin ninguna medida rota y sin castigo. «Llevar a la charla» abre Coding con el partido y la grabación de la jornada, y copia los minutos al portapapeles. Con menos de {TENDENCIA} casos, «tendencia».
        </InfoTip>
      </div>
      <ol className="mt-3 grid gap-3 lg:grid-cols-3">
        {grupos.map((g, idx) => {
          const r0 = g.rs[0];
          const i0 = an.info.get(r0)!;
          /* El que más abre la forma en el patrón, sólo si está en la mitad o más. */
          const c = new Map<string, number>();
          for (const r of g.rs) for (const k of an.info.get(r)!.resp?.claves ?? []) c.set(k, (c.get(k) ?? 0) + 1);
          const top = [...c.entries()].sort((a, b) => b[1] - a[1])[0];
          const quien = top && top[1] / g.rs.length >= 0.5 && r0.que !== "longitud" ? top : null;
          const niveles = [5, 4, 3, 2, 1].map((n) => [n, g.cas.filter((r) => an.info.get(r)!.cas.nivel === n).length] as const).filter(([, v]) => v > 0);
          const NOM = ["", "recepción entre líneas", "llegada al último tercio", "toque en el área", "remate", "gol"];
          const NOMS = ["", "recepciones entre líneas", "llegadas al último tercio", "toques en el área", "remates", "goles"];
          /* ¿Ya pasó? Mismo patrón, dos veces o más, en un partido anterior. */
          const antes = prev
            .map((p) => ({ e: p.etiqueta, n: p.a.rots.filter((r) => !p.a.info.get(r)!.riesgo && clavePatron(r, p.a.info.get(r)!) === g.k).length }))
            .filter((x) => x.n >= 2);
          /* Mal hecho: las dos más graves. Bien hecho: la misma situación con la forma entera y sin castigo. */
          const malas = [...g.rs].sort((a, b) => an.info.get(b)!.cas.nivel - an.info.get(a)!.cas.nivel || an.info.get(b)!.grav - an.info.get(a)!.grav).slice(0, 2);
          const bien =
            an.enteras.find((e) => e.fase === r0.fase && e.lado === r0.lado && e.disparo === i0.disp.clave && e.nivel <= 1) ??
            an.enteras.find((e) => e.fase === r0.fase && e.disparo === i0.disp.clave && e.nivel <= 1) ??
            null;
          const min = (s: number) => `${Math.floor(s / 60) + 1}′`;
          return (
            <li key={g.k} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
                {idx + 1} · {NOMBRE_FASE[FASES[r0.fase]]}
                {g.rs.length < TENDENCIA && (
                  <span className="normal-case tracking-normal">
                    <Pastilla color="#8A8F98">tendencia · {g.rs.length} casos</Pastilla>
                  </span>
                )}
              </p>
              <p className="mt-0.5 text-[15px] font-semibold leading-snug text-white">{tituloPatron(an, g)}</p>
              <p className="mt-1 text-sm text-white/80">
                {g.rs.length} {g.rs.length === 1 ? "vez" : "veces"}
                {g.cas.length ? `, ${g.cas.length} castigada${g.cas.length === 1 ? "" : "s"} (${niveles.map(([n, v]) => `${v} ${v === 1 ? NOM[n] : NOMS[n]}`).join(", ")})` : ", ninguna castigada"}.
                {antes.length ? ` Ya pasó en ${antes.map((x) => `${x.e} (${x.n})`).join(" y ")}.` : prev.length ? " No se repite en los anteriores." : ""}
              </p>
              {quien && (
                <p className="mt-1 text-sm text-white/80">
                  Abre la forma: <b className="text-white"><NombreJugador nombre={doc.jugadores[quien[0]]?.nombre ?? null} texto={nombreCorto(quien[0])} /></b>, {quien[1]} de {g.rs.length}
                  {g.rs.length < TENDENCIA ? " (pocos casos: tendencia)" : ""}.
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {malas.map((r) => (
                  <span key={`m${r.desde}`} className="inline-flex items-center gap-1">
                    <VideoOpta evento={{ partido: doc.partido, fecha, parte: r.parte, segundo: Math.round(r.desde) }} etiqueta={`✗ Mal ${min(r.desde)}`} descripcion={`${nombreRotura(r)}, ${min(r.desde)}`} />
                    <button type="button" onClick={() => ve(r)} className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/70 hover:bg-white/10">2D</button>
                  </span>
                ))}
                {bien && (
                  <VideoOpta evento={{ partido: doc.partido, fecha, parte: bien.parte, segundo: Math.round(bien.desde) }} etiqueta={`✓ Bien ${min(bien.desde)}`} descripcion={`La misma situación con la forma entera, ${min(bien.desde)}`} />
                )}
              </div>
              {/*
              | 25/12/2026 (experto de fútbol): «Llevar a la charla» manda los dos cortes malos y el bueno a Coding
              | con el partido y la grabación de la jornada puestos, y deja los minutos en el portapapeles.
              */}
              {(() => {
                const cortes = [...malas.map((r) => ({ parte: r.parte, desde: r.desde - 3, hasta: r.hasta + 5, rotulo: `✗ ${min(r.desde)}` })), ...(bien ? [{ parte: bien.parte, desde: bien.desde - 3, hasta: bien.hasta + 3, rotulo: `✓ ${min(bien.desde)}` }] : [])];
                const titulo = `${idx + 1} · ${tituloPatron(an, g)}`;
                const texto = `${titulo}\n${cortes.map((c) => `${c.rotulo} (${c.parte}.ª parte, ${reloj(c.desde)}-${reloj(c.hasta)})`).join("\n")}`;
                return (
                  <Link
                    href={hrefCodingPartido(fecha, jornada, malas[0] ? { parte: malas[0].parte, s: malas[0].desde - 3 } : undefined, { cortes, titulo })}
                    onClick={() => {
                      void navigator.clipboard?.writeText(texto).then(
                        () => aviso.info("Minutos copiados: en Coding, pégalos o búscalos en la grabación"),
                        () => undefined,
                      );
                    }}
                    title={`Abre Coding con el partido y copia los minutos: ${cortes.map((c) => c.rotulo).join(", ")}`}
                    className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#C8A96B]/70 bg-[#C8A96B]/15 px-3 py-1 text-xs font-semibold text-white hover:bg-[#C8A96B]/25"
                  >
                    <Clapperboard size={12} aria-hidden />
                    Llevar a la charla · {cortes.map((c) => c.rotulo).join(" ")}
                  </Link>
                );
              })()}
              {!bien && <p className="mt-1 text-[11px] text-white/45">Ningún tramo igual con la forma entera en este partido.</p>}
              {verEntrenar && (
                <p className="mt-2 border-t border-white/10 pt-2 text-[13px] leading-snug text-white/85">
                  <b style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}>El martes:</b> {queEntrenamos(an, g, prev, nombres)}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ------------- las 4 cifras de arriba (25/12/2026, los tres expertos) ------------- */

type CifraCab = { etiqueta: string; valor: string; base: string; info: ReactNode; ref?: { texto: string; juicio: boolean | null }; mas?: boolean };

/** Cuatro cifras: etiqueta con su ⓘ, el número, su base en una línea y la mediana de los anteriores con un punto (verde mejor, rojo peor). */
function CifrasCabecera({ cifras }: { cifras: CifraCab[] }) {
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      {cifras.map((c) => (
        <div key={c.etiqueta} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-start gap-1">
            <span className="min-w-0 font-mono text-[10px] font-bold uppercase leading-tight tracking-[0.16em] text-white/55">{c.etiqueta}</span>
            <span className="-mt-1 ml-auto shrink-0">
              <InfoTip etiqueta={`Cómo se lee: ${c.etiqueta}`}>
                {c.info} {c.mas ? "Más es mejor." : ""}
              </InfoTip>
            </span>
          </div>
          <p className="mt-1 font-mono text-[28px] font-bold leading-none tabular-nums text-white sm:text-3xl">{c.valor}</p>
          <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-white/60">{c.base}</p>
          {c.ref && (
            <p className="mt-1 flex items-center gap-1.5 text-[11px] tabular-nums text-white/65">
              <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: c.ref.juicio == null ? "#8A8F98" : c.ref.juicio ? "#2FBF71" : "#E5484D" }} aria-hidden />
              <span className="min-w-0">
                {c.ref.texto}
                <span className="sr-only">{c.ref.juicio == null ? ": parecido" : c.ref.juicio ? ": mejor" : ": peor"}</span>
              </span>
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

const NIVEL_COLOR = ["#8A8F98", "#C8A96B", "#E8A33D", "#E5484D", "#E5484D", "#E5484D"];
/*
| 14/12/2026 (medidas.json: 2,16 sobre blanco): el TEXTO del castigo va en clases
| que el modo día oscurece solas (oro → --rmcf-gold-ink, ámbar → #9A3F07, rojo →
| #B91C1C); el hex de NIVEL_COLOR queda sólo para el canto de la tarjeta.
*/
const NIVEL_TEXTO = ["text-white/55", "text-[#C8A96B]", "text-amber-300", "text-red-300", "text-red-300", "text-red-300"];

type ResumenFila = ReturnType<typeof resumenFases>[number];
type Metrica = "lineas" | "longitud" | "basculacion";
const NOMBRE_METRICA: Record<Metrica, string> = { lineas: "entre líneas", longitud: "largo del bloque", basculacion: "basculación" };
/* Las medidas con objetivo, sólo sin balón (13/12/2026): qué fase lleva cuál. */
const BARRAS: { fase: number; m: Metrica }[] = [
  { fase: 4, m: "lineas" },
  { fase: 4, m: "longitud" },
  { fase: 4, m: "basculacion" },
  { fase: 5, m: "lineas" },
  { fase: 5, m: "basculacion" },
  { fase: 6, m: "lineas" },
];
const medianaDe = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
type RefFases = Map<number, Partial<Record<"lineas" | "longitud" | "anchura" | "altura" | "basculacion", number | null>>>;

/*
| 14/12/2026 (experto de fútbol): lo primero, un gráfico con su conclusión. Barras con
| la marca del umbral (oro) y la de los partidos anteriores (tinta) cuando se piden.
| 16/12/2026 (expertos: «≤ 12, ≤ 35, ≤ 10 sin fuente»): fuera los objetivos, que no
| tenían quien los respaldara; la raya es el umbral de rotura del entrenador.
*/
function BarrasObjetivo({ resumen, referencia, nombres, partidosRef }: { resumen: ResumenFila[]; referencia: RefFases | null; nombres: string; partidosRef: number }) {
  const filas = BARRAS.flatMap((b) => {
    const r = resumen.find((x) => x.fase === b.fase);
    const v = r?.[b.m] ?? null;
    if (v == null) return [];
    return [{ ...b, v, o: UMBRAL[b.m], antes: referencia?.get(b.fase)?.[b.m] ?? null }];
  });
  if (!filas.length) return null;
  const tope = Math.max(...filas.map((f) => Math.max(f.v, f.o, f.antes ?? 0))) * 1.15;
  const peor = [...filas].sort((a, b) => b.v - b.o - (a.v - a.o))[0];
  return (
    <div>
      <p className="text-[15px] font-semibold leading-snug text-white">
        {peor.v > peor.o
          ? `Sin balón, lo que más pasa del umbral: ${NOMBRE_METRICA[peor.m]} en ${NOMBRE_FASE[FASES[peor.fase]].toLowerCase()}, ${Math.round(peor.v)} m (rota si pasa de ${peor.o}, +${Math.round(peor.v - peor.o)} m).`
          : "Sin balón, ninguna mediana pasa del umbral de rotura."}
      </p>
      {/* 14/12/2026 (2.ª vuelta, análisis): la leyenda a la vista, con el sentido de la escala. */}
      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/60">
        <span className="font-semibold text-white/75">↓ menos es mejor</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-[3px] rounded bg-[#C8A96B]" aria-hidden />umbral de rotura (del entrenador)</span>
        {referencia && (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-3 w-[3px] rounded" style={{ background: "rgb(var(--rmcf-ink-rgb, 255 255 255))" }} aria-hidden />
            mediana de {nombres} ({partidosRef} partido{partidosRef === 1 ? "" : "s"})
          </span>
        )}
      </p>
      <ul className="mt-3 space-y-2">
        {filas.map((f) => {
          const mal = f.v > f.o;
          return (
            <li key={`${f.fase}${f.m}`} className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_auto] items-center gap-2 text-xs sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
              <span className="min-w-0 truncate text-white/70">
                <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: COLOR_FASE[f.fase] }} />
                {NOMBRE_FASE[FASES[f.fase]]} · {NOMBRE_METRICA[f.m]}
              </span>
              <span className="relative h-3 rounded-full bg-white/10">
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(100 * f.v) / tope}%`, background: mal ? "#E5484D" : "#2FBF71", opacity: 0.8 }} />
                <span className="absolute -top-1 h-5 w-[3px] rounded bg-[#C8A96B]" style={{ left: `calc(${(100 * f.o) / tope}% - 1px)` }} title={`Rota si pasa de ${f.o} m`} />
                {f.antes != null && <span className="absolute -top-1 h-5 w-[3px] rounded" style={{ left: `calc(${(100 * f.antes) / tope}% - 1px)`, background: "rgb(var(--rmcf-ink-rgb, 255 255 255))" }} title={`${nombres}: ${Math.round(f.antes)} m`} />}
              </span>
              <span className="whitespace-nowrap tabular-nums">
                <b className={mal ? "text-red-300" : "text-emerald-300"}>{Math.round(f.v)} m</b>
                <span className="text-white/50"> / roto &gt; {f.o}</span>
                {f.antes != null && (
                  <span className="text-white/50">
                    {" "}· {nombres}: {Math.round(f.antes)} {f.v < f.antes - 0.5 ? "↓ mejor" : f.v > f.antes + 0.5 ? "↑ peor" : "="}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-white/50">
        Medianas del partido con el balón en juego; menos es mejor. Raya dorada: el umbral de rotura del entrenador
        {referencia ? `; raya oscura: ${nombres}, mediana de ${partidosRef} partido${partidosRef === 1 ? "" : "s"} anterior${partidosRef === 1 ? "" : "es"}${partidosRef < 3 ? " (tendencia)" : ""}` : ""}.
      </p>
    </div>
  );
}

/*
| EL RIVAL DESDE OPTA (15/12/2026). Opta no da dónde está cada rival, sólo
| dónde toca el balón. Aquí se pinta a cada rival que toca el balón en el
| sitio de su toque y, entre dos toques suyos a menos de 8 s, por la recta
| que los une; se va apagando hasta 6 s después de su último toque. Es una
| estimación: no es su posición, y los que no tocan el balón no salen.
| El evento a evento del rival viene girado respecto a la réplica (100 − x).
*/
type ToqueRival = { s: number; x: number; y: number };
function rivalesDeOpta(d: { eventos?: TablaOpta; jugadores?: TablaOpta } | null) {
  const porParte = new Map<number, Map<string, ToqueRival[]>>();
  if (!d) return { porParte, dorsal: new Map<string, string>(), nombre: new Map<string, string>() };
  for (const e of leeEventos(d.eventos)) {
    if (e.teamId === CASTILLA_OPTA || !e.jugadorId || e.x == null || e.y == null) continue;
    const m = porParte.get(e.parte) ?? new Map<string, ToqueRival[]>();
    porParte.set(e.parte, m);
    const l = m.get(e.jugadorId) ?? [];
    l.push({ s: e.segundo, x: 100 - e.x, y: 100 - e.y });
    m.set(e.jugadorId, l);
  }
  for (const m of porParte.values()) for (const l of m.values()) l.sort((a, b) => a.s - b.s);
  const js = leeJugadores(d.jugadores);
  return { porParte, dorsal: new Map(js.map((j) => [j.id, j.dorsal])), nombre: new Map(js.map((j) => [j.id, j.nombre])) };
}
function rivalesEn(m: Map<string, ToqueRival[]> | undefined, s: number) {
  const out: { id: string; x: number; y: number; vida: number }[] = [];
  if (!m) return out;
  for (const [id, l] of m) {
    let k = -1;
    for (let i = 0; i < l.length && l[i].s <= s; i++) k = i;
    if (k < 0) continue;
    const a = l[k];
    const edad = s - a.s;
    if (edad > 6) continue;
    const b = l[k + 1];
    let x = a.x;
    let y = a.y;
    if (b && b.s - a.s <= 8 && b.s > a.s) {
      const f = (s - a.s) / (b.s - a.s);
      x = a.x + (b.x - a.x) * f;
      y = a.y + (b.y - a.y) * f;
    }
    out.push({ id, x, y, vida: b && b.s - a.s <= 8 ? 1 : Math.max(0.3, 1 - edad / 6) });
  }
  return out;
}

/** El paso (décima) y la parte que pide la dirección (?parte=&s=), si es de este partido. */
function momentoPedido(doc: DocReplica, m: PedidoDireccion | null) {
  if (!m || m.s == null) return null;
  const s = m.s;
  const dentro = (p: number) => {
    const P = doc.partes[String(p)];
    return Boolean(P && P.pasos > 0 && s >= P.ini - 60 && s <= P.ini + P.pasos / doc.hz);
  };
  const parte = m.parte && doc.partes[String(m.parte)]?.pasos ? m.parte : ([1, 2].find(dentro) ?? null);
  if (!parte) return null;
  const P = doc.partes[String(parte)];
  return { parte, n: Math.max(0, Math.min(P.pasos - 1, Math.round((s - 2 - P.ini) * doc.hz))) };
}

function Replica({ doc, fecha, partidos, momento }: { doc: DocReplica; fecha: string; partidos: PartidoIndice[]; /** 16/12/2026: el momento que pide la dirección (desde Gol explicado o Rompe líneas). */ momento: PedidoDireccion | null }) {
  const an = useMemo(() => analizaPartido(doc), [doc]);
  const { prep, rots, info } = an;
  /* 15/12/2026 (expertos): el GPS del partido entero — altura de los centrales, repliegue y presión tras perder, centrales separados, quién tarda en volver. */
  const gpsPartido = useMemo(() => lecturaReplica(doc, prep.pos, prep.balon), [doc, prep]);
  /* Los 3 anteriores a éste (por fecha); sólo se piden al pulsar (~500 KB cada uno). */
  const previos = useMemo(
    () => partidos.filter((p) => p.partido !== doc.partido && p.fecha < doc.fecha).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 3),
    [partidos, doc],
  );
  /* 14/12/2026 (2.ª vuelta, análisis): la referencia de los anteriores se ve sin pulsar (hasta 3 documentos, ~500 KB cada uno, con la caché de la pestaña). */
  const [verAnt, setVerAnt] = useState(true);
  const { docs: docsAnt, cargando: cargandoAnt } = useDocsOpta<DocReplica[]>(...(verAnt ? previos.map((p) => `condicional:replica:${p.partido}`) : []));
  const prevDocs = useMemo(
    () => docsAnt.flatMap((d, k) => (d?.partes ? [{ etiqueta: `J${previos[k]?.jornada ?? "?"}`, d, a: analizaPartido(d) }] : [])),
    [docsAnt, previos],
  );
  const prev = useMemo<Previo[]>(() => prevDocs.map(({ etiqueta, a }) => ({ etiqueta, a })), [prevDocs]);
  const docsPrevios = useMemo(() => prevDocs.map(({ d }) => d), [prevDocs]);
  const nombres = previos.map((p) => `J${p.jornada ?? "?"}`).join("-");
  const resumen = useMemo(() => resumenFases(doc, prep.instante), [doc, prep]);
  /* La referencia de la tabla: mediana, por fase y medida, de las medianas de los anteriores. */
  const refFases = useMemo<RefFases | null>(() => {
    if (!prevDocs.length) return null;
    const res = prevDocs.map(({ d, a }) => resumenFases(d, a.prep.instante));
    const m: RefFases = new Map();
    for (let f = 1; f <= 6; f++) {
      const filas = res.flatMap((r) => r.filter((x) => x.fase === f));
      if (!filas.length) continue;
      const de = (k: "lineas" | "longitud" | "anchura" | "altura" | "basculacion") => medianaDe(filas.map((x) => x[k]).filter((v): v is number => v != null));
      m.set(f, { lineas: de("lineas"), longitud: de("longitud"), anchura: de("anchura"), altura: de("altura"), basculacion: de("basculacion") });
    }
    return m;
  }, [prevDocs]);
  /* Sólo las partes con posiciones (si falta una, no se ofrece). */
  const conDatos = [1, 2].filter((p) => (doc.partes[String(p)]?.pasos ?? 0) > 0);
  const [pedido] = useState(() => momentoPedido(doc, momento));
  const [parte, setParte] = useState(pedido?.parte ?? conDatos[0] ?? 1);
  const [n, setN] = useState(pedido?.n ?? 0);
  const [juega, setJuega] = useState(false);
  /* 14/12/2026 (experto de fútbol): parado y sin tocar, las tarjetas dan el resumen del partido, no el 0:00. */
  const [vivo, setVivo] = useState(Boolean(pedido));
  const [sel, setSel] = useState<string | null>(null);
  const [vel, setVel] = useState(4);
  const [filtro, setFiltro] = useState(0);
  const [tipoRot, setTipoRot] = useState<Rotura["que"] | "">("");
  const [todas, setTodas] = useState(false);
  const [verSin, setVerSin] = useState(false);
  /* 25/12/2026 (experto de análisis): las 6 más graves a la vista y «Ver las N». */
  const [verMas, setVerMas] = useState(false);
  const P = doc.partes[String(parte)];
  /* 15/12/2026: el rival desde Opta y el vídeo siguiendo al 2D (lo de «Ruptura» y «Gol explicado»). */
  const [verRival, setVerRival] = useState(true);
  const { docs: dOpta } = useDocsOpta<[{ eventos?: TablaOpta; jugadores?: TablaOpta }]>(...(verRival ? [`opta:directo:${doc.partido}`] : []));
  const rivales = useMemo(() => rivalesDeOpta(dOpta[0] ?? null), [dOpta]);
  const [verVideo, setVerVideo] = useState(false);
  const fuente = useVideoDeLaParte(doc.partido, parte);
  /* El fallo es de una parte: la otra puede tener vídeo vigente. */
  const [falloVideo, setFalloVideo] = useState<number | null>(null);
  const conVideo = fuente.listo && Boolean(fuente.url) && falloVideo !== parte;
  const [ajuste, cambiaAjuste] = useSincronia();

  const it = prep.instante(parte, Math.min(n, P.pasos - 1));
  const F = it.forma;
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
  const nombreLargo = (k: string) => doc.jugadores[k]?.nombre ?? null;
  /*
  | El texto del responsable ya lleva dorsal y apellido juntos («20 Martín salta 22 m»);
  | 25/12/2026 (ronda 2, análisis): sin repetirlos entre paréntesis, ese mismo trozo enlaza a su ficha.
  */
  const quien = (x: Responsable) => {
    const trozos: ReactNode[] = [];
    let resto = x.texto;
    for (const c of x.claves) {
      const nom = nombreCorto(c);
      const i = resto.indexOf(nom);
      if (!doc.jugadores[c] || i < 0) continue;
      trozos.push(resto.slice(0, i), <NombreJugador key={c} nombre={nombreLargo(c)} texto={nom} />);
      resto = resto.slice(i + nom.length);
    }
    trozos.push(resto);
    return <>{trozos}</>;
  };
  /* 14/12/2026 (experto de análisis): las de riesgo asumido, al final y aparte. */
  const orden = (a: Rotura, b: Rotura) => Number(de(a).riesgo) - Number(de(b).riesgo) || de(b).cas.nivel - de(a).cas.nivel || de(b).grav - de(a).grav;
  /* Castigada: el rival la castiga y no es la misma jugada que otra ya contada (2.ª ronda, análisis). */
  const esCastigada = (r: Rotura) => de(r).cas.nivel > 0 && !de(r).cas.repetida;
  const castigadas = filtradas.filter(esCastigada).sort(orden);
  const sinCons = filtradas.filter((r) => de(r).cas.nivel === 0).sort(orden);
  const repetidas = filtradas.filter((r) => de(r).cas.nivel > 0 && de(r).cas.repetida).length;
  const riesgoN = castigadas.filter((r) => de(r).riesgo).length;
  const tope = verMas ? 60 : 6;
  const lista = todas ? filtradas : verSin ? sinCons.slice(0, tope) : castigadas.length >= 4 ? castigadas.slice(0, tope) : [...castigadas, ...sinCons.slice(0, 4 - castigadas.length)];
  const quedan = todas ? 0 : verSin ? sinCons.length - lista.length : castigadas.length >= 4 ? castigadas.length - lista.length : 0;
  /* Quién abre la forma: sólo en las castigadas. */
  const { quienes, baseQuien, fueraQuien } = useMemo(() => {
    const c = new Map<string, number>();
    let base = 0;
    /* 27/12/2026 (los tres jueces: «26 de 34 junto a 37 castigadas»): las que se quedan fuera de la base, por su motivo. */
    let largo = 0;
    let riesgo = 0;
    for (const r of rots) {
      const i = info.get(r)!;
      if (!(i.cas.nivel > 0 && !i.cas.repetida)) continue;
      /* El bloque largo nombra a dos (el más adelantado y el último): no cuenta para nadie. */
      if (i.riesgo) riesgo++;
      else if (r.que === "longitud") largo++;
      else {
        base++;
        for (const k of i.resp?.claves ?? []) c.set(k, (c.get(k) ?? 0) + 1);
      }
    }
    return { quienes: [...c.entries()].sort((a, b) => b[1] - a[1]), baseQuien: base, fueraQuien: { largo, riesgo } };
  }, [rots, info]);
  /* «(de las 37; 3 de bloque largo, que no se asignan a un jugador)»: la base de «Quién abre la forma» a la vista. */
  const motivoFuera = [
    fueraQuien.largo ? `${fueraQuien.largo} de bloque largo` : "",
    fueraQuien.riesgo ? `${fueraQuien.riesgo} de riesgo asumido` : "",
  ].filter(Boolean).join(" y ");
  const baseQuienTexto = motivoFuera ? ` (de las ${baseQuien + fueraQuien.largo + fueraQuien.riesgo}; ${motivoFuera}, que no se asignan a un jugador)` : "";
  const ve = (r: Rotura) => {
    setParte(r.parte);
    setN(Math.max(0, Math.round((r.desde - 2 - doc.partes[String(r.parte)].ini) * doc.hz)));
    setJuega(false);
    setVivo(true);
    /* 25/12/2026: «lo que se repite» va ahora encima del campo; al pedir el 2D, se baja a él. */
    document.getElementById("replica-2d")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  /* 14/12/2026: desde «Acciones por fase», al momento (2 s antes) y con el 2D a la vista. */
  const irA = (p: number, s: number) => {
    setParte(p);
    setN(Math.max(0, Math.round((s - 2 - doc.partes[String(p)].ini) * doc.hz)));
    setJuega(false);
    setVivo(true);
    document.getElementById("replica-2d")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  /* La conclusión de arriba (14/12/2026, los tres expertos): defensa organizada, castigo y quién la abre. */
  const t4 = an.roto.find((t) => t.fase === 4) ?? null;
  const r4 = resumen.find((r) => r.fase === 4) ?? null;
  const perd = an.roto.find((t) => t.fase === 5)?.perdidas ?? null;
  const castTotal = rots.filter(esCastigada).length;
  const top = quienes[0] ?? null;
  const grupos = useMemo(() => patronesDe(an), [an]);
  const jornadaDoc = partidos.find((p) => p.partido === doc.partido)?.jornada ?? null;
  /*
  | 25/12/2026 (los tres expertos): arriba sólo 4 cifras —forma rota, roturas
  | castigadas, repliegue y encima del balón—, cada una con su base y la mediana
  | de los 3 anteriores; las definiciones, al ⓘ; el resto, al panel del campo.
  */
  const gpsPrev = useMemo(() => prevDocs.map(({ d, a }) => lecturaReplica(d, a.prep.pos, a.prep.balon, true)), [prevDocs]);
  const cifraDe = <T extends { clave?: string }>(l: { cifras: T[] }, k: string): T | null => l.cifras.find((c) => c.clave === k) ?? null;
  const medianaRef = (xs: (number | null | undefined)[]) => medianaDe(xs.filter((v): v is number => v != null && Number.isFinite(v)));
  /*
  | 25/12/2026 (ronda 2, los tres jueces: «39 % arriba y 42 % abajo para lo mismo»): UNA cuenta por medida.
  | Lo que es un porcentaje de algo que se suma (segundos rotos, roturas, pérdidas) se da con los anteriores
  | SUMADOS, igual que «Tiempo con la forma rota» de abajo; lo que es una mediana por partido (el repliegue),
  | como mediana de los anteriores. Cada referencia lo dice en su rótulo.
  */
  const sumados = (xs: ({ a: number; b: number } | null)[]) => {
    const v = xs.filter((x): x is { a: number; b: number } => x != null);
    const b = v.reduce((n, x) => n + x.b, 0);
    return v.length && b > 0 ? (100 * v.reduce((n, x) => n + x.a, 0)) / b : null;
  };
  const refRota = sumados(prev.map(({ a }) => {
    const t = a.roto.find((x) => x.fase === 4);
    return t && t.segundos > 0 ? { a: t.rotos, b: t.segundos } : null;
  }));
  const refCast = sumados(prev.map(({ a }) => (a.rots.length ? { a: a.rots.filter((r) => a.info.get(r)!.cas.nivel > 0 && !a.info.get(r)!.cas.repetida).length, b: a.rots.length } : null)));
  const refRep = medianaRef(gpsPrev.map((l) => cifraDe(l, "repliegue")?.num));
  const refEnc = sumados(gpsPrev.map((l) => {
    const m = /(\d+) de (\d+)/.exec(cifraDe(l, "encima")?.valor ?? "");
    return m ? { a: Number(m[1]), b: Number(m[2]) } : null;
  }));
  const cRep = cifraDe(gpsPartido, "repliegue");
  const cEnc = cifraDe(gpsPartido, "encima");
  const cCen = cifraDe(gpsPartido, "centrales");
  const cAlt = cifraDe(gpsPartido, "altura");
  const comoRef = (como: "sumados" | "mediana") => (como === "sumados" ? `${prev.length} sumados` : `mediana de ${prev.length}`);
  const refTexto = (v: number | null | undefined, r: number | null, fmt: (x: number) => string, menosEsMejor: boolean, como: "sumados" | "mediana" = "sumados") =>
    v == null || r == null || !prev.length ? undefined : { texto: `${nombres} (${comoRef(como)}): ${fmt(r)}`, juicio: Math.abs(v - r) < (menosEsMejor ? 0.05 * Math.max(1, r) : 2) ? null : menosEsMejor ? v < r : v > r };
  const cabecera: CifraCab[] = [
    ...(t4 && t4.segundos > 0
      ? [{
          etiqueta: "Forma rota · def. organizada",
          valor: `${pct(t4.rotos, t4.segundos)} %`,
          base: `del tiempo, de ${Math.round(t4.segundos / 60)}′ defendiendo colocados`,
          ref: refTexto(pct(t4.rotos, t4.segundos), refRota, (x) => `${Math.round(x)} %`, true),
          info: `Parte del tiempo en defensa organizada con alguna medida por encima del umbral del entrenador: más de ${UMBRAL.lineas} m entre líneas, bloque de más de ${UMBRAL.longitud} m o el bloque a más de ${UMBRAL.basculacion} m del balón a lo ancho.${r4?.lineas != null ? ` Entre líneas, mediana del partido: ${Math.round(r4.lineas)} m.` : ""} Menos es mejor.`,
        }]
      : []),
    ...(rots.length > 0
      ? [{
          etiqueta: "Roturas castigadas",
          /* 25/12/2026 (ronda 2, análisis): el % junto a la cifra grande, en la misma unidad que la referencia. */
          valor: `${pct(castTotal, rots.length)} %`,
          base: castTotal > 0 ? `${castTotal} de ${rots.length}: el rival llegó, recibió entre líneas, remató o marcó` : `ninguna de ${rots.length}: el rival no castigó`,
          ref: refTexto(pct(castTotal, rots.length), refCast, (x) => `${Math.round(x)} %`, true),
          info: "Roturas de la forma en las que el rival, desde que se rompe hasta 8 s después de cerrarse, recibe entre nuestras líneas, llega a nuestro último tercio, toca en nuestra área, remata o marca (Opta). La misma jugada no se cuenta dos veces. La referencia: los partidos anteriores sumados, en porcentaje. Menos es mejor.",
        }]
      : []),
    ...(cRep
      ? [{ etiqueta: "Repliegue tras perder", valor: cRep.valor, base: cRep.nota ?? "", ref: refTexto(cRep.num, refRep, (x) => `${x.toFixed(1).replace(".", ",")} s`, true, "mediana"), info: cRep.info ?? "" }]
      : []),
    ...(cEnc
      ? [{ etiqueta: "Encima del balón a los 3 s", valor: `${Math.round(cEnc.num ?? 0)} %`, base: `${cEnc.valor} pérdidas, 2 o más a menos de 5 m`, ref: refTexto(cEnc.num, refEnc, (x) => `${Math.round(x)} %`, false), info: cEnc.info ?? "", mas: true }]
      : []),
  ];
  /* 25/12/2026 (ronda 2, fútbol): «¿cuesta caro romperla?» matiza toda la pantalla: sube en una línea junto a la forma rota. */
  const ctl = useMemo(() => {
    const todos = [an, ...prev.map((x) => x.a)].map(controlCastigo);
    const suma = (k: "rota" | "entera") => todos.reduce((s, c) => ({ n: s.n + c[k].n, ultimo: s.ultimo + c[k].ultimo }), { n: 0, ultimo: 0 });
    return { rota: suma("rota"), entera: suma("entera"), partidos: todos.length };
  }, [an, prev]);
  const titularPartido =
    rots.length > 0
      ? `El rival castigó ${castTotal} de ${rots.length} roturas${grupos[0] ? `; lo que más se repite: ${nombreRotura(grupos[0].rs[0])} ${faseEnFrase(grupos[0].rs[0].fase)}` : ""}`
      : null;

  const tarjeta = (t: string, v: number | null, u: number | null, unidad = "m", obj?: number, alReves = false, extra?: { texto?: string; pie?: string }) => {
    const rota = v != null && u != null && (alReves ? v < u : v > u);
    return (
      <div className={`rounded-2xl border p-3 ${rota ? "border-red-400/50 bg-red-500/10" : "border-white/10 bg-white/[0.03]"}`}>
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">{t}</div>
        <div className={`mt-1 text-2xl font-extrabold tabular-nums ${rota ? "text-red-300" : "text-white"}`}>
          {extra?.texto ?? (v == null ? "·" : Math.round(v))}
          {unidad && <span className="ml-1 text-sm font-medium text-white/50">{unidad}</span>}
        </div>
        {(obj != null || u != null) && <div className="text-[11px] text-white/50">{obj != null ? `objetivo ${alReves ? "≥" : "≤"} ${obj}` : ""}{u != null ? `${obj != null ? " · " : ""}roto ${alReves ? "<" : ">"} ${u}` : ""}</div>}
        {extra?.pie && <div className="text-[11px] leading-snug text-white/50">{extra.pie}</div>}
      </div>
    );
  };
  const minuto = Math.floor(it.s / 60);
  /* La lista: las de riesgo asumido aparte (en «Todas, por minuto» se queda el orden por minuto). */
  const normales = todas ? lista : lista.filter((r) => !de(r).riesgo);
  const conRiesgo = todas ? [] : lista.filter((r) => de(r).riesgo);
  const fila = (r: Rotura, num: number) => (
            <li key={`${r.parte}-${r.desde}-${r.que}`} className={`flex flex-wrap items-center gap-2 rounded-xl border border-white/10 px-3 py-2 ${de(r).riesgo ? "opacity-80" : ""}`} style={{ borderLeft: `3px solid ${NIVEL_COLOR[de(r).cas.nivel]}` }}>
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-white/10 px-1 text-[11px] font-bold tabular-nums text-white/80" aria-label={`Número ${num}`}>{num}</span>
              <span className="font-mono text-sm font-bold tabular-nums">{Math.floor(r.desde / 60) + 1}′</span>
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR_FASE[r.fase] }} />
              <span className="text-sm text-white/85">
                {nombreRotura(r)}: {r.que === "detras" ? `${r.peor} de 10 por detrás a los 5 s` : `${Math.round(r.peor)} m · ${Math.max(1, Math.round(r.hasta - r.desde))} s`}{r.lado !== "centro" ? ` · balón ${r.lado === "izquierda" ? "a la izquierda" : "a la derecha"}` : ""}
              </span>
              <span className="rounded-full border border-white/15 px-1.5 text-[11px] tabular-nums text-white/65" title="Gravedad de 0 a 100, escala fija">
                gravedad {de(r).grav}
              </span>
              <span className="basis-full text-[13px] leading-snug">
                {de(r).riesgo && <span className="mr-1.5 rounded-full border border-white/20 px-1.5 text-[11px] text-white/60">riesgo asumido</span>}
                {de(r).cas.nivel > 0 && de(r).cas.repetida ? (
                  <span className="text-white/55">La misma jugada que otra rotura ya contada ({de(r).cas.texto}).</span>
                ) : de(r).cas.nivel > 0 ? (
                  <b className={NIVEL_TEXTO[de(r).cas.nivel]}>→ Lo castigan: {de(r).cas.texto}.</b>
                ) : (
                  <span className="text-white/55">Sin consecuencia.</span>
                )}
                <span className="text-white/60"> Empieza {de(r).disp.texto}.</span>
                {de(r).resp ? <span className="text-white/75"> Abre la forma: {quien(de(r).resp!)}.</span> : null}
              </span>
              <span className="ml-auto flex items-center gap-2">
                <button type="button" onClick={() => ve(r)} className="rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-white/80 hover:bg-white/10">
                  Ver en 2D
                </button>
                <VideoOpta evento={{ partido: doc.partido, fecha, parte: r.parte, segundo: Math.round(r.desde) }} etiqueta="▶ Vídeo" descripcion={`${nombreRotura(r)}, ${Math.floor(r.desde / 60) + 1}′`} />
                <Link href={hrefCodingPartido(fecha, jornadaDoc, { parte: r.parte, s: r.desde - 3 })} title={`El coding del partido: busca el ${Math.floor(r.desde / 60) + 1}′ de la ${r.parte}.ª parte`} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-white/80 hover:bg-white/10">
                  <Clapperboard size={12} aria-hidden />
                  Coding
                </Link>
              </span>
            </li>
  );
  const base4 = r4 ? `mediana · def. organizada, ${Math.round(r4.segundos / 60)}′` : undefined;

  return (
    /* 25/12/2026 (ronda 2, móvil: «el campo a 1.100 px, detrás de tres tarjetas largas»): por debajo de lg, el campo con su reproductor sube justo tras el titular; luego «Para el vídeo del lunes» y las cifras. En escritorio, el orden de siempre. */
    <div className="flex min-w-0 flex-col gap-5">
      {/* 25/12/2026 (expertos): el titular de una línea, lo que se repite (lo de la charla del lunes) y 4 cifras; luego el campo. */}
      {titularPartido && (
        <div className="order-1 flex min-w-0 flex-wrap items-center gap-2 lg:order-none">
          <h2 className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg">{titularPartido}</h2>
          <InfoTip etiqueta="De dónde salen las cifras">
            Este partido · GPS de los nuestros (±4 m) y Opta. Un solo partido: tendencia, no regla. El rival sólo sale donde toca el balón (Opta). La raya de cada cifra es la mediana de {nombres || "los partidos anteriores"}.
          </InfoTip>
        </div>
      )}
      <div className="order-3 min-w-0 lg:order-none">
        <Patrones doc={doc} fecha={fecha} jornada={jornadaDoc} an={an} grupos={grupos} prev={prev} nombres={nombres} nombreCorto={nombreCorto} ve={ve} />
      </div>
      {cabecera.length > 0 && (
        <div className="order-4 min-w-0 space-y-2 lg:order-none">
          <CifrasCabecera cifras={cabecera} />
          {ctl.rota.n > 0 && ctl.entera.n > 0 && (
            <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[13px] leading-snug text-white/85">
              <span className="min-w-0">
                <b className="text-white">¿Cuesta caro romperla?</b> Con la forma rota, el rival llegó a nuestro último tercio en el <b className="text-white">{pct(ctl.rota.ultimo, ctl.rota.n)} %</b> de las jugadas; con la forma entera, en el <b className="text-white">{pct(ctl.entera.ultimo, ctl.entera.n)} %</b>
                {pct(ctl.entera.ultimo, ctl.entera.n) > 0 && pct(ctl.rota.ultimo, ctl.rota.n) > pct(ctl.entera.ultimo, ctl.entera.n)
                  ? ` → romperla multiplica por ${(pct(ctl.rota.ultimo, ctl.rota.n) / pct(ctl.entera.ultimo, ctl.entera.n)).toFixed(1).replace(".", ",")} la llegada.`
                  : " → romperla no se ha pagado más: en la charla, lo castigado (los patrones), no el porcentaje roto."}
              </span>
              <InfoTip etiqueta="De dónde sale: ¿cuesta caro romperla?">
                {ctl.partidos === 1 ? "Este partido" : `Este partido y ${nombres}, ${ctl.partidos} partidos sumados`}: {ctl.rota.ultimo} de {ctl.rota.n} jugadas con la forma rota y {ctl.entera.ultimo} de {ctl.entera.n} con la forma entera. Por jugada: cada rotura una vez (sin las que comparten jugada ni las de riesgo asumido) frente a tramos sin ninguna medida rota de la misma duración, en defensa organizada o tras perder; sólo las que empiezan con el balón fuera de nuestro último tercio.{ctl.entera.n < 25 ? " Pocas jugadas con la forma entera: tendencia." : ""} El detalle, al final de la pantalla.
              </InfoTip>
            </p>
          )}
        </div>
      )}

      {/* 14/12/2026 (2.ª vuelta, móvil a 390 px): una columna y min-w-0, para que el 2D y las tarjetas no se salgan. */}
      <div className={`order-2 grid grid-cols-1 gap-5 lg:order-none ${verVideo && conVideo ? "" : "xl:grid-cols-[minmax(0,1fr)_380px]"}`}>
        <div className="min-w-0 space-y-3">
          {/* 27/12/2026 (análisis: «nueve píldoras sueltas en tres filas a 390 px»): parte y fase, dos Segmentos del kit; Rival y Vídeo a la vez, interruptores aparte. */}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {conDatos.length > 1 && (
              <Segmentos
                etiqueta="Parte"
                valor={String(parte)}
                onCambia={(v) => { setParte(Number(v)); setN(0); setVivo(true); }}
                opciones={conDatos.map((p) => ({ k: String(p), t: p === 1 ? "1.ª parte" : "2.ª parte" }))}
              />
            )}
            <div className="min-w-0 max-w-full">
              <Segmentos
                etiqueta="Fase que se ve en el campo"
                valor={String(filtro)}
                onCambia={(v) => setFiltro(Number(v))}
                opciones={FILTROS.map((f) => ({
                  k: String(f.v),
                  t: (
                    <>
                      {f.v ? <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: COLOR_FASE[f.v] }} aria-hidden /> : null}
                      {f.t}
                    </>
                  ),
                }))}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button type="button" onClick={() => setVerRival((v) => !v)} className={`rounded-full border px-3 py-1 ${verRival ? "border-[#E5484D]/60 bg-[#E5484D]/15 text-white" : "border-white/15 text-white/60"}`}>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#E5484D]" />
              Rival (Opta, estimado)
            </button>
            {conVideo && (
              <button type="button" onClick={() => {
                  /* A ×4 o más el vídeo no da abasto: al encenderlo, a ×1. */
                  if (!verVideo) setVel(1);
                  setVerVideo((v) => !v);
                }} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${verVideo ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/60"}`}>
                <Film size={14} aria-hidden /> Vídeo a la vez
              </button>
            )}
            {verVideo && conVideo && (
              <details className="relative">
                <summary className="cursor-pointer list-none rounded-full border border-white/15 px-2.5 py-1 text-sm text-white/70" aria-label="Ajustes del vídeo">
                  ⋯
                </summary>
                <div className="siempre-oscuro absolute left-0 z-20 mt-2 w-64 space-y-2 rounded-xl border border-white/15 p-3 text-xs text-white/75" style={{ background: "#0B0F14" }}>
              <span className="inline-flex items-center gap-1 text-xs text-white/60">
                Sincronía
                <button type="button" aria-label="Rótulos antes" onClick={() => cambiaAjuste(-0.5)} className="rounded-full border border-white/15 px-2">
                  −
                </button>
                <span className="tabular-nums">{ajuste > 0 ? "+" : ""}{ajuste.toFixed(1).replace(".", ",")} s</span>
                <button type="button" aria-label="Rótulos después" onClick={() => cambiaAjuste(0.5)} className="rounded-full border border-white/15 px-2">
                  +
                </button>
              </span>
                  <p>Si el 2D y el vídeo no van a la par, ajusta la sincronía (se recuerda en este aparato).</p>
                </div>
              </details>
            )}
            {verRival && (
              <span className="cursor-help text-[11px] text-white/45 underline decoration-dotted" title="Cada rival que toca el balón sale en el sitio de su toque (Opta) y, entre dos toques suyos a menos de 8 s, por la recta que los une; se apaga 6 s después. No es su posición: los que no tocan el balón no salen.">
                ¿Cómo se pinta el rival?
              </span>
            )}
          </div>
          <Pizarra
            key={`${doc.partido}-${parte}`}
            doc={doc}
            prep={prep}
            parte={parte}
            n={n}
            onN={(k) => {
              setN(k);
              setVivo(true);
            }}
            juega={juega}
            setJuega={setJuega}
            vel={vel}
            setVel={setVel}
            filtro={filtro}
            verVideo={verVideo && conVideo}
            fuente={fuente}
            ajuste={ajuste}
            rivales={verRival ? rivales : null}
            roturas={enEsta}
            castigadas={enEsta.filter(esCastigada).map((r) => r.desde)}
            lineasTexto={F?.lineas ?? null}
            sel={sel}
            setSel={setSel}
            fecha={fecha}
            horaDe={reloj}
            onFallo={() => setFalloVideo(parte)}
            velGps={gpsPartido.vel}
          />
        </div>

        {/* xl:pr-14: el botón flotante de herramientas no tapa la columna de cifras (2.ª vuelta, fútbol y marketing). */}
        <aside className="min-w-0 space-y-3 xl:pr-14">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">{vivo || !r4 ? `En vivo · ${minuto + 1}′` : "El partido · defensa organizada"}</p>
            {vivo && r4 && (
              <button type="button" onClick={() => { setVivo(false); setJuega(false); }} className="ml-auto rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/70 hover:bg-white/10">
                Ver el resumen
              </button>
            )}
          </div>
          {!vivo && r4 ? (
            <div className="grid grid-cols-2 gap-2">
              {tarjeta("Entre líneas", r4.lineas, UMBRAL.lineas, "m", undefined, false, { pie: base4 })}
              {tarjeta("Largo del bloque", r4.longitud, UMBRAL.longitud, "m", undefined, false, { pie: base4 })}
              {tarjeta("Basculación", r4.basculacion, UMBRAL.basculacion, "m", undefined, false, { pie: base4 })}
              {perd && perd.n > 0
                ? tarjeta("Por detrás del balón", null, null, "", undefined, true, { texto: `${perd.n - perd.rotas} de ${perd.n}`, pie: `pérdidas con ${UMBRAL.detras} o más por detrás a los 5 s` })
                : tarjeta("Por detrás del balón", null, null, "")}
              {tarjeta("Ancho", r4.anchura, null, "m", undefined, false, { pie: base4 })}
              {tarjeta("Altura de la línea", r4.altura, null, "m", undefined, false, { pie: `los 4 más retrasados${cAlt ? ` · 2 centrales: ${cAlt.valor}` : ""}` })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {tarjeta("Entre líneas", F?.lineas ?? null, UMBRAL.lineas, "m")}
              {tarjeta("Largo del bloque", F?.longitud ?? null, it.fase === 4 ? UMBRAL.longitud : null, "m")}
              {tarjeta("Basculación", F?.basculacion ?? null, it.fase === 4 || it.fase === 5 ? UMBRAL.basculacion : null, "m")}
              {tarjeta("Por detrás del balón", F?.detras ?? null, it.fase === 5 ? UMBRAL.detras : null, "", undefined, true, F?.detras != null ? { texto: `${F.detras} de ${F.n}` } : undefined)}
              {tarjeta("Ancho", F?.anchura ?? null, null)}
              {tarjeta("Altura de la línea", F?.altura ?? null, null, "m", undefined, false, { pie: "los 4 más retrasados de campo, desde nuestra portería" })}
            </div>
          )}
          {/* 25/12/2026 (expertos): lo que salía arriba y no es de la charla, aquí, con su ⓘ. */}
          {!vivo && (top || cCen || gpsPartido.lentos.length > 0) && (
            <ul className="space-y-1.5 rounded-2xl border border-white/10 bg-white/[0.02] p-3 text-sm">
              {top && baseQuien > 0 && (
                <li className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <span className="text-white/60">Quien más abre la forma</span>
                  <b className="text-white">
                    <NombreJugador nombre={nombreLargo(top[0])} texto={nombreCorto(top[0])} />
                  </b>
                  <span className="min-w-0 tabular-nums text-white/60">{top[1]} de {baseQuien} castigadas{baseQuienTexto}</span>
                </li>
              )}
              {cCen && (
                <li className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <span className="text-white/60">Centrales separados</span>
                  <b className="tabular-nums text-white">{cCen.valor}</b>
                  <span className="text-white/60">{cCen.nota}</span>
                  {cCen.info && <InfoTip etiqueta="Cómo se lee: centrales separados">{cCen.info} Menos es mejor.</InfoTip>}
                </li>
              )}
              {gpsPartido.lentos.length > 0 && (
                <li className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <span className="text-white/60">Tardan en volver</span>
                  <span className="min-w-0 text-white/85">
                    {gpsPartido.lentos.map((x, i) => (
                      <span key={x.k}>
                        {i ? " · " : ""}
                        <b className="text-white">{(doc.jugadores[x.k]?.nombre ?? x.k).split(" ").slice(-1)[0]}</b> <span className="tabular-nums">{x.s.toFixed(1).replace(".", ",")} s</span>
                      </span>
                    ))}
                  </span>
                  <InfoTip etiqueta="Cómo se lee: tardan en volver">Mediana de segundos, tras perder y estando por delante del balón, hasta correr hacia atrás a más de 21 km/h (estimado con la posición del GPS). Sólo los que pasan de 2 s con 3 pérdidas o más. Menos es mejor.</InfoTip>
                </li>
              )}
            </ul>
          )}
          <p className="flex items-center gap-1 text-[11px] leading-snug text-white/50">
            {vivo || !r4 ? "El instante del reproductor; con balón parado, la forma no se juzga." : "Medianas del partido en defensa organizada; al reproducir, pasan al instante."}
            <InfoTip etiqueta="Cómo se leen las medidas del panel" lado="arriba">
              Roto: el umbral del entrenador a partir del cual se cuenta como rotura; menos es mejor. Basculación: lo que el centro del bloque se aleja del balón a lo ancho. Altura de la línea: los 4 más retrasados de campo, desde nuestra portería; «2 centrales» sólo mide a los dos defensas más centrados. Por detrás del balón: pérdidas con {UMBRAL.detras} o más por detrás a los 5 s.
            </InfoTip>
          </p>
        </aside>
      </div>

      <div className="order-5 min-w-0 space-y-5 lg:order-none">
      {/* 14/12/2026 (el analista): cuántas acciones hay en cada fase y en qué terminan, con la mediana de los anteriores. */}
      <AccionesPorFase doc={doc} fecha={fecha} previos={docsPrevios} nombres={nombres} irA={irA} />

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
        {/* 14/12/2026 (experto de fútbol): que la suma cuadre a la vista. */}
        <p className="mt-1.5 text-xs text-white/50">
          {castigadas.length} castigadas{riesgoN ? ` (${riesgoN} de riesgo asumido, al final)` : ""} + {sinCons.length} sin consecuencia{repetidas ? ` + ${repetidas} en la misma jugada que otra ya contada` : ""} = {filtradas.length}. Ordenadas por castigo y, dentro, por gravedad (0-100).
        </p>
        {/* 14/12/2026 (2.ª vuelta, análisis): numeradas en orden de lectura y las de riesgo asumido en su propio grupo. */}
        <ol className="mt-3 grid gap-2 md:grid-cols-2">
          {normales.slice(0, 60).map((r, i) => fila(r, i + 1))}
        </ol>
        {conRiesgo.length > 0 && (
          <>
            <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Riesgo asumido · del 85′ en adelante y perdiendo ({conRiesgo.length})</p>
            <ol className="mt-2 grid gap-2 md:grid-cols-2">
              {conRiesgo.slice(0, 20).map((r, i) => fila(r, Math.min(normales.length, 60) + i + 1))}
            </ol>
          </>
        )}
        {todas && lista.length > 60 && <p className="mt-2 text-xs text-white/50">Se ven las 60 primeras; filtra por tipo para el resto.</p>}
        {quedan > 0 && (
          <button type="button" onClick={() => setVerMas(true)} className="mt-2 rounded-full border border-white/15 px-3 py-1 text-xs text-white/80 hover:bg-white/10">
            Ver las {verSin ? sinCons.length : castigadas.length} {verSin ? "sin consecuencia" : "castigadas"}
          </button>
        )}
        {quienes.length > 0 && (
          <div className="mt-3">
            {/* 14/12/2026 (2.ª vuelta, análisis y marketing): cada uno con su base y a un toque de su ficha y su seguimiento. */}
            <p className="text-sm">
              <b className="text-white">Quién abre la forma</b> <span className="text-white/55">· en {baseQuien} castigadas{baseQuienTexto}</span>
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {quienes.slice(0, 8).map(([k, c]) => {
                const nom = nombreLargo(k);
                return (
                  <li key={k} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.03] px-2.5 py-1 text-xs text-white/85">
                    <b className="text-white">
                      <NombreJugador nombre={nom} texto={nombreCorto(k)} />
                    </b>
                    <span className="tabular-nums">
                      {c} de {baseQuien}
                    </span>
                    {nom && (
                      <Link href={`/individual?nombre=${encodeURIComponent(nom)}&pestana=seguimiento`} title={`El seguimiento de ${nom}`} className="text-white/55 underline decoration-white/30 underline-offset-2 hover:text-white">
                        seguimiento
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
            <details className="mt-1 text-xs text-white/45">
              <summary className="cursor-pointer text-white/55 hover:text-white/75">Qué se cuenta</summary>
              Sin las de riesgo asumido ni las de bloque largo (nombran al más adelantado y al último); una rotura puede tener varios jugadores, así que la suma pasa de {baseQuien}.
            </details>
          </div>
        )}
        <details className="mt-2 text-xs text-white/45">
          <summary className="cursor-pointer text-white/55 hover:text-white/75">Cómo se calcula</summary>
          Castigo: lo que hace el rival (Opta) desde que se rompe hasta 8 s después de cerrarse: marca, remata, toca en nuestra área, llega a nuestro último tercio o recibe entre nuestras líneas. Abre la forma: con el GPS del peor instante, el que más se separa de su línea (sólo si son 6 m o más, por el margen del GPS). Gravedad de 0 a 100 con escala fija (100 = el doble del umbral durante 20 s; tras perder, nadie por detrás), comparable entre partidos. Riesgo asumido: del 85′ en adelante y perdiendo; no cuenta en «Quién abre la forma» ni en los patrones. Las del mismo tipo a menos de 5 s cuentan como una.
        </details>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-2 text-sm font-semibold uppercase tracking-[0.14em] text-white/60">Sin balón: cada medida frente al umbral de rotura</h3>
          {previos.length > 0 && !verAnt && (
            <button type="button" onClick={() => setVerAnt(true)} className="ml-auto rounded-full border border-white/15 px-2.5 py-0.5 text-xs text-white/75 hover:bg-white/10">
              Frente a los anteriores ({nombres})
            </button>
          )}
          {verAnt && cargandoAnt && <span className="ml-auto text-xs text-white/50">Leyendo {nombres}…</span>}
        </div>
        <div className="mt-3">
          <BarrasObjetivo resumen={resumen} referencia={refFases} nombres={nombres} partidosRef={prevDocs.length} />
        </div>
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-white/60 hover:text-white/80">La tabla entera, por fase (con balón también)</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wider text-white/50">
                <tr>
                  <th className="py-1.5">Fase</th>
                  <th>Tiempo</th>
                  <th>Entre líneas (roto &gt; {UMBRAL.lineas})</th>
                  <th>Largo (roto &gt; {UMBRAL.longitud})</th>
                  <th>Ancho</th>
                  <th>Altura de la línea (desde nuestra portería)</th>
                  <th>Basculación (roto &gt; {UMBRAL.basculacion})</th>
                </tr>
              </thead>
              <tbody>
                {resumen.map((r) => {
                  /* 13/12/2026 (expertos): el objetivo sólo sin balón (defensa organizada, tras perder, ABP en contra); con balón, en gris y sin objetivo. */
                  const sinBalon = r.fase === 4 || r.fase === 5 || r.fase === 6;
                  const ant = refFases?.get(r.fase) ?? null;
                  const c = (k: "lineas" | "longitud" | "anchura" | "altura" | "basculacion", o?: number) => {
                    const v = r[k];
                    const a = ant?.[k] ?? null;
                    return (
                      <td className={`py-1.5 tabular-nums ${o != null && v != null && v > o ? "font-bold text-red-300" : o == null && !sinBalon ? "text-white/50" : "text-white/85"}`}>
                        {v == null ? "·" : `${Math.round(v)} m`}
                        {a != null && v != null && <span className="ml-1 text-[11px] font-normal text-white/50">({Math.round(a)}{o != null ? (v < a - 0.5 ? " ↓" : v > a + 0.5 ? " ↑" : "") : ""})</span>}
                      </td>
                    );
                  };
                  return (
                    <tr key={r.fase} className="border-t border-white/10">
                      <td className="py-1.5">
                        <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_FASE[r.fase] }} />
                        {NOMBRE_FASE[FASES[r.fase]]}
                      </td>
                      <td className="tabular-nums text-white/60">{Math.round(r.segundos / 60)}′</td>
                      {c("lineas", sinBalon ? UMBRAL.lineas : undefined)}
                      {c("longitud", r.fase === 4 ? UMBRAL.longitud : undefined)}
                      {c("anchura")}
                      {c("altura")}
                      {c("basculacion", r.fase === 4 || r.fase === 5 ? UMBRAL.basculacion : undefined)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-white/50">
            Medianas, segundo a segundo, con el balón en juego. Los umbrales de rotura (del entrenador) son de las fases sin balón; en rojo, la mediana pasa del umbral. Con balón, en gris: ahí se busca ocupar entre líneas.
            {refFases ? ` Entre paréntesis, ${nombres} (mediana de sus medianas); flecha: ↓ mejor, ↑ peor (menos es mejor).` : ""}
          </p>
        </details>
      </section>

      {/* «¿Cuesta caro romperla?» y el tiempo roto, al final (14/12/2026, experto de fútbol): con pocas jugadas, tendencia. */}
      <FrenteAnteriores actual={an} prev={prev} nombres={nombres} hayPrevios={previos.length > 0} ver={verAnt} pide={() => setVerAnt(true)} cargando={cargandoAnt} />
      </div>
    </div>
  );
}

/*
| EL REPRODUCTOR DE LA RÉPLICA (15/12/2026, 2.ª vuelta: «a trompicones»).
| Antes, un setInterval movía la décima (2 por segundo a ×1) y el vídeo la
| perseguía saltando. Ahora un reloj continuo (useRelojSala): con vídeo manda
| el vídeo; el 2D se interpola entre muestras y va a 60 fps; el resto de la
| pantalla (tarjetas, listas) sólo se entera cada medio segundo de partido.
*/
type Rivales = ReturnType<typeof rivalesDeOpta>;
function Pizarra({
  doc,
  prep,
  parte,
  n,
  onN,
  juega,
  setJuega,
  vel,
  setVel,
  filtro,
  verVideo,
  fuente,
  ajuste,
  rivales,
  roturas,
  castigadas,
  lineasTexto,
  sel,
  setSel,
  fecha,
  horaDe,
  onFallo,
  velGps,
}: {
  doc: DocReplica;
  prep: ReturnType<typeof analizaPartido>["prep"];
  parte: number;
  n: number;
  onN: (n: number) => void;
  juega: boolean;
  setJuega: (v: boolean | ((x: boolean) => boolean)) => void;
  vel: number;
  setVel: (v: number) => void;
  filtro: number;
  verVideo: boolean;
  fuente: FuenteVideo;
  ajuste: number;
  rivales: Rivales | null;
  roturas: Rotura[];
  castigadas: number[];
  lineasTexto: number | null;
  sel: string | null;
  setSel: (f: (v: string | null) => string | null) => void;
  fecha: string;
  horaDe: (s: number) => string;
  onFallo: () => void;
  /** Velocidad estimada por jugador y parte (lecturaReplica). */
  velGps: Record<string, Record<string, (number | null)[]>>;
}) {
  const P = doc.partes[String(parte)];
  const fases = doc.fase[String(parte)] ?? "";
  const ini = P.ini;
  const fin = P.ini + (P.pasos - 1) / doc.hz;
  /* 25/12/2026 (ronda 2, marketing: «a 390 px los dorsales no se leen»): por debajo de 640 px, fichas y dorsales al 170 %. */
  const K = useEstrecho(640) ? 1.7 : 1;
  const rel = useRelojSala({ fuente, usarVideo: verVideo, desde: ini, hasta: fin, inicio: ini + n / doc.hz, ajuste, ritmo: vel, marcha: juega, onFin: () => setJuega(false), arrancaSolo: false });
  useEffect(() => {
    if (rel.fallo) onFallo();
  }, [rel.fallo, onFallo]);
  const { enganchaVideo } = rel;
  const t = rel.t;
  const f = Math.max(0, Math.min(P.pasos - 1, (t - ini) * doc.hz));
  const paso = Math.round(f);

  /* El padre pide un salto (momentos clave, ±10 s, la línea): se sigue. Y se le cuenta por dónde va cada medio segundo. */
  const contado = useRef(n);
  useEffect(() => {
    if (n !== contado.current) {
      contado.current = n;
      rel.salta(ini + n / doc.hz);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  useEffect(() => {
    if (Math.abs(paso - contado.current) >= (juega ? Math.max(1, doc.hz / 2) : 1)) {
      contado.current = paso;
      onN(paso);
    }
    /* Con filtro de fase, al salir de la fase se salta a la siguiente jugada de esa fase. */
    if (juega && filtro && Number(fases[paso] ?? 0) !== filtro) {
      let k = paso + 1;
      while (k < P.pasos && Number(fases[k]) !== filtro) k++;
      if (k >= P.pasos) setJuega(false);
      else rel.salta(ini + k / doc.hz);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paso]);
  const pide = (k: number) => onN(Math.max(0, Math.min(P.pasos - 1, Math.round(k))));
  /* 25/12/2026 (marketing: «en el móvil el 2D mide 230 px y los dorsales no se leen»): pantalla completa, en horizontal si el aparato deja. */
  const marco = useRef<HTMLDivElement>(null);
  const pantallaCompleta = () => {
    const el = marco.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    void el
      .requestFullscreen?.()
      .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.("landscape"))
      .catch(() => undefined);
  };
  /*
  | 30/12/2026 (radar semanal): en pausa, una ficha solapada se puede apartar
  | SÓLO para la imagen que se exporta; el dato no cambia. Los desplazamientos
  | van atados al momento (parte y paso): al reanudar o al cambiar de momento
  | dejan de valer solos, sin efectos que los borren.
  */
  const claveMomento = `${parte}:${paso}`;
  const [apartes, setApartes] = useState<{ clave: string; d: Record<string, [number, number]> }>({ clave: "", d: {} });
  const desplaz = !juega && apartes.clave === claveMomento ? apartes.d : {};
  /* 30/12/2026: el campo, como en la tele (girado si en el vídeo atacamos a la izquierda). */
  const tele = useComoTele(doc.partido, parte);
  const nApartes = Object.keys(desplaz).length;
  const arrastreFicha = useRef<{ id: string; x0: number; y0: number; d0: [number, number]; movido: boolean; svg: SVGSVGElement } | null>(null);
  const acabaDeMover = useRef(false);
  const aSvg = (svg: SVGSVGElement, cx: number, cy: number): [number, number] | null => {
    const m = svg.getScreenCTM();
    if (!m) return null;
    const q = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return [q.x, q.y];
  };
  const empiezaAparte = (e: React.PointerEvent<SVGGElement>, id: string) => {
    if (juega) return;
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const q = aSvg(svg, e.clientX, e.clientY);
    if (!q) return;
    arrastreFicha.current = { id, x0: q[0], y0: q[1], d0: desplaz[id] ?? [0, 0], movido: false, svg };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const mueveAparte = (e: React.PointerEvent<SVGGElement>) => {
    const a = arrastreFicha.current;
    if (!a) return;
    const q = aSvg(a.svg, e.clientX, e.clientY);
    if (!q) return;
    const dx = q[0] - a.x0;
    const dy = q[1] - a.y0;
    if (!a.movido && Math.hypot(dx, dy) < 4) return;
    a.movido = true;
    /* Con el campo girado, el arrastre va al revés dentro de la lámina. */
    const g = tele.espejo ? -1 : 1;
    const nuevo: [number, number] = [a.d0[0] + g * dx, a.d0[1] + g * dy];
    setApartes((prev) => ({ clave: claveMomento, d: { ...(prev.clave === claveMomento ? prev.d : {}), [a.id]: nuevo } }));
  };
  const sueltaAparte = () => {
    const a = arrastreFicha.current;
    arrastreFicha.current = null;
    if (a?.movido) acabaDeMover.current = true;
  };
  /** Un toque que no ha sido arrastre: el de siempre (marcar la ficha). */
  const fueToque = () => {
    if (!acabaDeMover.current) return true;
    acabaDeMover.current = false;
    return false;
  };
  const devuelveApartes = () => setApartes({ clave: "", d: {} });
  const deApartar = (id: string) => ({
    onPointerDown: (e: React.PointerEvent<SVGGElement>) => empiezaAparte(e, id),
    onPointerMove: mueveAparte,
    onPointerUp: sueltaAparte,
    onPointerCancel: sueltaAparte,
    style: { cursor: juega ? "pointer" : "grab", touchAction: juega ? undefined : ("none" as const) },
  });

  /* Acabada la parte, «Ver» vuelve a empezar (la marcha la lleva el padre). Al reanudar, lo apartado se olvida. */
  const alterna = () => {
    if (!juega && rel.acabada) pide(0);
    if (!juega) devuelveApartes();
    setJuega((v) => !v);
  };

  useTeclasSala({
    Espacio: alterna,
    ArrowRight: () => pide(f + 5 * doc.hz),
    ArrowLeft: () => pide(f - 5 * doc.hz),
    n: () => {
      const sig = castigadas.filter((s) => s - 2 > t + 0.5).sort((a, b) => a - b)[0];
      if (sig != null) {
        pide((sig - 2 - ini) * doc.hz);
        setJuega(true);
      }
    },
  });

  /* Los nuestros, interpolados entre muestras (y su estela de 4 s). */
  const puesto = (k: string) => doc.jugadores[k]?.puesto ?? null;
  const once: { k: string; p: Punto }[] = [];
  const estelas: { k: string; pts: Punto[]; vs: (number | null)[] }[] = [];
  for (const k of Object.keys(prep.pos)) {
    const arr = prep.pos[k]?.[String(parte)] ?? [];
    const p = enMedio(arr, f);
    if (!p) continue;
    once.push({ k, p });
    const pts: Punto[] = [];
    const vs: (number | null)[] = [];
    const vk = velGps[k]?.[String(parte)] ?? [];
    for (let i = Math.max(0, Math.floor(f) - 4 * doc.hz); i <= Math.floor(f); i++)
      if (arr[i]) {
        pts.push(arr[i]!);
        vs.push(vk[i] ?? null);
      }
    pts.push(p);
    vs.push(vk[paso] ?? null);
    if (pts.length > 1) estelas.push({ k, pts, vs });
  }
  const campo = once.filter((j) => puesto(j.k) !== "Goalkeeper");
  const casco = envolvente(campo.map((j) => j.p));
  const xMedia = (pu: string) => {
    const xs = campo.filter((j) => puesto(j.k) === pu).map((j) => j.p[0]);
    return xs.length >= 2 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const xDef = xMedia("Defender");
  const xMed = xMedia("Midfielder");
  const balon = balonEn(prep.balon[String(parte)] ?? [], t);
  const fase = Number(fases[paso] ?? 0);
  const rivalesAhora = rivales ? rivalesEn(rivales.porParte.get(parte), t) : [];
  const rotaAhora = roturas.find((r) => t >= r.desde && t <= r.hasta) ?? null;
  /* Sobre el vídeo, un dato vivo según la fase (expertos): tras perder, cuántos hay por detrás del balón; defendiendo, metros entre líneas. */
  let fichaVivo: MomentoTV | null = null;
  if (fase === 5 && balon) {
    const detras = campo.filter((j) => j.p[0] < balon[0]).length;
    let ini2 = paso;
    while (ini2 > 0 && Number(fases[ini2 - 1] ?? 0) === 5) ini2--;
    fichaVivo = { t: ini + ini2 / doc.hz, dur: 99, nombre: "Tras perder", cifra: `${detras} de ${campo.length}`, nota: `por detrás del balón (mínimo 8, criterio del analista) · ${Math.max(0, (paso - ini2) / doc.hz).toFixed(0)} s`, acento: detras >= 8 ? "#2FBF71" : "#F2A93B" };
  } else if (fase === 4 && xDef != null && xMed != null) {
    const m = Math.abs(xMed - xDef) * (doc.campo.largo / 100);
    let ini2 = paso;
    while (ini2 > 0 && Number(fases[ini2 - 1] ?? 0) === 4) ini2--;
    fichaVivo = { t: ini + ini2 / doc.hz, dur: 99, nombre: "Entre líneas", cifra: `${Math.round(m)} m`, nota: `rota si pasa de ${UMBRAL.lineas} m`, acento: m <= UMBRAL.lineas ? "#2FBF71" : "#F2A93B" };
  }

  const pizarra = (
    <div id="replica-2d" className="relative overflow-hidden rounded-2xl">
      <Cesped etiqueta={`Réplica, minuto ${Math.floor(t / 60) + 1}`} comoTele={tele}>
        {casco.length >= 3 && <polygon points={casco.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} fill={COLOR_FASE[fase] ?? "#ffffff"} fillOpacity={0.12} stroke={COLOR_FASE[fase] ?? "#ffffff"} strokeOpacity={0.6} strokeWidth={2} strokeDasharray="8 6" />}
        {xDef != null && <line x1={sx(xDef)} x2={sx(xDef)} y1={0} y2={680} stroke="#E8A33D" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="4 6" />}
        {xMed != null && <line x1={sx(xMed)} x2={sx(xMed)} y1={0} y2={680} stroke="#4F8FE8" strokeOpacity={0.55} strokeWidth={2} strokeDasharray="4 6" />}
        {xDef != null && xMed != null && lineasTexto != null && (
          <text x={(sx(xDef) + sx(xMed)) / 2} y={22 * K} textAnchor="middle" fontSize={20 * K} fontWeight={800} fill={lineasTexto > UMBRAL.lineas ? "#FF8A8A" : "rgba(255,255,255,0.8)"}>
            {Math.round(lineasTexto)} m entre líneas
          </text>
        )}
        {estelas.map((e) => {
          const [ddx, ddy] = desplaz[`n:${e.k}`] ?? [0, 0];
          return <EstelaVel key={`e${e.k}`} pts={e.pts.map(([x, y]) => [sx(x) + ddx, sy(y) + ddy] as [number, number])} vs={e.vs} ancho={sel === e.k ? 5 : 3} />;
        })}
        {once.map((j) => {
          const J = doc.jugadores[j.k];
          const portero = J?.puesto === "Goalkeeper";
          const marcado = sel === j.k;
          const [ddx, ddy] = desplaz[`n:${j.k}`] ?? [0, 0];
          const cx = sx(j.p[0]) + ddx;
          const cy = sy(j.p[1]) + ddy;
          return (
            <g key={j.k} onClick={() => fueToque() && setSel((v) => (v === j.k ? null : j.k))} {...deApartar(`n:${j.k}`)}>
              <circle cx={cx} cy={cy} r={15 * K} fill={portero ? "#2FBF71" : "#F4F1EA"} stroke={marcado ? "#C8A96B" : "#0B0F14"} strokeWidth={marcado ? 4 : 2.5} />
              <text x={cx} y={cy + 5.5 * K} textAnchor="middle" fontSize={14 * K} fontWeight={800} fill="#0B0F14">
                {J?.dorsal ?? ""}
              </text>
              {marcado && J && (
                <text x={cx} y={cy - 22 * K} textAnchor="middle" fontSize={17 * K} fontWeight={800} fill="#ffffff" stroke="#0B0F14" strokeWidth={4} paintOrder="stroke">
                  {J.nombre.split(" ").slice(-1)[0]}
                  {(() => {
                    const v = velGps[j.k]?.[String(parte)]?.[paso];
                    return v != null ? ` · ≈${Math.round(v)} km/h` : "";
                  })()}
                </text>
              )}
              <title>{J?.nombre}</title>
            </g>
          );
        })}
        {rivales &&
          rivalesAhora.map((r) => {
            const [ddx, ddy] = desplaz[`r:${r.id}`] ?? [0, 0];
            return (
              <g key={`r${r.id}`} opacity={r.vida} onClick={() => void fueToque()} {...deApartar(`r:${r.id}`)}>
                <circle cx={sx(r.x) + ddx} cy={sy(r.y) + ddy} r={14 * K} fill="#E5484D" stroke="#FFFFFF" strokeWidth={2} strokeDasharray="5 4" />
                <text x={sx(r.x) + ddx} y={sy(r.y) + ddy + 5 * K} textAnchor="middle" fontSize={13 * K} fontWeight={800} fill="#FFFFFF">
                  {rivales.dorsal.get(r.id) ?? ""}
                </text>
                <title>{`${rivales.nombre.get(r.id) ?? "Rival"} · dónde tocó el balón (Opta), estimado`}</title>
              </g>
            );
          })}
        {balon && <circle cx={sx(balon[0])} cy={sy(balon[1])} r={8 * Math.sqrt(K)} fill="#FFD84D" stroke="#0B0F14" strokeWidth={2} />}
      </Cesped>
      {rotaAhora && !verVideo && <AvisoTV key={`a-${rotaAhora.desde}`} texto={`Forma rota · ${nombreRotura(rotaAhora)}`} color="#FF5A5A" />}
      {rotaAhora && t - rotaAhora.desde < 0.9 && <Destello key={`d-${rotaAhora.desde}`} />}
    </div>
  );

  return (
    <div ref={marco} className="min-w-0 space-y-2 [&:fullscreen]:overflow-y-auto [&:fullscreen]:bg-[#05080B] [&:fullscreen]:p-3">
      {/* Con vídeo: vídeo y 2D lado a lado (expertos); en el móvil, uno debajo del otro. */}
      <div className={verVideo ? "grid gap-3 lg:grid-cols-2 lg:items-center" : ""}>
        {verVideo && (
          <div className="siempre-oscuro relative aspect-video w-full overflow-hidden rounded-2xl" style={{ background: "#05080B" }}>
            <video ref={enganchaVideo} playsInline muted preload="auto" className="absolute inset-0 h-full w-full object-contain" onClick={alterna} />
            {rotaAhora && <AvisoTV key={`v-${rotaAhora.desde}`} texto={`Forma rota · ${nombreRotura(rotaAhora)}`} color="#FF5A5A" />}
            {fichaVivo && <FichaDatoTV m={fichaVivo} />}
            {vel > 4 && juega && <p className="absolute inset-x-0 bottom-3 text-center text-xs text-white/70">A ×{vel} el vídeo espera: se coloca al pausar.</p>}
          </div>
        )}
        {pizarra}
      </div>
      {/* Mandos en una sola fila. */}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Atrás 10 s" onClick={() => pide(f - 10 * doc.hz)} className="rounded-full border border-white/15 p-2 text-white/80 hover:bg-white/10">
          <SkipBack size={16} />
        </button>
        <button type="button" aria-label={juega ? "Pausa" : "Reproducir"} onClick={alterna} className="rounded-full bg-[#C8A96B] p-2.5 text-[#0B0F14]">
          {juega ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button type="button" aria-label="Adelante 10 s" onClick={() => pide(f + 10 * doc.hz)} className="rounded-full border border-white/15 p-2 text-white/80 hover:bg-white/10">
          <SkipForward size={16} />
        </button>
        <span className="ml-2 font-mono text-lg font-bold tabular-nums">{horaDe(t)}</span>
        <span className="text-sm text-white/55">{fase ? NOMBRE_FASE[FASES[fase]] : "balón parado"}</span>
        {castigadas.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const sig = castigadas.filter((s) => s - 2 > t + 0.5).sort((a, b) => a - b)[0];
              if (sig != null) {
                pide((sig - 2 - ini) * doc.hz);
                setJuega(true);
              }
            }}
            className="rounded-full border border-red-400/40 px-2.5 py-1 text-xs text-red-200 hover:bg-red-500/10"
            title="La siguiente rotura que el rival castigó en esta parte (tecla N)"
          >
            Siguiente castigada ›
          </button>
        )}
        <button type="button" onClick={pantallaCompleta} aria-label="Pantalla completa" title="Pantalla completa (en el móvil, en horizontal)" className="rounded-full border border-white/15 p-2 text-white/80 hover:bg-white/10">
          <Maximize2 size={14} aria-hidden />
        </button>
        <span className="ml-auto flex gap-1">
          {[1, 2, 4, 8, 16].map((v) => (
            <button key={v} type="button" onClick={() => setVel(v)} className={`rounded-md border px-2 py-0.5 text-xs ${vel === v ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/55"}`}>
              ×{v}
            </button>
          ))}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${P.pasos} 34`}
        preserveAspectRatio="none"
        className="block h-9 w-full cursor-pointer rounded-lg bg-white/[0.04]"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          pide(((e.clientX - r.left) / r.width) * (P.pasos - 1));
        }}
        role="slider"
        aria-label="Momento del partido"
        aria-valuemin={0}
        aria-valuemax={P.pasos - 1}
        aria-valuenow={paso}
      >
        {Array.from({ length: Math.ceil(P.pasos / doc.hz) }, (_, s2) => {
          const fz = Number(fases[s2 * doc.hz] ?? 0);
          return fz ? <rect key={s2} x={s2 * doc.hz} y={10} width={doc.hz} height={14} fill={COLOR_FASE[fz]} opacity={filtro && filtro !== fz ? 0.15 : 0.7} /> : null;
        })}
        {roturas.map((r, i) => (
          <rect key={`r${i}`} x={(r.desde - P.ini) * doc.hz} y={0} width={Math.max(doc.hz * 2, (r.hasta - r.desde) * doc.hz)} height={7} fill="#FF5A5A" />
        ))}
        {castigadas.map((s2, i) => (
          <rect key={`c${i}`} x={(s2 - P.ini) * doc.hz - P.pasos / 600} y={26} width={Math.max(4, P.pasos / 300)} height={8} fill="#FFD84D" />
        ))}
        <rect x={f - 1} y={0} width={Math.max(3, P.pasos / 400)} height={34} fill="#ffffff" />
      </svg>
      {!juega && (
        <div className="flex flex-wrap items-center gap-2" data-export-hide="">
          {nApartes > 0 ? (
            <>
              <Pastilla color="#E5B23A" titulo="Sólo cambia la imagen que se exporta; las posiciones del GPS y de Opta no se tocan">
                {nApartes === 1 ? "1 ficha apartada sólo para la imagen" : `${nApartes} fichas apartadas sólo para la imagen`}
              </Pastilla>
              <button type="button" onClick={devuelveApartes} className="rounded-full border border-white/15 px-2.5 py-1 text-xs text-white/80 hover:bg-white/10">
                Devolver a su sitio
              </button>
            </>
          ) : (
            <span className="text-xs text-white/50">En pausa: arrastra una ficha solapada para que se lea en la imagen exportada (el dato no cambia; al reanudar o cambiar de momento vuelve a su sitio).</span>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <VideoOpta evento={{ partido: doc.partido, fecha, parte, segundo: Math.round(t) }} etiqueta="Abrir en Opta" descripcion={`Réplica, ${horaDe(t)}`} />
        <span className="min-w-0 flex-1 basis-56 text-xs text-white/50">Rojo arriba: la forma se rompió; amarillo abajo: el rival la castigó. Pincha la línea para saltar; toca una ficha para ver su nombre y su velocidad.</span>
      </div>
      <div className="siempre-oscuro w-fit rounded-md px-2 py-1" style={{ background: "#0B0F14" }}>
        <LeyendaVel estimada />
      </div>
      <ChuletaTeclas
        teclas={[
          ["Espacio", "ver / pausa"],
          ["← →", "5 s atrás / adelante"],
          ["N", "siguiente castigada"],
        ]}
      />
    </div>
  );
}

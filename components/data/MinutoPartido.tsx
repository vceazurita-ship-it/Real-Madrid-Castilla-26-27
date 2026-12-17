"use client";

/**
 * EL TRAMO DEL PARTIDO: DESDE → HASTA (07/12/2026).
 *
 * El analista: «scroll de minutaje en el campograma de nuestro partido y que se
 * vean los datos hasta ese minuto; por defecto, los del partido completo». Y
 * después: «que se pueda mover y lógicamente se tenga en cuenta también desde
 * dónde inicio, no sólo se mueva el final».
 *
 * Va encima del cara a cara y del campo de Opta en «El partido». Una pista del
 * 0′ al final, con las dos partes y su añadido (la 2.ª arranca donde acabó el
 * añadido de la 1.ª, como en la Sala), y dos pulgares: DESDE y HASTA. Son dos
 * deslizadores nativos superpuestos (se mueven con las flechas del teclado y,
 * en el móvil, cada pulgar se coge por separado). Encima y debajo de la pista,
 * goles, cambios y tarjetas (los nuestros arriba): un toque abre el tramo desde
 * ahí hasta el final («desde el cambio»). Por defecto, 0′ → final: el partido
 * completo con las cifras oficiales. Las cuentas, en
 * `lib/data-analisis/minuto-a-minuto.ts`.
 */

import { ArrowLeftRight, Goal, PlayCircle, RotateCcw } from "lucide-react";

import { COMPARADO, ORO, tinta } from "@/components/data/graficas";
import { VerTramoSeguido, type SegmentoTramo } from "@/components/data/VideoTramo";
import { BASE_TRAMO, etiquetaMinuto, marcadorEntre, MUESTRA, normalizaTramo, SOLO_PARTIDO_COMPLETO, type HitoMinuto, type Minutaje } from "@/lib/data-analisis/minuto-a-minuto";
import { InfoTip } from "@/components/ui/kit";

/* Los pulgares miden 20 px: las marcas, el relleno y los rótulos van sobre su centro. */
const PULGAR = 20;
const izquierda = (f: number) => `calc(${PULGAR / 2}px + (100% - ${PULGAR}px) * ${Math.max(0, Math.min(1, f))})`;

export type Tramo = { desde: number; hasta: number };

function Marca({ h, color, alPulsar, nivel, fin }: { h: HitoMinuto; color: string; alPulsar: () => void; nivel: number; fin: number }) {
  const icono =
    h.tipo === "gol" ? (
      <Goal size={13} strokeWidth={2.4} style={{ color }} aria-hidden />
    ) : h.tipo === "cambio" ? (
      <ArrowLeftRight size={11} strokeWidth={2.4} style={{ color }} aria-hidden />
    ) : (
      <span aria-hidden className="block h-[10px] w-[7px] rounded-[1.5px]" style={{ background: h.tipo === "roja" ? "#E5484D" : "#F2C94C" }} />
    );
  return (
    <button
      type="button"
      onClick={alPulsar}
      title={`${h.reloj} · ${h.texto} (toca: desde aquí hasta el final)`}
      aria-label={`Tramo desde el ${h.reloj} hasta el final: ${h.texto}`}
      className="absolute flex h-5 w-5 after:absolute after:-inset-2 after:content-[''] after:rounded-full -translate-x-1/2 items-center justify-center rounded-full hover:bg-white/10"
      style={{ left: izquierda(h.t / Math.max(1, fin)), top: nivel * 14 }}
    >
      {icono}
    </button>
  );
}

/** Cada marca con su piso: sube uno si cae casi en el mismo minuto que la anterior (hasta tres pisos). */
function escalona(hitos: HitoMinuto[], fin: number): { h: HitoMinuto; nivel: number }[] {
  const out: { h: HitoMinuto; nivel: number }[] = [];
  for (const h of hitos) {
    const previa = out[out.length - 1];
    const junto = previa && h.t - previa.h.t < fin * 0.025;
    out.push({ h, nivel: junto ? (previa.nivel + 1) % 3 : 0 });
  }
  return out;
}

/** Las marcas de un equipo, escalonadas si caen casi en el mismo minuto (tres cambios en el 66′). */
function FilaMarcas({ hitos, fin, color, alIr, abajo }: { hitos: HitoMinuto[]; fin: number; color: string; alIr: (t: number) => void; abajo?: boolean }) {
  const colocadas = escalona(hitos, fin);
  const tope = colocadas.reduce((a, c) => Math.max(a, c.nivel), 0);
  const alto = colocadas.length ? 20 + tope * 14 : 8;
  return (
    <div className="relative" style={{ height: alto }}>
      {/* Las de arriba crecen hacia arriba (pegadas a la pista); las de abajo, hacia abajo. */}
      {colocadas.map(({ h, nivel: n }, i) => (
        <Marca key={`${h.t}-${i}`} h={h} fin={fin} color={color} nivel={abajo ? n : tope - n} alPulsar={() => alIr(Math.floor(h.t))} />
      ))}
    </div>
  );
}

/** Los tramos con nombre (los botones rápidos). */
function atajos(m: Minutaje): { clave: string; nombre: string; tramo: Tramo }[] {
  const out: { clave: string; nombre: string; tramo: Tramo }[] = [];
  if (m.segunda != null) {
    const s = Math.round(m.segunda);
    out.push({ clave: "p1", nombre: "1.ª parte", tramo: { desde: 0, hasta: s } });
    out.push({ clave: "p2", nombre: "2.ª parte", tramo: { desde: s, hasta: m.fin } });
  }
  /* Como la Sala de partido: los últimos 15 minutos de juego hasta el final. */
  out.push({ clave: "u15", nombre: "Últimos 15′", tramo: { desde: Math.max(0, m.fin - 15), hasta: m.fin } });
  out.push({ clave: "todo", nombre: "Partido completo", tramo: { desde: 0, hasta: m.fin } });
  return out;
}

/** «1.ª parte», «Del 60′ al 75′», «Del 66′ al final»: el nombre del tramo. */
export function nombreTramo(m: Minutaje, desde: number, hasta: number): string {
  const t = normalizaTramo(m, desde, hasta);
  if (t.completo) return "Partido completo";
  const con = atajos(m).find((a) => a.clave !== "todo" && a.clave !== "u15" && a.tramo.desde === t.desde && a.tramo.hasta === t.hasta);
  if (con) return con.nombre;
  if (t.desde <= 0) return `Hasta el ${etiquetaMinuto(m, t.hasta)}`;
  return `Del ${etiquetaMinuto(m, t.desde)} al ${t.hasta >= m.fin ? "final" : etiquetaMinuto(m, t.hasta)}`;
}

/** El tramo dentro de una frase: «la 1.ª parte», «del 60′ al 75′», «hasta el 45′», «el partido completo». */
export function tramoEnFrase(m: Minutaje, desde: number, hasta: number): string {
  const n = nombreTramo(m, desde, hasta);
  if (n === "Partido completo") return "el partido completo";
  if (/^\d\.ª parte$/.test(n)) return `la ${n}`;
  return n.charAt(0).toLowerCase() + n.slice(1);
}

const CLASE_RANGO =
  "pointer-events-none absolute inset-0 m-0 h-7 w-full appearance-none bg-transparent focus-visible:outline-none [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:cursor-grab [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-[#C8A96B] [&::-moz-range-track]:bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:cursor-grab [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#C8A96B] [&::-webkit-slider-thumb]:shadow-md focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-[#C8A96B] focus-visible:[&::-webkit-slider-thumb]:ring-offset-2";

export function MinutoPartido({
  m,
  desde,
  hasta,
  alCambiar,
  nombres,
  lectura,
  videos = [],
  seguido = [],
}: {
  m: Minutaje;
  /** El tramo elegido (tiempo de juego); 0 → `m.fin` es el partido completo. */
  desde: number;
  hasta: number;
  alCambiar: (tramo: Tramo) => void;
  /** El nombre corto de cada lado (local, visitante). */
  nombres: { L: string; V: string };
  /**
   * 07/12/2026 (jueces): con un tramo, una frase con sus cifras («Del 60′ al
   * 75′: 31 % de balón; 3 remates nuestros y 2 suyos; xG 0,10-0,06»), en el
   * sitio del párrafo de método, que pasa a «Cómo se cuenta ▾».
   */
  lectura?: { texto: string; tendencia: boolean; remates: number | null };
  /** El Event Log de Opta de estos minutos, con su vídeo (`urlsTramoEnOpta`): uno por parte si el tramo cruza el descanso (09/12/2026). */
  videos?: { etiqueta: string; url: string }[];
  /** El vídeo seguido del tramo (09/12/2026, components/data/VideoTramo.tsx). */
  seguido?: SegmentoTramo[];
}) {
  const t = normalizaTramo(m, desde, hasta);
  const nuestro = m.p.nuestro ?? "L";
  const otro = nuestro === "L" ? "V" : "L";
  const colorDe = (l: "L" | "V") => (l === nuestro ? ORO : COMPARADO);
  const enTramo = marcadorEntre(m, t.desde, t.hasta);
  const partido = marcadorEntre(m, 0, Infinity);
  const fSegunda = m.segunda != null ? m.segunda / m.fin : null;
  const fd = t.desde / m.fin;
  const fh = t.hasta / m.fin;
  const pon = (d: number, h: number) => alCambiar(normalizaTramo(m, d, h));
  const desdeAlFinal = (v: number) => pon(v, m.fin);
  /* Si los dos pulgares se juntan al final, el DESDE va encima para poder sacarlo hacia la izquierda. */
  const desdeArriba = t.desde >= m.fin - 3;

  return (
    <div className="mt-3 min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 pb-2.5 pt-2 sm:px-4" role="group" aria-label="Tramo del partido">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">Minuto a minuto · tramo</p>
        <p className="text-[15px] font-semibold leading-snug text-white" aria-live="polite">
          <span className="tabular-nums" style={{ color: t.completo ? undefined : ORO }}>
            {nombreTramo(m, t.desde, t.hasta)}
          </span>
          <span className="text-white/60"> · </span>
          {t.completo ? (
            <span className="tabular-nums">
              {nombres.L} {partido.L}-{partido.V} {nombres.V}
            </span>
          ) : (
            <span className="tabular-nums">
              {enTramo.L}-{enTramo.V} en el tramo
              <span className="font-normal text-white/60">
                {" "}
                · partido {nombres.L} {partido.L}-{partido.V} {nombres.V}
              </span>
            </span>
          )}
        </p>
      </div>
      <div className="mt-1.5 flex min-w-0 flex-wrap gap-1.5">
        {atajos(m).map((a) => {
          const activo = a.tramo.desde === t.desde && a.tramo.hasta === t.hasta;
          return (
            <button
              key={a.clave}
              type="button"
              aria-pressed={activo}
              onClick={() => pon(a.tramo.desde, a.tramo.hasta)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold ${
                activo ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/15 bg-white/[0.04] text-white/80 hover:text-white"
              }`}
            >
              {a.clave === "todo" && <RotateCcw size={13} aria-hidden className="text-[#C8A96B]" />}
              {a.nombre}
            </button>
          );
        })}
      </div>

      <div className="mt-1.5 min-w-0">
        <FilaMarcas hitos={m.hitos.filter((h) => h.lado === nuestro)} fin={m.fin} color={colorDe(nuestro)} alIr={desdeAlFinal} />
        <div className="relative h-7">
          {/* La pista: las dos partes y, en oro, el tramo elegido. */}
          <div className="pointer-events-none absolute top-1/2 flex h-2 -translate-y-1/2 gap-1" style={{ left: PULGAR / 2, right: PULGAR / 2 }} aria-hidden>
            {(fSegunda != null ? [[0, fSegunda], [fSegunda, 1]] : [[0, 1]]).map(([a, b]) => {
              const ini = Math.max(0, Math.min(1, (fd - a) / (b - a)));
              const fin = Math.max(0, Math.min(1, (fh - a) / (b - a)));
              return (
                <div key={a} className="relative h-full overflow-hidden rounded-full" style={{ flexGrow: b - a, flexBasis: 0, background: tinta(0.1) }}>
                  {fin > ini && <span className="absolute inset-y-0 rounded-full" style={{ left: `${ini * 100}%`, width: `${(fin - ini) * 100}%`, background: ORO, opacity: 0.85 }} />}
                </div>
              );
            })}
          </div>
          <input
            type="range"
            min={0}
            max={m.fin}
            step={1}
            value={t.desde}
            onChange={(e) => pon(Math.min(Number(e.target.value), t.hasta - 1), t.hasta)}
            aria-label="Desde el minuto"
            aria-valuetext={`Desde el ${etiquetaMinuto(m, t.desde)}`}
            className={`${CLASE_RANGO} ${desdeArriba ? "z-20" : "z-10"}`}
          />
          <input
            type="range"
            min={0}
            max={m.fin}
            step={1}
            value={t.hasta}
            onChange={(e) => pon(t.desde, Math.max(Number(e.target.value), t.desde + 1))}
            aria-label="Hasta el minuto"
            aria-valuetext={t.hasta >= m.fin ? "Hasta el final" : `Hasta el ${etiquetaMinuto(m, t.hasta)}`}
            className={`${CLASE_RANGO} ${desdeArriba ? "z-10" : "z-20"}`}
          />
        </div>
        <FilaMarcas hitos={m.hitos.filter((h) => h.lado === otro)} fin={m.fin} color={colorDe(otro)} alIr={desdeAlFinal} abajo />
        <div className="relative h-4 text-[11px] tabular-nums text-white/55" aria-hidden>
          <span className="absolute -translate-x-1/2" style={{ left: izquierda(0) }}>
            0′
          </span>
          {fSegunda != null && (
            <span className="absolute -translate-x-1/2" style={{ left: izquierda(fSegunda) }}>
              45′
            </span>
          )}
          <span className="absolute right-0">Final</span>
        </div>
      </div>

      {/* 07/12/2026 (jueces, los tres): a la vista, una línea; el método, plegado. */}
      {t.completo ? (
        /* 17/12/2026 (estilo visual común): el método, al ⓘ. */
        <p className="mt-1.5 flex items-center gap-1 text-[11px] leading-snug text-white/60">
          Cifras oficiales de Opta del partido entero.
          <InfoTip etiqueta="Cómo se usa el tramo">
            Mueve los dos pulgares (desde y hasta) o elige un tramo para ver sólo esos minutos; un toque en una marca (goles, cambios y tarjetas; las nuestras arriba) abre el tramo desde ahí hasta el final.
          </InfoTip>
        </p>
      ) : (
        <>
          {lectura ? (
            <p className={`mt-2 text-[14px] font-semibold leading-snug ${lectura.tendencia ? "text-white/70" : "text-white"}`} aria-live="polite">
              {lectura.texto}
              {lectura.tendencia ? (
                <span
                  className="ml-1.5 inline-flex items-center rounded-full border border-dashed border-white/25 px-2 py-0.5 align-middle text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/60"
                  title={`Sólo ${lectura.remates ?? 0} remates entre los dos en el tramo (menos de ${BASE_TRAMO}): se lee como tendencia, no como hecho`}
                >
                  tendencia
                </span>
              ) : null}
            </p>
          ) : null}
          {videos.length || seguido.length ? (
            <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5">
              <VerTramoSeguido segmentos={seguido} titulo={`${nombreTramo(m, t.desde, t.hasta)} · ${nombres.L} - ${nombres.V}`} />
              {videos.map((v) => (
                <a
                  key={v.url}
                  href={v.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Abre en Opta ProVision el registro de eventos de estos minutos, con el vídeo de cada acción (hace falta la sesión de Opta del club en este navegador)"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 text-[12px] font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/20"
                >
                  <PlayCircle size={14} aria-hidden />
                  {v.etiqueta}
                </a>
              ))}
            </div>
          ) : null}
          <details className="group mt-1">
            <summary className="inline-flex min-h-8 cursor-pointer list-none items-center text-[12px] font-medium text-[#C8A96B] [&::-webkit-details-marker]:hidden">
              <span className="group-open:hidden">Cómo se cuenta ▾</span>
              <span className="hidden group-open:inline">Cómo se cuenta ▴</span>
            </summary>
            <p className="mt-1 text-[11px] leading-snug text-white/60">
              Sólo los minutos del tramo, del evento a evento de Opta: las cuentas son lo acumulado al final del tramo menos lo acumulado al principio (lo de cada 5′, la cifra oficial de cada tramo de Opta; el resto, ajustado a la cifra oficial del partido) y las tasas se rehacen con lo del tramo; sin muestra (menos de {MUESTRA.pases} pases, {MUESTRA.defensivas} acciones defensivas para el PPDA) no salen. La raya de la media y el color, en proporción a los minutos del tramo. Con menos de {BASE_TRAMO} acciones de base (remates, pases, duelos…), la diferencia con la media va atenuada y con «tendencia». Sólo con el partido completo: {SOLO_PARTIDO_COMPLETO}. Lo que lleva «Partido entero» no sigue al tramo.
            </p>
          </details>
        </>
      )}
    </div>
  );
}

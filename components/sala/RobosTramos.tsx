"use client";

/**
 * DÓNDE ROBA CADA UNO, POR TRAMOS (12/12/2026, idea de X).
 *
 * Una fila por tramo de 15′ con la altura media de las recuperaciones de cada
 * equipo y el % que roba en campo contrario, contra su media (sus últimos
 * partidos de Opta, los de Tendencia; sólo en los partidos del Castilla). Si
 * el rival nos roba en nuestro campo muy por encima de lo que suele, el tramo
 * sale en rojo. Al pinchar un tramo, sus robos en el campo.
 *
 * Las cuentas, en lib/sala/robos.ts.
 */

import { useMemo, useState } from "react";

import { Lineas, NombreEquipo, Panel, S } from "@/components/sala/piezas";
import type { Habitual } from "@/lib/sala/historial";
import { reloj, rotuloJugador, type Lado, type Partido } from "@/lib/sala/modelo";
import { BLOQUES, bloqueDe } from "@/lib/sala/pases";
import { METROS_X, ROBO_ALTO_MIN, ROBO_ALTO_VECES, mediaRobos, robosHasta, tiraRobos, type CeldaRobos, type MediaRobos } from "@/lib/sala/robos";

export const ID_ROBOS = "x-idea-2130008317242028273-1";
const ROJO = "#FF4D5E";
const TIPO: Record<string, string> = { BallRecovery: "recuperación", Interception: "intercepción", Tackle: "entrada ganada" };
const uno = (x: number) => x.toLocaleString("es-ES", { maximumFractionDigits: 1 });
const pc = (x: number | null) => (x == null ? "—" : `${Math.round(x * 100)} %`);
const m = (x: number | null) => (x == null ? "—" : `${Math.round(x)} m`);
const colorDe = (p: Partido, l: Lado) => (l === "L" ? p.local.color : p.visitante.color);

/** La altura de hoy en una pista de 0 a 105 m, con una raya en su media. */
function Pista({ hoy, media, color }: { hoy: number | null; media: number | null; color: string }) {
  return (
    <div className="relative mt-1 h-1.5 w-full rounded-full" style={{ background: "rgba(255,255,255,0.07)" }} aria-hidden>
      <div className="absolute inset-y-0 left-1/2 w-px" style={{ background: "rgba(255,255,255,0.25)" }} />
      {media != null && <div className="absolute -top-1 h-3.5 w-[2px] rounded" style={{ left: `${(media / 105) * 100}%`, background: S.tenue }} />}
      {hoy != null && <div className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${(hoy / 105) * 100}%`, background: color, boxShadow: `0 0 6px ${color}` }} />}
    </div>
  );
}

function Celda({ c, media, color, alerta }: { c: CeldaRobos; media: MediaRobos | null; color: string; alerta: boolean }) {
  const dif = c.altura != null && media ? c.altura - media.altura : null;
  return (
    <div className="min-w-0">
      <p className="flex flex-wrap items-baseline gap-x-1.5 font-mono tabular-nums">
        <b className="text-[15px]" style={{ color: S.texto }}>{m(c.altura)}</b>
        <span className="text-[14px] font-bold" style={{ color: alerta ? ROJO : S.suave }}>{pc(c.pct)}</span>
        {dif != null && Math.abs(dif) >= 1 && (
          <span className="text-[12px]" style={{ color: S.tenue }}>
            {dif > 0 ? "+" : "−"}
            {Math.round(Math.abs(dif))} m
          </span>
        )}
      </p>
      <p className="text-[12px]" style={{ color: alerta ? ROJO : S.tenue }}>
        {c.n} {c.n === 1 ? "robo" : "robos"} · {c.alto} arriba
      </p>
      <Pista hoy={c.altura} media={media?.altura ?? null} color={color} />
    </div>
  );
}

export function RobosTramos({ p, t, habituales, cargando }: { p: Partido; t: number; habituales?: Record<Lado, Habitual | null>; cargando: boolean }) {
  const nos = p.nuestro ?? null;
  const rival: Lado | null = nos ? (nos === "L" ? "V" : "L") : null;
  const medias = useMemo(() => ({ L: mediaRobos(habituales?.L?.hace.rob), V: mediaRobos(habituales?.V?.hace.rob) }), [habituales]);
  const filas = useMemo(() => tiraRobos(p, t, rival, rival ? medias[rival] : null), [p, t, rival, medias]);
  const robos = useMemo(() => robosHasta(p, Math.min(t, p.ultimo)), [p, t]);
  const [sel, setSel] = useState<number | null>(null);
  const elegido = sel != null && filas.some((f) => f.b === sel) ? sel : (filas.find((f) => f.rojo)?.b ?? filas.at(-1)?.b ?? null);
  const enCampo = elegido == null ? [] : robos.filter((e) => bloqueDe(e.parte, e.reloj) === elegido);
  /* Ataca hacia la derecha el Castilla (o el local): el otro, girado; así «nuestro campo» es la mitad izquierda. */
  const derecha: Lado = nos ?? "L";
  const pos = (l: Lado, x: number, y: number) => (l === derecha ? { cx: x * 10.5, cy: (100 - y) * 6.8 } : { cx: (100 - x) * 10.5, cy: y * 6.8 });
  const nombre = (l: Lado) => (l === "L" ? p.local.nombre : p.visitante.nombre);
  const hayMedia = !!(medias.L || medias.V);
  const rojos = filas.filter((f) => f.rojo);

  return (
    <Panel
      id={ID_ROBOS}
      titulo="Dónde roba cada uno, por tramos"
      detalle={
        <>
          Por cada 15′: <b style={{ color: S.texto }}>altura media</b> de sus recuperaciones (metros desde su portería) y el <b style={{ color: S.texto }}>% que roba en campo contrario</b>; la raya gris de cada pista es su media{" "}
          {hayMedia ? `(sus ${Math.max(habituales?.L?.n ?? 0, habituales?.V?.n ?? 0)} últimos partidos de Opta).` : nos ? (cargando ? "(leyendo sus partidos previos…)." : "(sus partidos previos no traen los robos: sin media).") : "(sólo en los partidos del Castilla)."}{" "}
          {rival && (
            <>
              En <b style={{ color: ROJO }}>rojo</b>, el tramo en que el rival nos roba en nuestro campo {ROBO_ALTO_VECES} veces o más lo que suele (y al menos {ROBO_ALTO_MIN}).
            </>
          )}{" "}
          Pincha un tramo para ver sus robos en el campo.
        </>
      }
    >
      {!filas.length ? (
        <p className="text-[14px]" style={{ color: S.tenue }}>Aún no hay ningún tramo jugado.</p>
      ) : (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="grid min-w-0 content-start gap-1.5">
            <div className="grid grid-cols-[3.6rem_minmax(0,1fr)_minmax(0,1fr)] items-end gap-2 text-[11px] uppercase tracking-[0.12em]" style={{ color: S.tenue }}>
              <span>Tramo</span>
              {(["L", "V"] as Lado[]).map((l) => (
                <span key={l} className="min-w-0 normal-case tracking-normal">
                  <NombreEquipo p={p} l={l} lado={16} color={colorDe(p, l)} textoClassName="font-semibold" />
                  <span className="block font-mono text-[11px]">{medias[l] ? `suele ${m(medias[l]!.altura)} · ${pc(medias[l]!.pct)}` : "sin media"}</span>
                </span>
              ))}
            </div>
            {filas.map((f) => {
              const activo = f.b === elegido;
              return (
                <button
                  key={f.b}
                  type="button"
                  onClick={() => setSel(f.b)}
                  aria-pressed={activo}
                  className="grid min-h-[44px] grid-cols-[3.6rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 rounded-xl px-2 py-1.5 text-left"
                  style={{
                    background: f.rojo ? "rgba(255,77,94,0.16)" : activo ? "rgba(233,196,106,0.10)" : "rgba(255,255,255,0.035)",
                    border: `1px solid ${f.rojo ? ROJO : activo ? S.oro : "transparent"}`,
                  }}
                  title={f.rojo && f.liston != null && rival ? `${nombre(rival)}: ${f[rival].alto} robos en nuestro campo; suele ${uno(medias[rival]!.altoPorTramo)} por tramo (salta desde ${uno(f.liston)})` : undefined}
                >
                  <span className="font-mono text-[13px] tabular-nums" style={{ color: f.rojo ? ROJO : activo ? S.oro : S.suave }}>
                    {BLOQUES[f.b].t}
                    {f.enCurso && <span className="block text-[10px] uppercase">en juego</span>}
                  </span>
                  {(["L", "V"] as Lado[]).map((l) => (
                    <Celda key={l} c={f[l]} media={medias[l]} color={colorDe(p, l)} alerta={f.rojo && l === rival} />
                  ))}
                </button>
              );
            })}
            {rival && medias[rival] && (
              <p className="mt-1 text-[13px]" style={{ color: rojos.length ? ROJO : S.suave }}>
                {rojos.length
                  ? `${nombre(rival)} nos está robando alto: ${rojos.map((f) => `${f[rival].alto} en nuestro campo en el ${BLOQUES[f.b].t}`).join(", ")} (suele ${uno(medias[rival]!.altoPorTramo)} por tramo). → Salir más largo o con un apoyo más, no dar el pase al pie del que está de espaldas.`
                  : `Ningún tramo en que ${nombre(rival)} nos robe en nuestro campo muy por encima de lo que suele (${uno(medias[rival]!.altoPorTramo)} por tramo).`}
              </p>
            )}
          </div>

          <div className="min-w-0">
            <p className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]" style={{ color: S.suave }}>
              <b style={{ color: S.oro }}>Robos del {elegido != null ? BLOQUES[elegido].t : ""}</b>
              {(["L", "V"] as Lado[]).map((l) => (
                <span key={l} className="inline-flex items-center gap-1">
                  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
                    {l === "L" ? <circle cx="6" cy="6" r="5" fill={colorDe(p, l)} stroke="#000" strokeWidth="1" /> : <rect x="1" y="1" width="10" height="10" transform="rotate(45 6 6)" fill={colorDe(p, l)} stroke="#000" strokeWidth="1" />}
                  </svg>
                  <NombreEquipo p={p} l={l} lado={14} color={colorDe(p, l)} />
                  <span className="font-mono">{enCampo.filter((e) => e.lado === l).length}</span>
                </span>
              ))}
            </p>
            <svg viewBox="-20 0 1090 680" className="block h-auto w-full rounded-xl" role="img" aria-label={`Robos del tramo ${elegido != null ? BLOQUES[elegido].t : ""}`}>
              <rect x="0" y="0" width="1050" height="680" fill="#082A1F" />
              <rect x="0" y="0" width="525" height="680" fill={nos ? "rgba(255,77,94,0.06)" : "transparent"} />
              <Lineas />
              {nos && (
                <text x="16" y="28" fontSize="18" fontWeight="700" fill={S.tenue}>
                  nuestro campo ←
                </text>
              )}
              {enCampo.map((e, i) => {
                const { cx, cy } = pos(e.lado, e.x, e.y);
                const c = colorDe(p, e.lado);
                const marca = e.lado === rival && e.x >= 50;
                return (
                  <g key={`${e.lado}${e.min}${i}`}>
                    <title>{`${reloj(e.reloj, e.parte)} · ${p.jugadores.has(e.jugador) ? rotuloJugador(p, e.jugador) : nombre(e.lado)} · ${TIPO[e.tipo] ?? e.tipo} a ${Math.round(e.x * METROS_X)} m de su portería`}</title>
                    {e.lado === "L" ? (
                      <circle cx={cx} cy={cy} r="13" fill={c} stroke={marca ? ROJO : "#000"} strokeWidth={marca ? 4 : 2} />
                    ) : (
                      <rect x={cx - 11} y={cy - 11} width="22" height="22" transform={`rotate(45 ${cx} ${cy})`} fill={c} stroke={marca ? ROJO : "#000"} strokeWidth={marca ? 4 : 2} />
                    )}
                  </g>
                );
              })}
              {!enCampo.length && (
                <text x="525" y="350" textAnchor="middle" fontSize="22" fill={S.tenue}>
                  Ningún robo en este tramo
                </text>
              )}
            </svg>
            <p className="mt-1 text-[12px]" style={{ color: S.tenue }}>
              {nos ? "El Castilla ataca hacia la derecha; el rival, girado: lo de la mitad izquierda es robo en nuestro campo (con borde rojo, los suyos)." : `${p.local.nombre} ataca hacia la derecha; ${p.visitante.nombre}, girado.`} Recuperación, intercepción o entrada ganada de Opta.
            </p>
          </div>
        </div>
      )}
    </Panel>
  );
}

"use client";

/*
| ACCIONES POR FASE Y EN QUÉ TERMINAN (14/12/2026), en la réplica del partido.
| El analista: «en réplica de partido será bueno que hubiera un conteo de
| cantidad de acciones por fase del juego y en qué terminan».
| Las cuentas, en lib/laboratorio/replica.ts (accionesPorFase): una acción es un
| tramo seguido de balón en juego en la misma fase (4 s o más; 3 s las
| transiciones), como las secuencias del Condicional. Cada fila se abre y cada
| acción salta a su momento en el 2D o a su vídeo de Opta.
*/

import { useMemo, useState } from "react";

import { VideoOpta } from "@/components/opta/VideoOpta";
import { InfoTip } from "@/components/ui/kit";
import { FASES, FINES_ACCION, NOMBRE_FASE, NOMBRE_FIN_CON, NOMBRE_FIN_SIN, accionesPorFase, faseEnFrase, type Accion, type DocReplica, type FinAccion } from "@/lib/laboratorio/replica";

const COLOR_FASE: Record<number, string> = { 1: "#4F8FE8", 2: "#2FBF71", 3: "#8E7CF0", 4: "#E8A33D", 5: "#E5484D", 6: "#C46BD0" };
/* El color dice si es bueno o malo para nosotros: con balón y sin balón, al revés. */
const COLOR_CON: Record<FinAccion, string> = { gol: "#1B9E77", tiro: "#5DBB8A", falta: "#4F8FE8", corner: "#7C9BEA", saca: "#9DB4D8", sigue: "#C8A96B", fuera: "#AEB4BD", faltaOtro: "#E8A33D", pierde: "#E5484D", fin: "#6B7280" };
const COLOR_SIN: Record<FinAccion, string> = { gol: "#B91C1C", tiro: "#E5484D", falta: "#E8A33D", corner: "#F0B46A", saca: "#AEB4BD", sigue: "#C8A96B", fuera: "#9DB4D8", faltaOtro: "#4F8FE8", pierde: "#1B9E77", fin: "#6B7280" };
/* Orden de lectura: primero con balón. */
const ORDEN_FASES = [1, 2, 3, 4, 5, 6];
const conBalon = (f: number) => f <= 3;
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
const minuto = (s: number) => `${Math.floor(s / 60) + 1}′`;
const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const nombreFin = (f: number, k: FinAccion) => (conBalon(f) ? NOMBRE_FIN_CON : NOMBRE_FIN_SIN)[k];
const colorFin = (f: number, k: FinAccion) => (conBalon(f) ? COLOR_CON : COLOR_SIN)[k];
/** Lo «decisivo» de cada lado: remate o gol, y el cambio de dueño en juego. */
const remata = (a: Accion) => a.fin === "gol" || a.fin === "tiro";

/** «4 córners, 2 faltas y 24 de banda, puerta u otros saques»: con qué se reanudan las de balón parado. */
function repartoSaque(acciones: Accion[]): string {
  const n = (k: NonNullable<Accion["saque"]>) => acciones.filter((a) => a.saque === k).length;
  const c = n("corner");
  const f = n("falta");
  const o = n("otro");
  if (!c && !f && !o) return "";
  const trozos = [c ? `${c} ${c === 1 ? "córner" : "córners"}` : "", f ? `${f} ${f === 1 ? "falta" : "faltas"}` : "", o ? `${o} de banda, puerta u otros saques` : ""].filter(Boolean);
  return trozos.length > 1 ? `${trozos.slice(0, -1).join(", ")} y ${trozos[trozos.length - 1]}` : trozos[0];
}

type Fila = { fase: number; n: number; porFin: Map<FinAccion, number>; acciones: Accion[] };

function cuenta(acciones: Accion[]): Fila[] {
  return ORDEN_FASES.map((fase) => {
    const de = acciones.filter((a) => a.fase === fase);
    const porFin = new Map<FinAccion, number>();
    for (const a of de) porFin.set(a.fin, (porFin.get(a.fin) ?? 0) + 1);
    return { fase, n: de.length, porFin, acciones: de };
  });
}

export function AccionesPorFase({
  doc,
  fecha,
  previos,
  nombres,
  irA,
}: {
  doc: DocReplica;
  fecha: string;
  /** Los partidos anteriores ya cargados (para la mediana). */
  previos: DocReplica[];
  nombres: string;
  irA: (parte: number, s: number) => void;
}) {
  const acciones = useMemo(() => accionesPorFase(doc), [doc]);
  const filas = useMemo(() => cuenta(acciones), [acciones]);
  const antes = useMemo(() => previos.map((d) => cuenta(accionesPorFase(d))), [previos]);
  const [sel, setSel] = useState<{ fase: number; fin: FinAccion | null } | null>(null);

  const minutos = Math.round([1, 2].reduce((s, p) => s + (doc.partes[String(p)] ? doc.partes[String(p)].pasos / doc.hz : 0), 0) / 60);
  const con = acciones.filter((a) => conBalon(a.fase));
  const sin = acciones.filter((a) => !conBalon(a.fase));
  if (!acciones.length) return null;

  /* La conclusión: con balón, cuántas acaban en remate y cuántas en pérdida (y dónde más); sin balón, lo mismo del rival. */
  const conRemate = con.filter(remata).length;
  const peorCon = filas
    .filter((f) => conBalon(f.fase) && f.n >= 5)
    .map((f) => ({ f, p: f.porFin.get("pierde") ?? 0 }))
    .sort((a, b) => b.p / b.f.n - a.p / a.f.n)[0];
  const sinRemate = sin.filter(remata).length;
  /* 25/12/2026 (ronda 2): la base en remates y goles, que cuadra con la portada y con el marcador. */
  const suma = (xs: Accion[], k: "remates" | "goles") => xs.reduce((n, a) => n + a[k], 0);
  const remCon = suma(con, "remates");
  const golCon = suma(con, "goles");
  const remSin = suma(sin, "remates");
  const golSin = suma(sin, "goles");
  const enTotal = (r: number, g: number) => `${r} ${r === 1 ? "remate" : "remates"}${g ? ` y ${g} ${g === 1 ? "gol" : "goles"}` : ""}`;

  const medianaDe = (fase: number, f: (x: Fila) => number) => mediana(antes.map((fs) => fs.find((x) => x.fase === fase)).filter((x): x is Fila => Boolean(x)).map(f));
  const lista = sel ? filas.find((f) => f.fase === sel.fase)?.acciones.filter((a) => !sel.fin || a.fin === sel.fin) ?? [] : [];

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5" aria-labelledby="acciones-por-fase">
      {/* 25/12/2026 (los tres expertos: «un bloque de texto»): titular de una línea, la explicación al ⓘ y una barra por fase con la mediana de los anteriores. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 id="acciones-por-fase" className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">
          Acciones por fase y en qué terminan
        </h3>
        <InfoTip etiqueta="Cómo se cuentan las acciones por fase">
          {acciones.length} acciones de este partido ({minutos}′ con la réplica). Acción: un tramo seguido de balón en juego en la misma fase, de 4 s o más (3 s en las transiciones), como las secuencias del Condicional; el tramo más corto entra si lleva remate o gol. Todo remate y todo gol de Opta va a una acción de su equipo (la que lo contiene o, con el balón parado, la última suya), así que los remates y goles cuadran con el partido; una acción con dos remates cuenta una vez como «acaba en remate» y dos en los remates. La barra: a la izquierda, las que acaban en remate o gol; a la derecha, las que acaban en pérdida (con balón) o en robo nuestro (sin balón); en medio, el resto. Las rayas: la mediana de {nombres || "los anteriores"} para el remate y para la pérdida o el robo. Abre una fase para ver cada final y cada acción.
        </InfoTip>
      </div>
      {/* 27/12/2026 (análisis y marketing: «mezcla acciones y remates»): una sola unidad por lado, remates y goles sobre sus acciones; cuántas acciones acaban en remate, al ⓘ. */}
      <p className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-base font-semibold leading-snug text-white sm:text-lg">
        <span className="min-w-0">
          {con.length > 0 ? `Con balón: ${enTotal(remCon, golCon)} en ${con.length} acciones` : ""}
          {con.length > 0 && sin.length > 0 ? " · " : ""}
          {sin.length > 0 ? `sin balón, el rival: ${enTotal(remSin, golSin)} en ${sin.length}` : ""}
        </span>
        <InfoTip etiqueta="Acciones que acaban en remate">
          {con.length > 0 ? `Con balón, ${conRemate} de ${con.length} acciones acaban en remate (${pct(conRemate, con.length)} %); una acción puede llevar más de un remate, por eso los remates pasan de las acciones con remate. ` : ""}
          {sin.length > 0 ? `Sin balón, el rival remata en ${sinRemate} de ${sin.length} (${pct(sinRemate, sin.length)} %).` : ""}
        </InfoTip>
      </p>
      {con.length > 0 && peorCon && peorCon.p > 0 ? (
        <p className="mt-0.5 text-[13px] leading-snug text-white/70">
          Donde más se pierde: {faseEnFrase(peorCon.f.fase)} ({peorCon.p} de {peorCon.f.n}, {pct(peorCon.p, peorCon.f.n)} %){repartoSaque(peorCon.f.acciones) ? `; de las ${peorCon.f.n}: ${repartoSaque(peorCon.f.acciones)}` : ""}.
        </p>
      ) : null}
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/60">
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-3 rounded-sm" style={{ background: "#2FBF71" }} aria-hidden />remate o gol (nuestro / suyo, en rojo)</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-3 rounded-sm bg-white/25" aria-hidden />sigue o se para</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-3 rounded-sm" style={{ background: "#E5484D" }} aria-hidden />pérdida (con balón) · robo, en verde (sin balón)</span>
        {antes.length > 0 && (
          <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-[3px] rounded" style={{ background: "rgb(var(--rmcf-ink-rgb, 255 255 255))" }} aria-hidden />mediana de {nombres}</span>
        )}
      </p>

      <ul className="mt-4 space-y-4">
        {filas
          .filter((f) => f.n > 0)
          .map((f) => {
            const finales = FINES_ACCION.filter((k) => (f.porFin.get(k) ?? 0) > 0);
            const mN = medianaDe(f.fase, (x) => x.n);
            const mRem = medianaDe(f.fase, (x) => (x.n ? pct(x.acciones.filter(remata).length, x.n) : 0));
            const mPier = medianaDe(f.fase, (x) => (x.n ? pct(x.porFin.get("pierde") ?? 0, x.n) : 0));
            const abierta = sel?.fase === f.fase;
            /* 16/12/2026 (expertos: «seis barras con 6 a 8 etiquetas, demasiado denso»): arriba, la conclusión de la fase en una línea; la barra y los finales, plegados. */
            const cb = conBalon(f.fase);
            const total = cb ? con.length : sin.length;
            const rem = f.acciones.filter(remata).length;
            const goles = f.acciones.reduce((n, a) => n + a.goles, 0);
            const cambia = f.porFin.get("pierde") ?? 0;
            const conclusion = cb
              ? `${rem} ${rem === 1 ? "acaba" : "acaban"} en remate (${pct(rem, f.n)} %)${goles ? `, ${goles} en gol` : ""} y ${cambia} en pérdida en juego (${pct(cambia, f.n)} %)`
              : `el rival remata en ${rem} (${pct(rem, f.n)} %)${goles ? `, ${goles} ${goles === 1 ? "gol" : "goles"} en contra` : ""} y le robamos en juego en ${cambia} (${pct(cambia, f.n)} %)`;
            return (
              <li key={f.fase} className="min-w-0">
                <div className="grid grid-cols-1 items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto]">
                  <span className="min-w-0 text-sm text-white/85">
                    <span className="mr-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR_FASE[f.fase] }} aria-hidden />
                    <b className="text-white/90">{NOMBRE_FASE[FASES[f.fase]]}</b> <span className="tabular-nums text-white/55">· {f.n}{mN != null ? ` (med. ${Math.round(mN)})` : ""}</span>
                  </span>
                  {(() => {
                    const pRem = pct(rem, f.n);
                    const pCam = pct(cambia, f.n);
                    const colRem = cb ? "#2FBF71" : "#E5484D";
                    const colCam = cb ? "#E5484D" : "#2FBF71";
                    return (
                      <span className="relative block h-4 w-full rounded-full bg-white/10" role="img" aria-label={`${NOMBRE_FASE[FASES[f.fase]]}: ${conclusion}`} title={`${conclusion}${mN != null ? ` · ${nombres}: ${Math.round(mRem ?? 0)} % remate, ${Math.round(mPier ?? 0)} % ${cb ? "pérdida" : "robo"}` : ""}`}>
                        <span className="absolute inset-y-0 left-0 rounded-l-full" style={{ width: `${pRem}%`, background: colRem }} />
                        <span className="absolute inset-y-0 right-0 rounded-r-full" style={{ width: `${pCam}%`, background: colCam, opacity: 0.85 }} />
                        {mRem != null && <span className="absolute -top-1 h-6 w-[3px] rounded" style={{ left: `calc(${mRem}% - 1px)`, background: "rgb(var(--rmcf-ink-rgb, 255 255 255))" }} />}
                        {mPier != null && <span className="absolute -top-1 h-6 w-[3px] rounded" style={{ right: `calc(${mPier}% - 1px)`, background: "rgb(var(--rmcf-ink-rgb, 255 255 255))" }} />}
                      </span>
                    );
                  })()}
                  <span className="whitespace-nowrap text-xs tabular-nums text-white/75">
                    <b className="text-white">{pct(rem, f.n)} %</b> remate{goles ? ` · ${goles} gol${goles === 1 ? "" : "es"}` : ""} · <b className="text-white">{pct(cambia, f.n)} %</b> {cb ? "pérdida" : "robo"}
                  </span>
                </div>
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-white/60 hover:text-white/80">Cómo acaban las {f.n} ({f.n} de {total} {cb ? "con balón" : "sin balón"}) y cada acción</summary>
                <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
                  {NOMBRE_FASE[FASES[f.fase]]}: {f.n} de {total} acciones {cb ? "con balón" : "sin balón"}
                  <button type="button" onClick={() => setSel(abierta && !sel?.fin ? null : { fase: f.fase, fin: null })} aria-pressed={abierta && !sel?.fin} className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-normal normal-case tracking-normal text-white/75 hover:bg-white/[0.06]">
                    {abierta && !sel?.fin ? "Ocultar la lista" : `Listar las ${f.n}`}
                  </button>
                </p>
                {/* Barra apilada: cada final, su parte de las acciones de la fase. */}
                <div className="mt-1.5 flex h-3.5 w-full overflow-hidden rounded-full bg-white/10" role="img" aria-label={`${NOMBRE_FASE[FASES[f.fase]]}: ${finales.map((k) => `${nombreFin(f.fase, k)} ${f.porFin.get(k)}`).join(", ")}`}>
                  {finales.map((k) => (
                    <span key={k} className="h-full" style={{ width: `${(100 * (f.porFin.get(k) ?? 0)) / f.n}%`, background: colorFin(f.fase, k) }} title={`${nombreFin(f.fase, k)}: ${f.porFin.get(k)} (${pct(f.porFin.get(k) ?? 0, f.n)} %)`} />
                  ))}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {finales.map((k) => {
                    const v = f.porFin.get(k) ?? 0;
                    const activo = abierta && sel?.fin === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setSel(activo ? null : { fase: f.fase, fin: k })}
                        aria-pressed={activo}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs tabular-nums transition ${activo ? "border-white/40 bg-white/10 text-white" : "border-white/15 text-white/75 hover:bg-white/[0.06]"}`}
                      >
                        <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: colorFin(f.fase, k) }} aria-hidden />
                        {nombreFin(f.fase, k)} <b className="text-white/90">{v}</b>
                        <span className="text-white/50">· {pct(v, f.n)} %</span>
                      </button>
                    );
                  })}
                </div>
                {abierta && lista.length > 0 && (
                  <ol className="mt-2 grid gap-1.5 sm:grid-cols-2">
                    {lista.slice(0, 40).map((a) => (
                      <li key={`${a.parte}-${a.desde}`} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 px-2.5 py-1.5 text-xs" style={{ borderLeft: `3px solid ${colorFin(a.fase, a.fin)}` }}>
                        <span className="font-mono text-sm font-bold tabular-nums">{minuto(a.desde)}</span>
                        <span className="text-white/75">
                          {Math.round(a.hasta - a.desde)} s · {nombreFin(a.fase, a.fin)}
                        </span>
                        <span className="ml-auto flex items-center gap-1.5">
                          <button type="button" onClick={() => irA(a.parte, a.desde)} className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/80 hover:bg-white/10">
                            Ver en 2D
                          </button>
                          <VideoOpta evento={{ partido: doc.partido, fecha, parte: a.parte, segundo: Math.round(a.desde) }} etiqueta="▶ Vídeo" descripcion={`${NOMBRE_FASE[FASES[a.fase]]}, ${minuto(a.desde)}: ${nombreFin(a.fase, a.fin).toLowerCase()}`} />
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
                {abierta && lista.length > 40 && <p className="mt-1 text-[11px] text-white/50">Se ven las 40 primeras, por minuto.</p>}
                </details>
              </li>
            );
          })}
      </ul>

      <details className="mt-3 text-xs text-white/45">
        <summary className="cursor-pointer text-white/55 hover:text-white/75">Cómo se cuenta</summary>
        Las fases son las de la réplica (Hudl, décima a décima). El final: remate o gol del que tiene el balón (Opta) dentro de la acción; si la fase siguiente es del otro equipo en juego, pérdida (con balón) o robo (sin balón); si sigue el mismo equipo en otra fase, «sigue»; si el balón se para, quién reanuda y si Opta marca falta o córner en ese momento (el fuera de juego, por el pase en fuera de juego del que atacaba). Banda, puerta y el resto de paradas no se distinguen: van como «se para y saca…». Las acciones más cortas que el mínimo sólo cuentan si llevan remate o gol; el remate que cae con el balón parado va a la última acción de su equipo, y el gol en propia puerta, al equipo que se beneficia.
        {antes.length > 0 ? ` Mediana: de ${nombres} (${antes.length} partido${antes.length === 1 ? "" : "s"}${antes.length < 3 ? ", tendencia" : ""}).` : ""}
      </details>
    </section>
  );
}

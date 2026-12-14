"use client";

/**
 * UN DÍA DEL MICROCICLO CON LO QUE PASÓ EN LA SESIÓN (24/10/2026).
 *
 * Para /microcycles y el editor: cada tarea planificada con sus equipos de
 * Jugadores sesión y lo que concluyó el análisis de entrenamiento, y lo que se
 * cambió en la sesión como propuesta que se acepta con un clic (sólo en el
 * editor, que es quien escribe en la hoja). Lo que no tiene dato no sale.
 * Ver lib/sesion-dia/conexion.ts.
 */

import Link from "next/link";
import { Check, CheckCheck, ClipboardCheck, Presentation, Target, Users } from "lucide-react";

import { Button } from "@/components/abp/ui";
import type { EntrenoDelDia } from "@/hooks/useDiasConectados";
import {
  enlaceAnalisis,
  enlaceSesion,
  enlaza,
  equiposDeTarea,
  nombreVisible,
  resultadosPorTarea,
  textoDePropuesta,
  type Propuesta,
  type ResultadoObjetivo,
  type TareaPlan,
} from "@/lib/sesion-dia/conexion";
import type { SesionEquipos } from "@/lib/sesion-equipos/modelo";

import { EnlacesDia } from "./EnlacesDia";

/** «OLEADAS» → «Oleadas»: en /microcycles los nombres van igual (16/11/2026). Las siglas cortas (ABP, CP) se quedan. */
const sinGritos = (s: string) =>
  s === s.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{4,}/.test(s)
    ? s.toLowerCase().replace(/(^|\s)(\p{L})/u, (_, a: string, b: string) => a + b.toUpperCase()).replace(/\b(abp|cp|cr|tad|tda)\b/g, (m) => m.toUpperCase())
    : s;

/** El resultado de un objetivo en una línea: «Perfilarse… · 9 de 14 correctas · cumple». */
export function LineaResultado({ r }: { r: ResultadoObjetivo }) {
  return (
    <p className="flex min-w-0 items-start gap-1.5 text-[11px] leading-snug text-white/60">
      <Target size={11} className="mt-0.5 shrink-0 text-[#C8A96B]" aria-hidden />
      <span className="min-w-0">
        <span className="text-white/80">{r.objetivo}</span>
        {r.jugadores.length ? <span className="text-white/45"> · {r.jugadores.join(", ")}</span> : null}
        {/* 30/10/2026: sin validar, el porcentaje es provisional y se dice con una etiqueta, no dentro de un paréntesis. */}
        {r.lecturaCorta ? <span> · {r.lecturaCorta}</span> : r.lectura ? <span> · {r.lectura}</span> : null}
        {r.lecturaCorta && r.total && (r.validadas ?? 0) < r.total ? (
          <span
            className="ml-1 inline-block rounded-full border border-amber-400/40 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-amber-300"
            title={r.validadas ? `${r.validadas} de ${r.total} acciones validadas: lo demás es la propuesta automática` : "Ninguna acción validada todavía: es la propuesta automática"}
          >
            {r.validadas ? `provisional · ${r.validadas} de ${r.total} validadas` : "sin validar"}
          </span>
        ) : null}
        {r.cumple === true ? <span className="font-semibold text-emerald-300"> · cumple{r.meta ? ` (meta ${r.meta} %)` : ""}</span> : null}
        {r.cumple === false ? <span className="font-semibold text-amber-300"> · no llega{r.meta ? ` (meta ${r.meta} %)` : ""}</span> : null}
      </span>
    </p>
  );
}

export function DiaConectado({
  fecha,
  plan,
  sesion,
  entreno,
  micro,
  propuestas = [],
  onAcepta,
  onAceptaTodas,
  pasado = false,
}: {
  fecha: string;
  plan: TareaPlan[];
  /** La sesión de Jugadores sesión de ese día, si la hay. */
  sesion: SesionEquipos | null;
  entreno?: EntrenoDelDia;
  micro?: number | null;
  /** Lo cambiado en la sesión: con `onAcepta`, se puede llevar al plan. */
  propuestas?: Propuesta[];
  onAcepta?: (p: Propuesta) => void;
  onAceptaTodas?: () => void;
  /** 11/12/2026 (jueces): el día ya pasó; sin equipos no se ofrece «Hacer los equipos». */
  pasado?: boolean;
}) {
  const enlace = sesion ? enlaza(sesion.tareas, plan) : [];
  const tareaDe = (k: number) => {
    const i = enlace.indexOf(k);

    return i >= 0 && sesion ? sesion.tareas[i] : null;
  };
  const { porTarea, sinTarea } = resultadosPorTarea(entreno?.sesion, entreno?.analisis, plan);
  const disponibles = sesion ? sesion.jugadores.filter((j) => !j.baja).length : 0;
  const bajas = sesion ? sesion.jugadores.length - disponibles : 0;
  const conEquipos = sesion ? sesion.tareas.filter((t) => Object.values(t.sitio).some((s) => s !== "fuera")).length : 0;
  /*
  | 10/12/2026 (jueces): «0 jugadores · 14 de baja · 3 tareas con equipos»
  | chocaba con NARANJA 7 / AMARILLO 7. Con equipos hechos manda quién está
  | colocado en alguna tarea; de baja sólo cuenta quien no juega ninguna.
  */
  const colocados = new Set(sesion ? sesion.tareas.flatMap((t) => Object.entries(t.sitio).filter(([, s]) => s !== "fuera").map(([id]) => id)) : []);
  const bajasFuera = sesion ? sesion.jugadores.filter((j) => j.baja && !colocados.has(j.id)).length : 0;
  const hayAlgo = Boolean(sesion) || porTarea.size > 0 || sinTarea.length > 0;

  /*
  | 30/10/2026: sólo lectura (/microcycles, sin `onAcepta`). El recuadro ámbar
  | «Cambiado en la sesión» se repetía cada día y pesaba más que la semana: un
  | renombre pasa a una línea dentro de su tarea («V-T2 se llamó «EVOLUCIÓN» en
  | la sesión») y el resto de cambios, a líneas sueltas sin caja.
  */
  const soloLectura = !onAcepta;
  const renombres = new Map<number, string>();
  /* 07/11/2026: la tarea del plan que no se hizo sale en su sitio, «no se hizo», sin saltos en la numeración. */
  const noSeHizo = new Set<number>();

  if (soloLectura) {
    for (const p of propuestas) {
      if (p.tipo === "renombrar") renombres.set(p.indice, p.a);
      if (p.tipo === "quitar") noSeHizo.add(p.indice);
    }
  }

  const otrosCambios = soloLectura ? propuestas.filter((p) => p.tipo !== "renombrar" && p.tipo !== "quitar") : propuestas;
  /* Con sesión, el día se cuenta entero: todas las tareas del plan, en su orden. */
  /*
  | 16/11/2026 (jueces): en /microcycles (sólo lectura) cada día lista SIEMPRE
  | sus tareas, con tipo, minutos y contenido, aunque aún no haya equipos ni
  | análisis; y en vez de dos botones iguales cada día, el estado del día
  | («Equipos hechos», «Analizado») y UNA acción: la que toca después.
  */
  const enteras = soloLectura;
  const analizado = Boolean(entreno?.sesion?.objetivos.length);

  /* Sin nada que contar no se dibuja la caja: sólo la fila con los accesos. */
  const vacio = soloLectura ? plan.length === 0 : !hayAlgo && propuestas.length === 0;

  /*
  | 11/12/2026 (jueces): un día ya pasado sin equipos no ofrece «Hacer los
  | equipos»: si hay análisis o sesión de entreno, «Analizar el entreno»; si
  | no, ningún botón.
  */
  const accion = !sesion
    ? pasado
      ? entreno?.sesion || entreno?.analisis
        ? { href: enlaceAnalisis(fecha), texto: analizado ? "Ver el análisis" : "Analizar el entreno", Icono: ClipboardCheck }
        : null
      : { href: enlaceSesion(fecha), texto: "Hacer los equipos", Icono: Users }
    : !analizado
      ? { href: enlaceAnalisis(fecha), texto: "Analizar el entreno", Icono: ClipboardCheck }
      : { href: enlaceAnalisis(fecha), texto: "Ver el análisis", Icono: ClipboardCheck };

  return (
    <div className={vacio ? "min-w-0" : "min-w-0 space-y-2 rounded-xl border border-white/10 bg-white/[0.02] p-3"}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
        {vacio || soloLectura ? null : <p className="min-w-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45">En la sesión</p>}
        {soloLectura ? (
          <>
            {conEquipos ? <span className="rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">Equipos hechos</span> : null}
            {analizado ? <span className="rounded-full border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-300">Analizado</span> : null}
          </>
        ) : null}
        {sesion ? (
          <p className="min-w-0 text-[12px] text-white/70">
            {conEquipos && colocados.size
              ? `${colocados.size} ${colocados.size === 1 ? "jugador" : "jugadores"} en los equipos${bajasFuera ? ` · ${bajasFuera} de baja` : ""} · ${conEquipos} ${conEquipos === 1 ? "tarea" : "tareas"} con equipos`
              : disponibles
                ? `${disponibles} jugadores${bajas ? ` · ${bajas} de baja` : ""}`
                : ""}
          </p>
        ) : null}
        <span className="flex-1" />
        {soloLectura ? (
          accion && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? (
            <Link
              href={accion.href}
              className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-[#C8A96B]/40 px-2.5 py-1 text-[11px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]"
            >
              <accion.Icono size={12} className="shrink-0" aria-hidden />
              {accion.texto}
            </Link>
          ) : null
        ) : (
          <>
            <EnlacesDia fecha={fecha} micro={micro} actual="microciclo" textos={{ sesion: sesion ? "Ver los equipos" : "Hacer los equipos", analisis: analizado ? "Ver el análisis" : "Analizar el entreno" }} />
            {/* 17/11/2026 (r20, jueces): las diapositivas del día, a un toque. */}
            {sesion && conEquipos && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? (
              <Link
                href={`${enlaceSesion(fecha)}&vista=diapositivas`}
                className="inline-flex min-w-0 items-center gap-1.5 rounded-lg border border-[#C8A96B]/40 px-2.5 py-1 text-[11px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]"
                title="Las diapositivas de los equipos de este día"
              >
                <Presentation size={12} className="shrink-0" aria-hidden />
                Diapositivas del día
              </Link>
            ) : null}
          </>
        )}
      </div>

      {(hayAlgo || renombres.size > 0 || soloLectura) && plan.length > 0 ? (
        <ul className="min-w-0 space-y-1.5">
          {plan.map((p, k) => {
            const t = tareaDe(k);
            const eq = t && sesion ? equiposDeTarea(sesion, t) : null;
            const colocados = eq ? eq.equipos.filter((e) => e.jugadores.length) : [];
            const suyos = porTarea.get(k) ?? [];
            const otroNombre = renombres.get(k);
            const quitada = noSeHizo.has(k);
            const delPlan = nombreVisible(p.tipo, p.contenidoPrincipal, p.formato);

            if (!enteras && !colocados.length && !suyos.length && !(eq && eq.comodines.length) && !otroNombre && !quitada) return null;

            return (
              <li key={`${p.codigo}-${k}`} className={`min-w-0 rounded-lg border border-white/[0.06] px-2.5 py-1.5 ${quitada ? "opacity-70" : ""}`}>
                {/* 14/12/2026 (2.ª vuelta, marketing): en /microcycles (sólo lectura) la tarea a 14 px y su detalle a 13 px; a 11-12 px no se leía. */}
                <p className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 ${soloLectura ? "text-[14px]" : "text-[12px]"}`}>
                  <span className="font-semibold text-[#C8A96B]">{p.codigo}</span>
                  {/* 07/11/2026: el título es el nombre de la sesión (lo que se hizo) y el del plan va de nota debajo. */}
                  <span className={`min-w-0 truncate text-white/80 ${quitada ? "line-through decoration-white/30" : ""}`}>{(soloLectura ? sinGritos : (s: string) => s)(nombreVisible(otroNombre, t?.nombre, p.tipo, p.contenidoPrincipal, p.formato) || "Tarea sin nombre")}</span>
                  {quitada || (enteras && sesion && !t) ? <span className="rounded-full border border-white/15 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/55">no se hizo</span> : null}
                  {colocados.map((e) => (
                    <span key={e.nombre + e.color} className="inline-flex items-center gap-1 text-[11px] text-white/60" title={e.jugadores.join(", ")}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/20" style={{ background: e.color }} aria-hidden />
                      {e.nombre} {e.jugadores.length}
                    </span>
                  ))}
                  {eq && eq.comodines.length ? <span className="text-[11px] text-white/50" title={eq.comodines.join(", ")}>+{eq.comodines.length} {eq.comodines.length === 1 ? "comodín" : "comodines"}</span> : null}
                </p>
                {soloLectura && (p.tiempo > 0 || p.contenidoPrincipal || p.formato) ? (
                  <p className="min-w-0 text-[13px] text-white/60">
                    {[p.formato, p.tiempo > 0 ? `${p.tiempo}′` : "", p.contenidoPrincipal].filter(Boolean).join(" · ")}
                  </p>
                ) : null}
                {otroNombre && delPlan && delPlan.toLowerCase() !== otroNombre.toLowerCase() ? (
                  <p className="text-[11px] text-white/50">
                    En el plan: «{delPlan}»
                  </p>
                ) : null}
                {suyos.map((r) => (
                  <LineaResultado key={r.id} r={r} />
                ))}
                {/* 17/11/2026 (jueces): la tarea medida lleva a sus clips del análisis de entrenamiento de ese día. */}
                {/* 14/12/2026 (jueces de marketing): cada tarea, a un toque de sus equipos (los jugadores de cada uno) y de sus clips. */}
                {/* 14/12/2026 (2.ª vuelta): también a su análisis del entreno cuando el día lo tiene, aunque esta tarea no tenga objetivo medido. */}
                {soloLectura && (suyos.length > 0 || colocados.length > 0 || analizado) && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? (
                  <span className="mt-0.5 flex flex-wrap gap-x-3">
                    {colocados.length > 0 ? (
                      <Link href={enlaceSesion(fecha)} className="inline-block text-[12px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline" title={colocados.map((e) => `${e.nombre}: ${e.jugadores.join(", ")}`).join(" · ")}>
                        Ver sus equipos →
                      </Link>
                    ) : null}
                    {suyos.length > 0 || analizado ? (
                      <Link href={enlaceAnalisis(fecha)} className="inline-block text-[12px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
                        {suyos.length > 0 ? "Ver sus clips →" : "Su análisis del entreno →"}
                      </Link>
                    ) : null}
                  </span>
                ) : null}
                {/* 14/12/2026 (2.ª vuelta, marketing): los jugadores de cada equipo, cada uno a su ficha. Plegado para no alargar el día. */}
                {soloLectura && colocados.length > 0 ? (
                  <details className="mt-0.5 min-w-0">
                    <summary className="cursor-pointer text-[12px] text-white/60">
                      Sus jugadores ({colocados.reduce((n, e) => n + e.jugadores.length, 0)})
                    </summary>
                    <div className="mt-1 space-y-0.5">
                      {colocados.map((e) => (
                        <p key={`j-${e.nombre}-${e.color}`} className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[12px] text-white/70">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-white/20" style={{ background: e.color }} aria-hidden />
                          <span className="font-semibold">{e.nombre}:</span>
                          {e.jugadores.map((n, i) => (
                            <span key={`${n}-${i}`}>
                              <Link href={`/individual?nombre=${encodeURIComponent(n)}`} className="underline-offset-2 hover:text-[#C8A96B] hover:underline">
                                {n}
                              </Link>
                              {i < e.jugadores.length - 1 ? "," : ""}
                            </span>
                          ))}
                        </p>
                      ))}
                    </div>
                  </details>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {sinTarea.length ? (
        <div className="space-y-1">
          {sinTarea.map((r) => (
            <LineaResultado key={r.id} r={r} />
          ))}
        </div>
      ) : null}

      {soloLectura && otrosCambios.length ? (
        <ul className="space-y-0.5">
          {otrosCambios.map((p) => (
            <li key={p.clave} className="min-w-0 text-[11px] text-white/50">
              {textoDePropuesta(p)}
            </li>
          ))}
        </ul>
      ) : null}

      {!soloLectura && propuestas.length ? (
        <div className="min-w-0 space-y-1.5 rounded-lg border border-amber-400/25 bg-amber-400/[0.07] px-3 py-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 text-[12px] font-semibold text-white/85">Cambiado en la sesión</p>
            {onAceptaTodas && propuestas.length > 1 ? (
              <Button icon={CheckCheck} onClick={onAceptaTodas} title="Lleva al plan todo lo que cambió en la sesión (se puede deshacer)">
                Aceptar todo
              </Button>
            ) : null}
          </div>
          <ul className="space-y-1">
            {propuestas.map((p) => (
              <li key={p.clave} className="flex min-w-0 flex-wrap items-center gap-2 text-[12px] text-white/70">
                <span className="min-w-0 flex-1">{textoDePropuesta(p)}</span>
                {onAcepta ? (
                  <Button icon={Check} onClick={() => onAcepta(p)} title="Llevarlo al plan del microciclo (se puede deshacer; se escribe en la hoja con «Escribir en la hoja»)">
                    Aceptar
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

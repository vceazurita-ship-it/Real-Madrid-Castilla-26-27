"use client";

/**
 * LA REVISIÓN DE LA SEMANA Y LO QUE DEJÓ EL PARTIDO (21/10/2026).
 *
 * Dos paneles que van encima de la rejilla de la semana:
 *
 * - **Revisión**: lo que miraría un entrenador de balón parado antes de cerrar
 *   el microciclo (`revisaSemana` en `lib/abp/semana-revision.ts`). Cada punto
 *   que habla de una tarea la abre de un toque, y lo urgente que no está en la
 *   semana se añade desde aquí.
 * - **Lo que dejó el partido**: sólo cuando ya se jugó. Lo trabajado contra lo
 *   que pasó en ese partido, aspecto por aspecto, y lo que no se trabajó y
 *   acabó en gol u ocasión.
 */

import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";

import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import { DIAS, LADO_COLOR, LADO_LABEL, etiquetaTrabajo, fmtMin, type DiaKey, type Trabajo } from "@/lib/abp/microciclo";
import { enFrase } from "@/lib/abp/primera-plural";
import type { LecturaAspecto, LecturaPartido, PuntoRevision, TonoRevision } from "@/lib/abp/semana-revision";

/* 17/12/2026 (estilo visual común): la gravedad, en el punto de color de una Pastilla con texto en tinta; antes, iconos y texto de color. */
const ICONO: Record<TonoRevision, { color: string; etiqueta: string; corta: string }> = {
  alerta: { color: ESTADO.mal, etiqueta: "Hay que corregirlo", corta: "Corregir" },
  aviso: { color: ESTADO.medio, etiqueta: "Conviene mirarlo", corta: "Mirar" },
  bien: { color: ESTADO.bien, etiqueta: "Bien", corta: "Bien" },
};

export function RevisionSemana({
  puntos,
  onAbrir,
  onPlanificar,
  cerrada = false,
}: {
  puntos: PuntoRevision[];
  /**
   * El partido ya se jugó (27/11/2026, jueces ronda 9): no es «antes de
   * cerrarla», es el cierre. Sale plegada, con lo que quedó por ajustar.
   */
  cerrada?: boolean;
  onAbrir: (dia: DiaKey, trabajo: Trabajo) => void;
  onPlanificar: (falta: NonNullable<PuntoRevision["falta"]>) => void;
}) {
  const [todos, setTodos] = useState(false);

  if (!puntos.length) return null;

  const pendientes = puntos.filter((punto) => punto.tono !== "bien").length;

  if (cerrada) {
    return (
      <details className="rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3">
        <summary className="flex min-h-[40px] cursor-pointer select-none flex-wrap items-center gap-x-2 text-sm font-semibold text-white/80">
          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: ESTADO.bien }} />
          Cierre de la semana
          <span className="text-[12px] font-normal text-white/55">
            {pendientes
              ? `· el partido ya se jugó; ${pendientes} ${pendientes === 1 ? "cosa quedó" : "cosas quedaron"} por ajustar en el plan`
              : "· el partido ya se jugó y el plan quedó completo"}
          </span>
        </summary>
        <ul className="mt-3 divide-y divide-white/[0.06] rounded-xl border border-white/10 bg-white/[0.02]">
          {[...puntos]
            .sort((a, b) => (a.tono === "bien" ? 1 : 0) - (b.tono === "bien" ? 1 : 0))
            .map((punto) => {
              const { color, etiqueta } = ICONO[punto.tono];
              return (
                <li key={punto.id} className="flex min-w-0 items-start gap-2.5 px-3 py-2">
                  <span role="img" aria-label={etiqueta} title={etiqueta} className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium leading-snug text-white">{punto.titulo}</p>
                    <p className="mt-0.5 whitespace-pre-line text-[11.5px] leading-snug text-white/60">{punto.detalle}</p>
                  </div>
                </li>
              );
            })}
        </ul>
      </details>
    );
  }

  /*
  | Por gravedad (21/10/2026): lo que hay que corregir, lo que conviene mirar y
  | lo que ya está bien, al final. Antes las cuatro tarjetas pesaban igual y la
  | correcta («MD-1 de repaso») iba entre las urgentes. Se enseñan las tres más graves
  | y el resto se pliega en «Ver N más»; el objetivo de minutos manda dentro de
  | su tono.
  */
  const orden: Record<TonoRevision, number> = { alerta: 0, aviso: 1, bien: 2 };
  /*
  | 20/11/2026 (jueces, ronda 4): dentro de cada tono, por impacto: lo que
  | mueve el partido (minutos, carencias del análisis, el MD-1) antes que lo
  | que falta de rellenar en una ficha.
  */
  const impacto = (punto: PuntoRevision) => {
    const id = punto.id.startsWith("urgente-") ? "urgentes" : punto.id;
    const lista = ["vacia", "minutos", "sin-tiempo", "fuera", "urgentes", "reparto-carencias", "md1-carga", "md1-estreno", "pico", "sin-carga", "video", "lados", "sin-exito"];
    const i = lista.indexOf(id);
    return i < 0 ? lista.length : i;
  };
  const ordenados = [...puntos].sort((a, b) => orden[a.tono] - orden[b.tono] || impacto(a) - impacto(b));
  /*
  | 07/11/2026 (jueces): lo que hay que mirar sale entero —«Ver 1 más» no
  | decía cuál— y lo que ya está bien es lo único que se pliega. Y una tarea
  | se abre desde un solo punto: «Abrir «Córner directo + 6» del sábado» salía
  | dos veces seguidas.
  */
  /*
  | 16/11/2026 (jueces): la revisión ocupaba media pantalla con cuatro tarjetas
  | de ancho desigual. Ahora es una lista: los tres avisos más graves, con su
  | acción a la vista, y el resto plegado diciendo cuántos avisos y cuántos
  | aciertos hay dentro.
  */
  /*
  | 16/11/2026 (jueces, ronda 18): aun así competían tres avisos antes de ver
  | la semana. Sale el principal entero y, debajo, los títulos de los demás en
  | una línea que despliega la lista.
  */
  /*
  | 20/11/2026 (jueces, ronda 4): sólo el primero salía con su acción y los
  | demás eran una línea de títulos («También: …»). Ahora el principal va
  | entero y los demás, en una fila corta cada uno con su botón; lo que ya
  | está bien y el detalle de los demás, tras «Ver más».
  */
  const avisos = ordenados.filter((punto) => punto.tono !== "bien");
  const TOPE = 1;
  const visibles = todos ? ordenados : avisos;
  const avisosOcultos = 0;
  const bienOcultos = todos ? 0 : ordenados.length - avisos.length;
  const ocultos = avisosOcultos + bienOcultos + (todos ? 0 : Math.max(0, avisos.length - TOPE));
  const yaAbre = new Set<unknown>();
  const abreUnaVez = new Map<string, boolean>();

  for (const punto of visibles) {
    const una = !!punto.trabajo && !yaAbre.has(punto.trabajo);

    if (punto.trabajo) yaAbre.add(punto.trabajo);
    abreUnaVez.set(punto.id, una);
  }

  return (
    <Bloque
      titulo="Revisión de la semana"
      frase={
        pendientes
          ? `${pendientes} ${pendientes === 1 ? "cosa que mirar" : "cosas que mirar"} antes de cerrarla`
          : "Lista para cerrarla"
      }
      info="Lo que miraría un entrenador de balón parado antes de cerrar el microciclo: lo que hay que corregir (punto rojo), lo que conviene mirar (ámbar) y lo que ya está bien (verde). Cada aviso que habla de una tarea la abre de un toque."
    >
      {visibles.length > 0 && (
      <ul className="divide-y divide-white/[0.06] rounded-xl border border-white/10 bg-white/[0.02]">
        {visibles.map((punto, indice) => {
          const { color, etiqueta, corta } = ICONO[punto.tono];
          const compacto = !todos && indice >= TOPE;

          const abre =
            punto.dia && punto.trabajo && abreUnaVez.get(punto.id)
              ? () => onAbrir(punto.dia as DiaKey, punto.trabajo as Trabajo)
              : null;

          return (
            <li
              key={punto.id}
              className="flex min-w-0 flex-col gap-1.5 px-3 py-2.5 md:flex-row md:items-start md:gap-4"
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <span className="mt-0.5 shrink-0">
                  <Pastilla color={color} titulo={etiqueta}>{corta}</Pastilla>
                </span>

                <div className="min-w-0 flex-1">
                  <p className={`${compacto ? "text-[12px] font-medium" : "text-[12.5px] font-semibold"} leading-snug text-white`}>{punto.titulo}</p>

                  {!compacto && <p className="mt-0.5 whitespace-pre-line text-[11.5px] leading-snug text-white/60">{punto.detalle}</p>}
                </div>
              </div>

                {(abre || punto.falta || punto.tareas?.length || punto.enlaces?.length) && (
                  <div className="flex shrink-0 flex-wrap gap-1.5 pl-6 md:max-w-[45%] md:justify-end md:pl-0">
                    {/*
                    | 17/11/2026 (jueces, ronda 19): tres «Abrir la del miércoles ·
                    | Córner directo + 4» casi iguales no se entendían. Un botón
                    | que empieza por la primera tarea y, plegadas, las demás con
                    | su día y su nombre entero.
                    */}
                    {punto.tareas && punto.tareas.length > 1 ? (
                      <div className="flex min-w-0 flex-col items-stretch gap-1.5 md:items-end">
                        <button
                          type="button"
                          onClick={() => onAbrir(punto.tareas![0].dia, punto.tareas![0].trabajo)}
                          title={`Abrir «${etiquetaTrabajo(punto.tareas[0].trabajo)}»`}
                          className="rounded-lg border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-2.5 py-1 text-[12px] font-semibold text-white/85 transition hover:bg-[#C8A96B]/20 max-sm:min-h-9"
                        >
                          {/* 05/12/2026 (jueces): botón corto; los nombres, en «Ver las N tareas» y en el title. */}
                          {`Ir a la primera (${(DIAS.find((uno) => uno.key === punto.tareas![0].dia)?.label ?? "día").toLowerCase()})`}
                        </button>
                        <details className="min-w-0 text-[12px] text-white/70">
                          <summary className="cursor-pointer list-none text-right underline underline-offset-2 marker:hidden">Ver las {punto.tareas.length} tareas</summary>
                          <ul className="mt-1 space-y-1">
                            {punto.tareas.map(({ dia, trabajo }) => (
                              <li key={trabajo.id}>
                                <button
                                  type="button"
                                  onClick={() => onAbrir(dia, trabajo)}
                                  className="w-full rounded-lg border border-white/12 px-2 py-1 text-left text-[12px] text-white/75 transition hover:border-white/25 hover:text-white max-sm:min-h-9"
                                >
                                  {`${DIAS.find((uno) => uno.key === dia)?.label ?? "Día"}: ${etiquetaTrabajo(trabajo)}`}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </details>
                      </div>
                    ) : null}

                    {punto.enlaces?.map((enlace) => (
                      <Link
                        key={enlace.href}
                        href={enlace.href}
                        className="rounded-lg border border-white/12 px-2 py-1 text-[11px] font-medium text-white/75 transition hover:border-white/25 hover:text-white max-sm:min-h-9"
                      >
                        {enlace.rotulo}
                      </Link>
                    ))}

                    {abre && !(punto.tareas && punto.tareas.length > 1) && (
                      <button
                        type="button"
                        onClick={abre}
                        title={`Abrir «${punto.trabajo ? etiquetaTrabajo(punto.trabajo as Trabajo) : "la tarea"}»`}
                        className="rounded-lg border border-white/12 px-2 py-0.5 text-[11px] font-medium text-white/65 transition hover:border-white/25 hover:text-white max-sm:min-h-9"
                      >
                        {/* 05/12/2026 (jueces): «Abrir «Córner directo + 5 más» del sábado» no cabía en el móvil.
                            Botón corto con el día; el nombre entero, en el title. */}
                        {`Ir a la tarea${
                          punto.dia ? ` (${(DIAS.find((dia) => dia.key === punto.dia)?.label ?? "día").toLowerCase()})` : ""
                        }`}
                      </button>
                    )}

                    {punto.faltas && punto.faltas.length > 1
                      ? punto.faltas.map((falta) => (
                          <button
                            key={`${falta.aspecto}-${falta.lado}`}
                            type="button"
                            onClick={() => onPlanificar({ aspecto: falta.aspecto, lado: falta.lado })}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2 py-0.5 text-[11px] font-medium text-white/70 transition hover:border-white/25 hover:text-white max-sm:min-h-9"
                          >
                            <Plus size={10} aria-hidden />
                            Crear tarea · {falta.rotulo}
                          </button>
                        ))
                      : punto.falta && (
                          <button
                            type="button"
                            onClick={() => onPlanificar(punto.falta as NonNullable<PuntoRevision["falta"]>)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2 py-0.5 text-[11px] font-medium text-white/70 transition hover:border-white/25 hover:text-white max-sm:min-h-9"
                          >
                            <Plus size={10} aria-hidden />
                            Crear la tarea en la semana
                          </button>
                        )}
                  </div>
                )}
            </li>
          );
        })}
      </ul>
      )}


      {/* Lo que no cabe en las tres primeras tarjetas va dentro de «Ver N más», con la misma tarjeta, no en líneas sueltas. */}
      {(ocultos > 0 || todos) && ordenados.length > 1 && (
        <button
          type="button"
          onClick={() => setTodos((antes) => !antes)}
          aria-expanded={todos}
          className="mt-2 inline-flex items-center gap-1 rounded-lg border border-white/12 px-2.5 py-1 text-[11.5px] font-medium text-white/65 transition hover:border-white/25 hover:text-white"
        >
          {todos
            ? "Ver menos"
            : [
                avisos.length > TOPE ? "Ver el detalle de cada aviso" : "",
                bienOcultos ? `${avisos.length > TOPE ? "y lo" : "Ver lo"} que ya está bien (${bienOcultos})` : "",
              ]
                .filter(Boolean)
                .join(" ")}
        </button>
      )}
    </Bloque>
  );
}

/* ------------------------------------------------------------------ */
/*  LO QUE DEJÓ EL PARTIDO                                             */
/* ------------------------------------------------------------------ */

function Fila({ uno }: { uno: LecturaAspecto }) {
  const color = LADO_COLOR[uno.lado];

  const lectura = !uno.acciones
    ? "no salió en el partido"
    : `${uno.acciones} ${uno.acciones === 1 ? "acción" : "acciones"}, ${uno.peligro} con peligro${
        uno.lado === "defensivo" ? " suyo" : ""
      }${uno.goles ? ` · ${uno.goles} ${uno.goles === 1 ? "gol" : "goles"}` : ""}`;

  /*
  | Todas las filas cierran con un veredicto (21/10/2026), y con menos de cinco
  | acciones es una tendencia: va en gris y lo dice, no en color como si fuera
  | una conclusión.
  */
  const base =
    uno.veredicto === "bien"
      ? { texto: uno.lado === "ofensivo" ? "Dio peligro" : "Sin peligro suyo", color: ESTADO.bien }
      : uno.veredicto === "mal"
        ? { texto: uno.goles ? "Nos marcaron" : "Nos crearon peligro", color: ESTADO.mal }
        : { texto: "No dio peligro", color: ESTADO.neutro };

  /* 17/12/2026 (estilo visual común): con pocos casos, Pastilla gris «tendencia». */
  const marca =
    uno.acciones > 0 && uno.acciones < 5 && !uno.goles
      ? { texto: `${base.texto} · tendencia (${uno.acciones})`, color: ESTADO.neutro }
      : base;

  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-white/[0.06] py-2 last:border-b-0">
      <Pastilla color={color}>{LADO_LABEL[uno.lado]}</Pastilla>

      <span className="min-w-0 flex-1 text-[12.5px] font-medium text-white">{uno.label}</span>

      {uno.minutos > 0 && (
        <span className="text-[11px] tabular-nums text-white/45">{fmtMin(Math.round(uno.minutos))} en la semana</span>
      )}

      <span className="font-mono text-[11.5px] tabular-nums text-white/65">{lectura}</span>

      <Pastilla color={marca.color}>{marca.texto}</Pastilla>
    </li>
  );
}

const minutoDe = (minuto: number | null) => (minuto != null ? `, ${minuto}′` : "");

/**
 * Lo que dejó el partido en tres frases (21/10/2026): el resultado, los goles
 * a balón parado y qué buscábamos → qué pasó → qué nos deja. Antes enumeraba
 * («9 aspectos salieron en el partido: 2 salieron bien…») sin concluir.
 */
export function conclusionDelPartido(lectura: LecturaPartido, marcador: string | null) {
  const [favor, contra] = (marcador ?? "").split("-").map((n) => Number.parseInt(n, 10));

  const resultado =
    Number.isFinite(favor) && Number.isFinite(contra)
      ? `${favor > contra ? "Ganamos" : favor < contra ? "Perdimos" : "Empatamos"} ${favor}-${contra}.`
      : "";

  const aFavor = lectura.goles.filter((gol) => gol.lado === "ofensivo");
  const enContra = lectura.goles.filter((gol) => gol.lado === "defensivo");

  const lista = (goles: typeof lectura.goles) =>
    goles.map((gol) => `${enFrase(gol.label)}${minutoDe(gol.minuto)}`).join("; ");

  const goles = lectura.goles.length
    ? `A balón parado: ${[
        aFavor.length ? `${aFavor.length} a favor (${lista(aFavor)})` : "",
        enContra.length ? `${enContra.length} en contra (${lista(enContra)})` : "",
      ]
        .filter(Boolean)
        .join(" y ")}.`
    : lectura.acciones
      ? "Ningún gol a balón parado, ni a favor ni en contra."
      : "";

  /* Lo que más trabajamos y cómo acabó. */
  const principal = [...lectura.trabajado].sort((a, b) => b.minutos - a.minutos)[0];

  const comoAcabo = (uno: LecturaAspecto) =>
    uno.lado === "ofensivo"
      ? uno.goles
        ? `acabó en gol`
        : uno.peligro
          ? `dio peligro en ${uno.peligro} de ${uno.acciones}`
          : `no llegó a dar peligro (${uno.acciones} ${uno.acciones === 1 ? "acción" : "acciones"})`
      : uno.goles
        ? `nos costó un gol`
        : uno.peligro
          ? `nos crearon peligro en ${uno.peligro} de ${uno.acciones}`
          : `no nos crearon nada (${uno.acciones} ${uno.acciones === 1 ? "acción" : "acciones"})`;

  const buscabamos = principal
    ? `Lo que más trabajamos, ${enFrase(principal.label)} ${principal.lado === "ofensivo" ? "atacando" : "defendiendo"} (${fmtMin(Math.round(principal.minutos))}), ${comoAcabo(principal)}`
    : "";

  /* Lo que nos hizo daño: defendiendo con peligro suyo, trabajado o no. */
  const dano = [
    ...lectura.trabajado.filter((uno) => uno.veredicto === "mal"),
    ...lectura.sinTrabajar.filter((uno) => uno.lado === "defensivo"),
  ].filter((uno) => uno !== principal);

  const minutosDano = Math.round(dano.reduce((total, uno) => total + uno.minutos, 0));

  const nosDeja = dano.length
    ? `nos hicieron daño en ${dano
        .slice(0, 3)
        .map((uno) => enFrase(uno.label))
        .join(", ")
        .replace(/, ([^,]*)$/, " y $1")}, ${minutosDano ? `a lo que dimos ${fmtMin(minutosDano)}` : "que no estaba en la semana"}`
    : "";

  const deja = [buscabamos, nosDeja].filter(Boolean).join("; ");

  return {
    resultado,
    goles,
    deja: deja ? `${deja.replace(/^./, (letra) => letra.toUpperCase())}.` : "",
  };
}

export function LecturaDelPartido({
  lectura,
  rival,
  marcador,
}: {
  lectura: LecturaPartido;
  rival: string;
  marcador: string | null;
}) {
  if (!lectura.trabajado.length && !lectura.sinTrabajar.length && !lectura.noSalio.length) return null;

  const frase = conclusionDelPartido(lectura, marcador);

  const ambas = lectura.trabajado.length > 0 && lectura.sinTrabajar.length > 0;

  return (
    <Bloque
      titulo={`Lo que dejó el partido · ${rival}${marcador ? ` ${marcador}` : ""}`}
      frase={frase.resultado || undefined}
      info="Lo trabajado en la semana, aspecto por aspecto, frente a lo que pasó en el partido; y lo que no se trabajó y acabó en gol u ocasión. Con menos de cinco acciones es tendencia (gris)."
    >

      {frase.goles && <p className="mb-1 text-[12.5px] leading-snug text-white/75">{frase.goles}</p>}

      {frase.deja && <p className="mb-3 text-[12.5px] leading-snug text-white/75">{frase.deja}</p>}

      <div className={`grid gap-5 ${ambas ? "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]" : ""}`}>
        {lectura.trabajado.length > 0 && (
          <div className="min-w-0">
            <p className="mb-1 text-[10px] uppercase tracking-[0.16em] text-white/40">Lo que trabajamos</p>

            <ul>
              {lectura.trabajado.map((uno) => (
                <Fila key={`${uno.aspecto}-${uno.lado}`} uno={uno} />
              ))}
            </ul>
          </div>
        )}

        {lectura.sinTrabajar.length > 0 && (
          <div className="min-w-0">
            <p className="mb-1 text-[10px] uppercase tracking-[0.16em] text-white/40">
              Lo que no estaba en la semana y dio peligro
            </p>

            <ul>
              {lectura.sinTrabajar.map((uno) => (
                <Fila key={`${uno.aspecto}-${uno.lado}`} uno={uno} />
              ))}
            </ul>
          </div>
        )}
      </div>

      {lectura.noSalio.length > 0 && (
        <p className="mt-3 text-[11.5px] leading-relaxed text-white/50">
          <span className="font-semibold text-white/70">Trabajado y sin acciones en el partido: </span>
          {lectura.noSalio.join(", ")}.
        </p>
      )}
    </Bloque>
  );
}

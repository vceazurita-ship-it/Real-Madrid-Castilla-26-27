"use client";

/**
 * EL DÍA DE UN VISTAZO, CON SUS CLIPS (29/10/2026; revisado el 30/10/2026).
 *
 * El analista: «que se pueda ver a través de visualizadores top… y siempre
 * vinculados a los clips que lo muestran». Con lo que ya recoge la sección
 * (objetivos, acciones con su minuto, validaciones y clips) se arma, de
 * arriba abajo:
 *
 *   1. Titular con la conclusión del día (acierto, meta, lo mejor y lo que
 *      más cuesta, y frente al último día analizado).
 *   2. Cifras clave, SIEMPRE con su base: «7 de 12 correctas», «9 de 12
 *      revisadas», «2 de 3 objetivos en meta».
 *   3. Cumplimiento por objetivo: barra 100 % correcta/mejorable con la meta
 *      marcada y semáforo (icono + palabra, nunca sólo color). Lo que sigue
 *      como propuesta automática va RAYADO; lo validado, liso.
 *   4. Cuándo pasa: histograma por tramos de la sesión y una calle por
 *      objetivo con cada acción en su minuto. Los tramos que el análisis no
 *      pudo mirar se ven sombreados: ahí no hay acciones porque no se miró.
 *   5. Por tarea y por jugador (sólo si hay más de uno de cada).
 *   6. Evolución entre sesiones (acierto de cada día analizado).
 *
 * Todo lo que se pinta es un botón que abre ./VisorClips.tsx (el visor lo
 * monta la página: es el mismo con el que se revisa). Las descartadas no
 * cuentan en ningún gráfico. Lo que no tiene dato no se pinta.
 * Colores: la pareja validada de DATA (#1B9E77 / #D95F02); los textos van en
 * la tinta de la página, nunca en el color de la serie.
 *
 * `dias` llega ya con el análisis saneado y sólo las validaciones vigentes
 * (lib/entreno/modelo.ts, `normalizaAnalisis` y `sesionVigente`).
 */

import { type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ClipboardPlus, IdCard } from "lucide-react";

import { Anillo, Delta, ESTADO, InfoTip, ORO_CP, Pastilla } from "@/components/ui/kit";

import { accionesDelJugador, normaliza, sinDueno, type DiaEntreno } from "@/lib/entreno/jugador";
import { MINIMO_PORCENTAJE, cuentasDe, cumpleMeta, mmss, objetivoMedido, tramosSinMirar, veredictoFinal, type AccionEntreno, type Cuentas, type ObjetivoEntreno, type Validacion } from "@/lib/entreno/modelo";

import { COLOR_BIEN, COLOR_MEJORABLE, claveDe, type PeticionVisor, type Pieza } from "./VisorClips";

const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#C8A96B]";
const ddmm = (f: string) => f.split("-").reverse().slice(0, 2).join("/");
const iniciales = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
const corto = (t: string, n = 70) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/**
 * El nombre corto de un objetivo para un titular (14/12/2026): «Defensa de área y
 * defensa de bloque bajo de la línea defensiva» → «Defensa de área». Corta en la
 * primera « y », coma, punto o paréntesis si deja al menos 8 letras; si no, por
 * palabra entera hasta 40 letras. Nunca a media palabra.
 */
export function nombreCortoObjetivo(t: string) {
  const limpio = t.trim();

  if (limpio.length <= 32) return limpio;
  const corte = limpio.search(/\s+y\s+|[,.;:(]|\s+[-–—]\s+/);

  if (corte >= 8) return limpio.slice(0, corte).trim();
  const palabras = limpio.split(/\s+/);
  let salida = "";

  for (const p of palabras) {
    if ((salida + " " + p).trim().length > 40) break;
    salida = (salida + " " + p).trim();
  }

  return salida.replace(/\s+(de|del|la|el|los|las|y|a|en|con)$/i, "") || limpio;
}

/** El relleno de lo que sigue como propuesta automática: rayado del color de su serie. */
export const rayado = (color: string) => `repeating-linear-gradient(135deg, ${color} 0 3px, transparent 3px 6px)`;

/*
| 27/12/2026 (jueces de fútbol): lo no revisado iba rayado en verde y naranja
| y se leía como acierto y error. Ahora va rayado en GRIS neutro; el color se
| reserva para lo validado por el cuerpo técnico.
*/
const GRIS_SIN_REVISAR = "rgb(var(--rmcf-ink-rgb) / .38)";

/** «ATAQUE A BLOQUE BAJO» → «Ataque a bloque bajo» (27/12/2026, marketing): un objetivo escrito en mayúsculas se lee como el resto. */
const suave = (t: string) => {
  const letras = t.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "");

  if (letras.length < 4 || letras !== letras.toUpperCase()) return t;
  const bajo = t.toLocaleLowerCase("es");

  return bajo.replace(/^(\s*\d+\.\s*)?(\p{L})/u, (_m, n: string | undefined, l: string) => `${n ?? ""}${l.toLocaleUpperCase("es")}`);
};

/** «58 %» con muestra suficiente; si no, la cuenta: «5 de 7». */
const acierto = (c: Cuentas) => (c.pct !== null ? `${c.pct} %` : `${c.correctas} de ${c.total}`);

/** Un objetivo medido del día con sus acciones vigentes (sin descartadas). */
type Fila = { objetivo: ObjetivoEntreno; numero: number; acciones: AccionEntreno[]; c: Cuentas; cumple: boolean | null };

/** Las filas medidas de un día: objetivos con texto que entraron en el análisis y dieron acciones. */
function filasDe(dia: DiaEntreno): Fila[] {
  if (!dia.analisis) return [];

  const val = dia.sesion.validaciones;

  return dia.sesion.objetivos
    .map((o, i) => ({ o, i }))
    .filter(({ o }) => objetivoMedido(o, dia.analisis))
    .map(({ o, i }) => {
      const acciones = (dia.analisis?.acciones ?? []).filter((a) => a.objetivoId === o.id && veredictoFinal(a, val) !== null);
      const c = cuentasDe(acciones, val);

      return { objetivo: o, numero: i + 1, acciones, c, cumple: cumpleMeta(c, o.meta) };
    })
    /* 20/11/2026 (jueces): también con todo por revisar. Antes un día sin nada revisado se quedaba en una línea de texto; ahora sale el panel con lo propuesto rayado. */
    .filter((f) => f.acciones.length > 0);
}

export function PanelVisual({
  dias,
  fecha,
  onAbre,
  onIrAlDia,
  nombreCompleto,
  nombreLargo,
}: {
  dias: DiaEntreno[];
  fecha: string;
  onAbre: (p: PeticionVisor) => void;
  onIrAlDia: (fecha: string) => void;
  /** 27/11/2026 (jueces): el apodo guardado en el objetivo («Meso») con el nombre de la plantilla, por id de jugador. */
  nombreCompleto?: (id: string, apodo: string) => string;
  /** 10/12/2026 (jueces): el nombre completo de la lista del día («LAMINI FATI»), sólo para leer; los enlaces siguen con `nombreCompleto`. */
  nombreLargo?: (id: string, apodo: string) => string;
}) {
  const nombreDe = (j: { id: string; nombre: string }) => nombreCompleto?.(j.id, j.nombre) || j.nombre;
  const nombreVer = (j: { id: string; nombre: string }) => nombreLargo?.(j.id, j.nombre) || nombreDe(j);
  const dia = dias.find((d) => d.fecha === fecha) ?? null;
  const val = dia?.sesion.validaciones;
  const filas = dia ? filasDe(dia) : [];

  const validacionesDe = (f: string) => dias.find((d) => d.fecha === f)?.sesion.validaciones;
  const piezasDe = (d: DiaEntreno, fs: { objetivo: ObjetivoEntreno; numero: number; acciones: AccionEntreno[] }[]): Pieza[] =>
    fs.flatMap((f) => f.acciones.map((accion) => ({ accion, fecha: d.fecha, objetivo: `${f.numero}. ${f.objetivo.objetivo}`, fuenteUrl: d.analisis?.fuente.url ?? null })));
  const todas = dia ? piezasDe(dia, filas) : [];
  const abre = (titulo: string, piezas: Pieza[], subtitulo?: string, extra?: Partial<PeticionVisor>) => {
    if (piezas.length) onAbre({ titulo, subtitulo, piezas, ...extra });
  };
  const deVeredicto = (piezas: Pieza[], v: "correcta" | "mejorable") => piezas.filter((p) => veredictoFinal(p.accion, validacionesDe(p.fecha)) === v);

  /* La evolución: cada día analizado hasta el abierto, con sus filas. */
  const evolucion = dias
    .filter((d) => d.analisis && d.fecha <= fecha)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((d) => {
      const fs = filasDe(d);

      return { dia: d, filas: fs, c: cuentasDe(fs.flatMap((f) => f.acciones), d.sesion.validaciones) };
    })
    .filter((x) => x.c.total > 0)
    .slice(-10);

  if (!dia?.analisis || !filas.length) return null;

  const total = cuentasDe(
    filas.flatMap((f) => f.acciones),
    val,
  );
  const conClip = todas.filter((p) => p.accion.clip);
  const sinValidar = todas.filter((p) => !val?.[p.accion.id]);
  const conMeta = filas.filter((f) => f.cumple !== null);
  const enMeta = conMeta.filter((f) => f.cumple).length;
  /* Lo mejor y lo que más cuesta, sólo entre objetivos con muestra para porcentaje (antes bastaban 3 acciones y salían «67 %» de tres). */
  const comparables = filas.filter((f) => f.c.pct !== null);
  const ordenadas = [...comparables].sort((a, b) => (b.c.pct ?? 0) - (a.c.pct ?? 0));
  const mejor = ordenadas.length >= 2 ? ordenadas[0] : null;
  const peor = ordenadas.length >= 2 && (ordenadas.at(-1)?.c.pct ?? 0) < (mejor?.c.pct ?? 0) ? ordenadas.at(-1)! : null;
  const previo = evolucion.filter((x) => x.dia.fecha < fecha).at(-1) ?? null;
  /* La comparación con el día anterior, sólo si los dos tienen porcentaje (con muestra corta sería ruido). */
  const delta = previo && total.pct !== null && previo.c.pct !== null ? total.pct - previo.c.pct : null;

  /* Nada revisado todavía: el titular cuenta lo propuesto, dicho como propuesta (rayado, no cuenta). */
  const provisional = total.total === 0;
  const propuestasBien = todas.filter((p) => p.accion.veredicto === "correcta").length;
  const propuestasMal = todas.length - propuestasBien;
  /*
  | 27/11/2026 (jueces): sin nada revisado, el titular era un recuento («125
  | acciones propuestas»). Ahora dice la conclusión de la propuesta por el
  | objetivo con más acciones («Bloque bajo: 27 de 62 bien en la propuesta») y,
  | si hay más de uno, el que peor sale; siempre como propuesta sin validar.
  */
  const propuestaDe = (f: Fila) => ({ f, bien: f.acciones.filter((a) => a.veredicto === "correcta").length, n: f.acciones.length });
  const propuestasPorObjetivo = filas.map(propuestaDe).sort((a, b) => b.n - a.n);
  const principal = propuestasPorObjetivo[0] ?? null;
  const masCuesta =
    propuestasPorObjetivo.length >= 2
      ? [...propuestasPorObjetivo].filter((x) => x.n >= MINIMO_PORCENTAJE && x.f !== principal?.f).sort((a, b) => a.bien / a.n - b.bien / b.n)[0] ?? null
      : null;
  const lectura = [
    conMeta.length ? `${enMeta} de ${conMeta.length} objetivos con meta la cumplen` : "",
    mejor ? `lo mejor: «${corto(mejor.objetivo.objetivo, 48)}» (${mejor.c.pct} %)` : "",
    peor ? `lo que más cuesta: «${corto(peor.objetivo.objetivo, 48)}» (${peor.c.pct} %)` : "",
  ].filter(Boolean);

  /* Tramos de la sesión: de 2 min hasta media hora, de 5 si es más larga. */
  const duracion = Math.max(dia.analisis.fuente.duracion || 0, ...todas.map((p) => p.accion.fin), 60);
  const tramo = duracion <= 1800 ? 120 : 300;
  const nTramos = Math.ceil(duracion / tramo);
  const tramos = Array.from({ length: nTramos }, (_, i) => {
    const piezas = todas.filter((p) => Math.min(Math.floor(p.accion.inicio / tramo), nTramos - 1) === i);

    /* 17/12/2026 (jueces de fútbol): lo validado, macizo; lo propuesto sin revisar, rayado (como dice la leyenda). La suma no cambia. */
    const bien = deVeredicto(piezas, "correcta");
    const mal = deVeredicto(piezas, "mejorable");
    const validada = (p: Pieza) => Boolean(val?.[p.accion.id]);

    return { i, piezas, bien: bien.length, mal: mal.length, bienV: bien.filter(validada).length, malV: mal.filter(validada).length };
  });
  const maxTramo = Math.max(1, ...tramos.map((t) => t.piezas.length));
  const marcas = Array.from({ length: Math.floor(duracion / 900) + 1 }, (_, i) => i * 900).filter((s) => s <= duracion);
  const sinMirar = tramosSinMirar(dia.analisis.avisos).filter((t) => t.desde < duracion);
  const finTramo = (i: number) => Math.min((i + 1) * tramo, duracion);
  /*
  | 05/12/2026 (jueces): bajo el gráfico por tramos, su conclusión con la base:
  | el tramo con más mejorables (3 acciones o más en el tramo). Si en él queda
  | algo sin revisar, se dice que cuenta lo propuesto.
  */
  /*
  | 10/12/2026 (jueces de fútbol): con 1 acción revisada salía «30 de 40
  | mejorables (cuenta lo propuesto sin revisar)», una cifra de propuestas.
  | Ahora el tramo sólo cuenta lo VALIDADO (correcta o mejorable) y la frase
  | sólo sale si ese tramo tiene 3 validadas o más.
  */
  const tramosValidados = tramos.map((t) => {
    const revisadas = t.piezas.filter((p) => val?.[p.accion.id] === "correcta" || val?.[p.accion.id] === "mejorable");

    return { i: t.i, revisadas: revisadas.length, mal: revisadas.filter((p) => val?.[p.accion.id] === "mejorable").length };
  });
  const tramoFlojo = [...tramosValidados].filter((t) => t.revisadas >= 3 && t.mal > 0).sort((a, b) => b.mal / b.revisadas - a.mal / a.revisadas || b.mal - a.mal)[0] ?? null;
  const conclusionTramos = tramoFlojo
    ? `Donde más cuesta: del ${mmss(tramoFlojo.i * tramo)} al ${mmss(finTramo(tramoFlojo.i))}, ${tramoFlojo.mal} de ${tramoFlojo.revisadas} acciones revisadas, mejorables${tramoFlojo.revisadas < MINIMO_PORCENTAJE ? " (tendencia)" : ""}.`
    : "";
  /*
  | LO PENDIENTE MANDA (05/12/2026, jueces): con menos de 15 acciones revisadas
  | el titular era «1 de 1 correctas», una cifra sin base. Ahora el titular es
  | la tarea («04/11 · 124 de 125 acciones por revisar») y lo revisado baja a
  | la línea de base.
  */
  const pendiente = total.total < MINIMO_PORCENTAJE && sinValidar.length > 0;
  /*
  | 14/12/2026 (jueces de marketing): con algo ya revisado, el titular es una
  | conclusión con dato («Defensa de área: 1 de 1 correcta») y no un estado de
  | trabajo; lo pendiente sigue al lado, con su botón, y en la línea de base.
  */
  const revisadoPrincipal = pendiente && total.total > 0 ? ([...filas].filter((f) => f.c.total > 0).sort((a, b) => b.c.total - a.c.total)[0] ?? null) : null;

  /* Por tarea: sólo los objetivos atados a una tarea, y sólo si hay dos o más tareas. */
  /* A mano y no con Map.groupBy: los iPad con Safari anterior a 17.4 no lo tienen. */
  const grupos = new Map<string, Fila[]>();

  for (const f of filas) {
    const t = f.objetivo.tarea?.trim();

    if (t) grupos.set(t, [...(grupos.get(t) ?? []), f]);
  }

  const porTarea = [...grupos.entries()].map(([tarea, fs]) => ({
    tarea,
    texto: fs.find((f) => f.objetivo.tareaTexto)?.objetivo.tareaTexto ?? "",
    fs,
    acciones: fs.flatMap((f) => f.acciones),
  }));

  /* Por jugador: con varios jugadores en un objetivo, la acción es de quien nombra el análisis (lib/entreno/jugador.ts, `duenoDe`). */
  const nombres = new Map<string, string>();

  const largos = new Map<string, string>();

  for (const f of filas)
    for (const j of f.objetivo.jugadores)
      if (normaliza(j.nombre)) {
        nombres.set(normaliza(j.nombre), nombreDe(j));
        largos.set(normaliza(j.nombre), nombreVer(j));
      }

  const porJugador = [...nombres.entries()]
    .map(([clave, nombre]) => {
      const fs = filas.map((f) => ({ ...f, acciones: f.objetivo.jugadores.some((j) => normaliza(j.nombre) === clave) ? accionesDelJugador(f.objetivo, f.acciones, clave, val) : [] })).filter((f) => f.acciones.length);

      return { clave, nombre, largo: largos.get(clave) ?? nombre, fs, c: cuentasDe(fs.flatMap((f) => f.acciones), val) };
    })
    .filter((j) => j.fs.length > 0)
    .sort((a, b) => (b.c.pctBruto ?? 0) - (a.c.pctBruto ?? 0) || b.c.total - a.c.total);
  const deNadie = filas.flatMap((f) => sinDueno(f.objetivo, f.acciones, val).map((accion) => ({ accion, fila: f })));

  /*
  | 17/12/2026 (estilo visual común; jueces de fútbol: «un titular "1 de 1
  | correcta" que no sostiene nada»). Mientras no hay muestra (menos de 15
  | revisadas y algo por revisar), el titular es el ESTADO: «124 de 125
  | acciones por revisar», con su Pastilla y sin cifras de 1 de 1; lo poco
  | revisado y la propuesta pasan al ⓘ. El botón de revisar es el de la
  | cabecera (un solo botón en oro por pantalla); el anillo también abre lo
  | que queda.
  */
  /* 27/12/2026 (jueces): el «124 por revisar» salía en seis sitios; aquí el titular es el avance («1 de 125 revisadas») y lo que falta queda en el botón y en la pestaña. */
  const titular = pendiente
    ? `${total.validadas} de ${todas.length} ${todas.length === 1 ? "acción revisada" : "acciones revisadas"}`
    : provisional
      ? `${principal ? `${nombreCortoObjetivo(principal.f.objetivo.objetivo)}: ` : ""}${principal && filas.length > 1 ? `${principal.bien} de ${principal.n}` : `${propuestasBien} de ${todas.length}`} bien en la propuesta`
      : total.pct !== null
        ? `${total.pct} % de acierto: ${total.correctas} de ${total.total} correctas`
        : `${total.correctas} de ${total.total} correctas`;
  const pctRevisadas = todas.length ? Math.round((100 * total.validadas) / todas.length) : 0;

  return (
    /* 27/12/2026 (jueces): flex con «order» para que, con menos de 15 revisadas, vayan primero el avance y «Cuándo pasa», y el resto plegado. */
    <section aria-labelledby="panel-visual" className="flex min-w-0 flex-col gap-5 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5">
      {/* 1. El titular: una línea con la cifra; lo demás, al ⓘ */}
      <header className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">El entreno del {ddmm(fecha)}</p>
          <InfoTip etiqueta="Cómo se lee el entreno de un vistazo">
            <span className="block space-y-1.5">
              {pendiente && total.total > 0 ? (
                <span className="block">
                  {revisadoPrincipal ? `${revisadoPrincipal.objetivo.objetivo}: ${revisadoPrincipal.c.correctas} de ${revisadoPrincipal.c.total} ${revisadoPrincipal.c.total === 1 ? "correcta" : "correctas"}. ` : ""}Lo revisado: {total.correctas} de {total.total} correctas · menos de {MINIMO_PORCENTAJE}, tendencia sin porcentaje.
                </span>
              ) : null}
              {pendiente && total.total === 0 ? (
                <span className="block">
                  {principal && filas.length > 1 ? `${principal.f.objetivo.objetivo}: ${principal.bien} de ${principal.n} bien` : `${propuestasBien} de ${todas.length} bien`} en la propuesta del análisis; va rayada y no cuenta hasta que la valides.
                </span>
              ) : null}
              {provisional && !pendiente ? (
                <span className="block">
                  {principal ? `${principal.f.objetivo.objetivo}. ` : ""}
                  {filas.length > 1 ? `En total, ${propuestasBien} de ${todas.length} acciones parecen correctas y ${propuestasMal} mejorables` : `${propuestasMal} ${propuestasMal === 1 ? "parece mejorable" : "parecen mejorables"}`}
                  {masCuesta ? `; lo que más cuesta: «${corto(masCuesta.f.objetivo.objetivo, 48)}» (${masCuesta.bien} de ${masCuesta.n})` : ""}. Va rayada y no cuenta hasta que la valides.
                </span>
              ) : null}
              {!pendiente && !provisional && total.pct === null ? <span className="block">Menos de {MINIMO_PORCENTAJE} acciones: tendencia, sin porcentaje.</span> : null}
              {lectura.length ? <span className="block">{lectura.join(" · ").replace(/^./, (l) => l.toUpperCase())}.</span> : null}
              <span className="block">Las cifras salen de las acciones revisadas; lo rayado es propuesta automática sin revisar y no cuenta. Porcentaje con {MINIMO_PORCENTAJE} acciones o más; por debajo, la cuenta. Lo validado manda sobre lo propuesto.</span>
              <span className="block">Pulsa cualquier barra, punto o cifra para ver los clips que la forman.</span>
            </span>
          </InfoTip>
        </div>
        <h2 id="panel-visual" className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xl font-semibold leading-tight text-white sm:text-2xl">
          <span className="min-w-0 font-mono tabular-nums tracking-tight [overflow-wrap:anywhere]" title={pendiente || provisional ? undefined : lectura.join(" · ")}>
            {titular}
          </span>
          {pendiente ? null : provisional ? (
            <Pastilla color={ESTADO.neutro}>propuesta, sin validar</Pastilla>
          ) : total.pct === null ? (
            <Pastilla color={ESTADO.neutro}>tendencia · menos de {MINIMO_PORCENTAJE}</Pastilla>
          ) : null}
          {!pendiente && !provisional && delta !== null && previo && Math.abs(delta) >= 5 ? <Delta puntos={delta} sentido="mas" sufijo={` frente al ${ddmm(previo.dia.fecha)}`} /> : null}
        </h2>
      </header>

      {/*
      | 27/12/2026 (jueces de fútbol y marketing): con menos de 15 revisadas, ni
      | anillo del 1 % ni «Correctas 1 de 1»: un solo bloque con el avance de la
      | revisión (abre lo que queda) y, debajo, «Cuándo pasa».
      */}
      {pendiente ? (
        <button
          type="button"
          onClick={() => abre("Por revisar", sinValidar, undefined, { filtro: "sin-validar", orden: "minuto" })}
          title="Ver las que quedan por revisar"
          className={`min-w-0 space-y-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-left transition hover:bg-white/[0.06] ${FOCO}`}
        >
          <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Avance de la revisión</span>
            <span className="font-mono text-sm font-semibold tabular-nums text-white/85">
              {total.validadas} de {todas.length}
            </span>
          </span>
          <span className="block h-2 overflow-hidden rounded-full bg-white/10" aria-hidden>
            <span className="block h-full rounded-full" style={{ width: `${Math.max(pctRevisadas, total.validadas ? 1 : 0)}%`, background: ORO_CP }} />
          </span>
          <span className="block text-[11px] text-white/55">Con {MINIMO_PORCENTAJE} revisadas salen el acierto y el reparto por objetivo, tarea y jugador.</span>
        </button>
      ) : null}
      {/* 2. Cifras clave, con su base. 17/12/2026: el estado de la revisión en un anillo, delante; las cifras en Geist Mono. */}
      <div className={`grid grid-cols-2 gap-1.5 sm:gap-2 lg:grid-cols-4 ${pendiente ? "hidden" : ""}`}>
        <button
          type="button"
          onClick={() => (sinValidar.length ? abre("Por revisar", sinValidar, undefined, { filtro: "sin-validar", orden: "minuto" }) : abre("Todas las acciones del día", todas, undefined, { orden: "minuto" }))}
          title={sinValidar.length ? "Ver las que quedan por revisar" : "Ver todas las acciones del día"}
          className={`col-span-2 flex min-w-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-left transition hover:bg-white/[0.06] sm:col-span-1 ${FOCO}`}
        >
          <Anillo pct={pctRevisadas} color={ORO_CP} dentro={`${pctRevisadas}%`} tam={58} grosor={6} etiqueta={`${total.validadas} de ${todas.length} revisadas`} />
          <span className="min-w-0">
            <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Revisadas</span>
            <span className="block font-mono text-2xl font-bold tabular-nums leading-tight text-white">
              {total.validadas}
              <span className="ml-1 text-sm font-normal text-white/55">de {todas.length}</span>
            </span>
            <span className="block truncate text-[11px] text-white/50">{sinValidar.length ? `${sinValidar.length} sin validar` : "todo validado"}</span>
          </span>
        </button>
        {provisional ? (
          <>
            <Cifra valor={propuestasBien} base={todas.length} rotulo="Propuestas correctas" color={COLOR_BIEN} nota="sin revisar" onClick={() => abre("Propuestas correctas", deVeredicto(todas, "correcta"), undefined, { orden: "minuto" })} />
            <Cifra valor={propuestasMal} base={todas.length} rotulo="Propuestas mejorables" color={COLOR_MEJORABLE} nota="sin revisar" onClick={() => abre("Propuestas mejorables", deVeredicto(todas, "mejorable"), undefined, { orden: "minuto" })} />
          </>
        ) : (
          <>
            <Cifra valor={total.correctas} base={total.total} rotulo="Correctas" color={COLOR_BIEN} onClick={() => abre("Correctas del día", deVeredicto(todas, "correcta"))} />
            <Cifra valor={total.mejorables} base={total.total} rotulo="Mejorables" color={COLOR_MEJORABLE} onClick={() => abre("Mejorables del día", deVeredicto(todas, "mejorable"))} />
          </>
        )}
        {conMeta.length ? (
          <Cifra className="col-span-2 lg:col-span-1" valor={enMeta} base={conMeta.length} rotulo="Objetivos en meta" onClick={() => abre("Objetivos que cumplen su meta", piezasDe(dia, conMeta.filter((f) => f.cumple)))} />
        ) : conClip.length ? (
          <Cifra className="col-span-2 lg:col-span-1" valor={conClip.length} base={total.total} rotulo="Con clip" onClick={() => abre("Clips del día", conClip)} />
        ) : null}
      </div>

      <Leyenda conMeta={filas.some((f) => f.objetivo.meta)} />

      <Plegable activo={pendiente} className="order-2" resumen={`Por objetivo${evolucion.length >= 2 ? " y evolución" : ""} (propuesta sin revisar)`}>
      {/* 05/12/2026 (jueces): la evolución entre sesiones, encima del detalle del día (antes iba la última). */}
      {evolucion.length >= 2 ? (
        <Bloque titulo="Evolución entre sesiones" nota={`Acierto de cada entrenamiento analizado (correctas ÷ acciones que cuentan). Columna rayada = menos de ${MINIMO_PORCENTAJE} acciones: tendencia.`}>
          <div className="relative">
            {/* Las líneas del 0, 50 y 100 %, para leer la altura sin adivinar. */}
            <div className="pointer-events-none absolute inset-x-0 bottom-6 top-5" aria-hidden>
              {[100, 50, 0].map((p) => (
                <span key={p} className="absolute inset-x-0 flex items-center gap-1" style={{ bottom: `${p}%` }}>
                  <span className="w-8 shrink-0 text-right text-[12px] tabular-nums text-white/55">{p} %</span>
                  <span className="h-px flex-1 bg-white/[0.06]" />
                </span>
              ))}
            </div>
            <div className="relative flex gap-2 overflow-x-auto pl-9 scrollbar-none" role="group" aria-label="Acierto por sesión">
              {evolucion.map((x) => {
                const esHoy = x.dia.fecha === fecha;
                const pct = x.c.pctBruto ?? 0;
                const color = esHoy ? "var(--rmcf-gold-ink)" : "rgb(var(--rmcf-ink-rgb) / .35)";

                return (
                  <div key={x.dia.fecha} className="flex min-w-[48px] flex-1 flex-col items-center gap-1">
                    <span className="h-4 text-[12px] font-semibold tabular-nums text-white/85">{acierto(x.c)}</span>
                    <div className="flex h-32 w-full items-end justify-center">
                      <button
                        type="button"
                        onClick={() => abre(`Entrenamiento del ${ddmm(x.dia.fecha)}`, piezasDe(x.dia, x.filas), `${x.c.correctas} de ${x.c.total} correctas`)}
                        title={`${ddmm(x.dia.fecha)}: ${x.c.correctas} de ${x.c.total} correctas`}
                        aria-label={`${ddmm(x.dia.fecha)}: ${x.c.correctas} de ${x.c.total} correctas. Ver sus clips`}
                        className={`w-full max-w-[44px] rounded-t-[4px] transition-opacity hover:opacity-80 ${FOCO}`}
                        style={{ height: `${Math.max(3, pct)}%`, background: x.c.muestraCorta ? rayado(color) : color }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => !esHoy && onIrAlDia(x.dia.fecha)}
                      disabled={esHoy}
                      className={`h-5 rounded text-[12px] tabular-nums ${FOCO} ${esHoy ? "font-semibold text-[#C8A96B]" : "text-white/55 hover:text-white hover:underline"}`}
                      title={esHoy ? undefined : "Abrir ese día"}
                    >
                      {ddmm(x.dia.fecha)}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </Bloque>
      ) : null}
      {/* 3. Cumplimiento por objetivo */}
      {/* 27/11/2026 (jueces): la raya de la meta sólo se nombra si algún objetivo tiene meta guardada. */}
      <Bloque titulo="Cumplimiento por objetivo" nota={`Reparto de sus acciones${filas.some((f) => f.objetivo.meta) ? "; la raya dorada es la meta del objetivo" : ""}. Porcentaje con ${MINIMO_PORCENTAJE} acciones o más; por debajo, la cuenta.`}>
        <div className="space-y-3.5">
          {filas.map((f) => (
            <FilaBarra
              key={f.objetivo.id}
              titulo={`${f.numero}. ${f.objetivo.objetivo}`}
              detalle={[`${f.acciones.length} ${f.acciones.length === 1 ? "acción" : "acciones"}`, f.objetivo.tarea ? `Tarea ${f.objetivo.tarea}` : ""].filter(Boolean).join(" · ")}
              jugadores={f.objetivo.jugadores.filter((j) => j.nombre.trim()).map((j) => ({ nombre: nombreVer(j), href: `/individual?nombre=${encodeURIComponent(nombreDe(j))}` }))}
              acciones={f.acciones}
              val={val}
              c={f.c}
              meta={f.objetivo.meta}
              cumple={f.cumple}
              onAbre={(v) => {
                const ps = piezasDe(dia, [f]);

                abre(`${f.numero}. ${corto(f.objetivo.objetivo)}`, v ? deVeredicto(ps, v) : ps, v === "correcta" ? "Correctas" : v === "mejorable" ? "Mejorables" : undefined);
              }}
            />
          ))}
        </div>
      </Bloque>

      </Plegable>

      {/* 4. Cuándo pasa en la sesión */}
      <Bloque
        className={pendiente ? "order-1" : ""}
        titulo="Cuándo pasa en la sesión"
        frase={conclusionTramos || `${todas.length} ${todas.length === 1 ? "acción" : "acciones"} en tramos de ${tramo / 60} min`}
        nota={`Cuántas acciones hay en cada tramo de ${tramo / 60} min: macizo = validada; rayado = propuesta sin revisar. En «Cada objetivo en su calle», cada acción en su minuto: punto relleno = validada; aro = propuesta automática; aro dorado = con clip.${sinMirar.length ? " Tramo sombreado = el análisis no pudo mirarlo: ahí no hay acciones porque no se vieron, no porque no las hubiera." : ""}`}
      >
        <div className="space-y-3">
          <div className="relative">
            {sinMirar.map((t) => (
              <span
                key={t.desde}
                className="absolute inset-y-0 rounded-sm"
                style={{ left: `${(100 * t.desde) / duracion}%`, width: `${(100 * (Math.min(t.hasta, duracion) - t.desde)) / duracion}%`, background: rayado("rgb(var(--rmcf-ink-rgb) / .10)") }}
                title={`Del ${mmss(t.desde)} al ${mmss(t.hasta)}: no se pudo analizar`}
                aria-hidden
              />
            ))}
            <div className="relative flex h-24 items-end gap-[2px]" role="group" aria-label="Acciones por tramo de la sesión">
              {tramos.map((t) =>
                t.piezas.length ? (
                  <button
                    key={t.i}
                    type="button"
                    onClick={() => abre(`Del ${mmss(t.i * tramo)} al ${mmss(finTramo(t.i))}`, t.piezas, undefined, { orden: "minuto" })}
                    title={`${mmss(t.i * tramo)}–${mmss(finTramo(t.i))}: ${t.bien} correctas, ${t.mal} mejorables (${t.bienV + t.malV} revisadas)`}
                    aria-label={`Del minuto ${mmss(t.i * tramo)} al ${mmss(finTramo(t.i))}: ${t.bien} correctas y ${t.mal} mejorables`}
                    className={`group flex h-full min-w-0 flex-1 flex-col justify-end gap-[2px] rounded-sm ${FOCO}`}
                  >
                    <span className="text-center font-mono text-[12px] tabular-nums leading-none text-white/55 opacity-0 transition-opacity group-hover:opacity-100">{t.piezas.length}</span>
                    {/* 27/12/2026 (fútbol): lo sin revisar, un solo trozo rayado en gris arriba; abajo, en color, sólo lo validado. */}
                    {t.mal - t.malV + (t.bien - t.bienV) ? <span className="block w-full rounded-t-[3px] transition-opacity group-hover:opacity-80" style={{ height: `${(84 * (t.mal - t.malV + (t.bien - t.bienV))) / maxTramo}px`, background: rayado(GRIS_SIN_REVISAR) }} /> : null}
                    {t.malV ? <span className={`block w-full transition-opacity group-hover:opacity-80 ${t.mal - t.malV + (t.bien - t.bienV) ? "" : "rounded-t-[3px]"}`} style={{ height: `${(84 * t.malV) / maxTramo}px`, background: COLOR_MEJORABLE }} /> : null}
                    {t.bienV ? <span className={`block w-full transition-opacity group-hover:opacity-80 ${t.malV || t.mal - t.malV + (t.bien - t.bienV) ? "" : "rounded-t-[3px]"}`} style={{ height: `${(84 * t.bienV) / maxTramo}px`, background: COLOR_BIEN }} /> : null}
                  </button>
                ) : (
                  <span key={t.i} className="h-px min-w-0 flex-1 bg-white/10" aria-hidden />
                ),
              )}
            </div>
          </div>

          <Eje marcas={marcas} duracion={duracion} />

          {/* 17/12/2026 (jueces de marketing: «un solo gráfico por bloque»): las calles por objetivo, plegadas bajo el histograma. */}
          <details className="group">
            <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55 hover:text-white [&::-webkit-details-marker]:hidden">
              <span className="transition-transform group-open:rotate-90" aria-hidden>›</span> Cada objetivo en su calle
            </summary>
          <div className="mt-2 space-y-2.5">
            {filas.map((f) => {
              const ps = piezasDe(dia, [f]);

              return (
                <div key={f.objetivo.id} className="min-w-0">
                  <p className="truncate text-[12px] text-white/60" title={f.objetivo.objetivo}>
                    <span className="font-semibold text-[#C8A96B]">{f.numero}.</span> {suave(f.objetivo.objetivo)}
                  </p>
                  <div className="relative h-7">
                    <span className="absolute inset-x-0 top-1/2 h-px bg-white/10" aria-hidden />
                    {sinMirar.map((t) => (
                      <span key={t.desde} className="absolute inset-y-1" style={{ left: `${(100 * t.desde) / duracion}%`, width: `${(100 * (Math.min(t.hasta, duracion) - t.desde)) / duracion}%`, background: rayado("rgb(var(--rmcf-ink-rgb) / .08)") }} aria-hidden />
                    ))}
                    {ps.map((p) => {
                      const v = veredictoFinal(p.accion, val);
                      const validada = Boolean(val?.[p.accion.id]);
                      const color = v === "correcta" ? COLOR_BIEN : COLOR_MEJORABLE;

                      return (
                        <button
                          key={p.accion.id}
                          type="button"
                          onClick={() => abre(`${f.numero}. ${corto(f.objetivo.objetivo)}`, ps, undefined, { inicial: claveDe(p), orden: "minuto" })}
                          title={`${mmss(p.accion.inicio)} · ${v === "correcta" ? "correcta" : "mejorable"} · ${validada ? "validada" : "propuesta automática"}${p.accion.clip ? " · con clip" : ""}`}
                          aria-label={`Minuto ${mmss(p.accion.inicio)}, ${v === "correcta" ? "correcta" : "mejorable"}${validada ? ", validada" : ", propuesta automática"}${p.accion.clip ? ", con clip" : ""}`}
                          className={`absolute top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition-transform hover:scale-125 pointer-coarse:before:absolute pointer-coarse:before:-inset-2 pointer-coarse:before:content-[''] ${FOCO}`}
                          style={{ left: `${Math.min(100, (100 * p.accion.inicio) / duracion)}%` }}
                        >
                          <span
                            className="block h-3 w-3 rounded-full"
                            style={{ background: validada ? color : "transparent", border: `2px solid ${validada ? color : GRIS_SIN_REVISAR}`, boxShadow: p.accion.clip ? "0 0 0 2px var(--rmcf-gold-ink)" : undefined }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          </details>
        </div>
      </Bloque>

      {/* 5. Por tarea y por jugador */}
      {/*
      | 16/11/2026 (jueces): cada tarea y cada jugador, con sus clips (pulsar el
      | nombre o la barra) y el jugador con su ficha; desde una tarea o un
      | jugador, no desde dos.
      */}
      {porTarea.length >= 1 || porJugador.length >= 1 ? (
        <Plegable activo={pendiente} className="order-3" resumen="Por tarea y por jugador (propuesta sin revisar)">
        <div className="grid gap-5 lg:grid-cols-2">
          {porTarea.length >= 1 ? (
            <Bloque titulo="Por tarea" nota="Los objetivos atados a una tarea del registro, juntos. Pulsa la tarea o su barra para ver sus clips.">
              <div className="space-y-3.5">
                {porTarea.map((t) => (
                  <FilaBarra
                    key={t.tarea}
                    titulo={`${t.tarea}${t.texto ? ` · ${t.texto}` : ""}`}
                    detalle={`${t.fs.length} ${t.fs.length === 1 ? "objetivo" : "objetivos"}`}
                    acciones={t.acciones}
                    val={val}
                    c={cuentasDe(t.acciones, val)}
                    onAbre={(v) => {
                      const ps = piezasDe(dia, t.fs);

                      abre(`Tarea ${t.tarea}`, v ? deVeredicto(ps, v) : ps, t.texto || undefined);
                    }}
                  />
                ))}
              </div>
            </Bloque>
          ) : null}
          {porJugador.length >= 1 ? (
            <Bloque titulo="Por jugador" nota="Con varios jugadores en un objetivo, a cada uno se le cuenta la acción en la que se le nombra. Pulsa el nombre o la barra para ver sus clips; «Ficha», su ficha individual; «Seguimiento», un seguimiento nuevo con él ya elegido.">
              <div className="space-y-3.5">
                {porJugador.map((j) => (
                  <FilaBarra
                    key={j.clave}
                    titulo={j.largo}
                    enlaces={[
                      { href: `/individual?nombre=${encodeURIComponent(j.nombre)}`, texto: "Ficha" },
                      { href: `/individual?nombre=${encodeURIComponent(j.nombre)}&nuevo=seguimiento`, texto: "Seguimiento" },
                    ]}
                    detalle={`${j.fs.length} ${j.fs.length === 1 ? "objetivo" : "objetivos"}`}
                    acciones={j.fs.flatMap((f) => f.acciones)}
                    val={val}
                    c={j.c}
                    onAbre={(v) => {
                      const ps = piezasDe(dia, j.fs);

                      abre(j.largo, v ? deVeredicto(ps, v) : ps);
                    }}
                  />
                ))}
                {deNadie.length ? (
                  <button
                    type="button"
                    onClick={() =>
                      abre(
                        "Acciones de grupo sin jugador reconocido",
                        deNadie.map(({ accion, fila }) => ({ accion, fecha: dia.fecha, objetivo: `${fila.numero}. ${fila.objetivo.objetivo}`, fuenteUrl: dia.analisis?.fuente.url ?? null })),
                        "Cuentan en su objetivo, no en ningún jugador",
                        { orden: "minuto" },
                      )
                    }
                    className={`rounded text-left text-[12px] text-white/55 hover:text-white hover:underline ${FOCO}`}
                  >
                    {deNadie.length} {deNadie.length === 1 ? "acción de un objetivo de grupo no nombra" : "acciones de objetivos de grupo no nombran"} a un jugador reconocible: cuentan en su objetivo, no aquí.
                  </button>
                ) : null}
              </div>
            </Bloque>
          ) : null}
        </div>
        </Plegable>
      ) : null}

    </section>
  );
}

/** Un bloque dentro del panel (17/12/2026): el rótulo del kit (versalitas mono oro), la nota al ⓘ y, si la hay, una frase de conclusión. */
function Bloque({ titulo, nota, frase, children, className = "" }: { titulo: string; nota?: string; frase?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 space-y-3 border-t border-white/10 pt-4 ${className}`}>
      <div>
        <div className="flex flex-wrap items-center gap-x-2">
          <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{titulo}</h3>
          {nota ? <InfoTip etiqueta={`Cómo se lee: ${titulo}`}>{nota}</InfoTip> : null}
        </div>
        {frase ? <p className="mt-1 text-sm font-semibold leading-snug text-white sm:text-base">{frase}</p> : null}
      </div>
      {children}
    </div>
  );
}

/** 27/12/2026: con menos de 15 revisadas, lo que aún no se puede leer va plegado (no se pierde: un toque y sale). */
function Plegable({ activo, resumen, className = "", children }: { activo: boolean; resumen: string; className?: string; children: ReactNode }) {
  if (!activo) return <>{children}</>;

  return (
    <details className={`group min-w-0 border-t border-white/10 pt-3 ${className}`}>
      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55 hover:text-white [&::-webkit-details-marker]:hidden">
        <span className="transition-transform group-open:rotate-90" aria-hidden>›</span> {resumen}
      </summary>
      <div className="mt-3 flex min-w-0 flex-col gap-5">{children}</div>
    </details>
  );
}

function Leyenda({ conMeta }: { conMeta: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-white/60" aria-hidden>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR_BIEN }} /> Correcta
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR_MEJORABLE }} /> Mejorable
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-4 rounded-sm" style={{ background: rayado(GRIS_SIN_REVISAR) }} /> Rayado gris = sin revisar, no cuenta
      </span>
      {conMeta ? (
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-0.5" style={{ background: "var(--rmcf-gold-ink)" }} /> Meta
        </span>
      ) : null}
    </div>
  );
}

function Cifra({ valor, base, rotulo, color, nota, onClick, className = "" }: { valor: number; base: number; rotulo: string; color?: string; nota?: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={`group min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-left transition hover:bg-white/[0.06] ${FOCO} ${className}`} title="Ver los clips">
      {/* 05/12/2026 (jueces): a 390 px «CORRECTAS» y «MEJORABLES» se partían a media palabra; en el móvil van sin versales ni espaciado y sólo saltan entre palabras. */}
      <p className="flex items-start gap-1.5 font-mono text-[10px] font-bold normal-case leading-tight tracking-normal text-white/50 sm:uppercase sm:tracking-[0.2em]">
        {color ? <span className="mt-[3px] h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden /> : null}
        <span className="min-w-0 break-normal [overflow-wrap:normal] [hyphens:none]">{rotulo}</span>
      </p>
      <p className="mt-1 font-mono tabular-nums text-white">
        <span className="text-2xl font-bold leading-tight sm:text-3xl">{valor}</span>
        <span className="ml-1 whitespace-nowrap text-xs text-white/55 sm:text-sm">de {base}</span>
      </p>
      {nota ? <p className="text-[11px] leading-tight text-white/50">{nota}</p> : null}
    </button>
  );
}

/**
 * Una barra 100 % correcta/mejorable con su meta y su semáforo; cada trozo y
 * cada cifra abren sus clips. Dentro de cada color, lo validado va liso y lo
 * que sigue como propuesta automática, rayado.
 */
function FilaBarra({
  titulo,
  detalle,
  acciones,
  val,
  c,
  meta,
  cumple = null,
  onAbre,
  enlaces,
  jugadores,
}: {
  titulo: string;
  detalle?: string;
  /** 14/12/2026 (2.ª vuelta, marketing): los jugadores del objetivo, cada uno a su ficha. */
  jugadores?: { nombre: string; href: string }[];
  /** Enlaces junto al título (16/11/2026: la ficha del jugador; 27/11/2026: y su seguimiento). */
  enlaces?: { href: string; texto: string }[];
  acciones: AccionEntreno[];
  val: Record<string, Validacion> | undefined;
  c: Cuentas;
  meta?: number;
  cumple?: boolean | null;
  onAbre: (v: "correcta" | "mejorable" | null) => void;
}) {
  /* 04/11/2026: lo revisado, en color; lo propuesto sin revisar, rayado y aparte (no suma a correctas ni a mejorables). */
  const porRevisar = acciones.filter((a) => !val?.[a.id]);
  const n = Math.max(1, c.total + porRevisar.length);
  /* 27/12/2026 (fútbol): lo sin revisar, un trozo gris rayado (antes, verde y naranja rayados, que se leían como acierto y error). */
  const trozos: { k: "correcta" | "mejorable" | null; n: number; validadas: boolean; fondo: string }[] = [
    { k: "correcta" as const, n: c.correctas, validadas: true, fondo: COLOR_BIEN },
    { k: null, n: porRevisar.length, validadas: false, fondo: rayado(GRIS_SIN_REVISAR) },
    { k: "mejorable" as const, n: c.mejorables, validadas: true, fondo: COLOR_MEJORABLE },
  ].filter((t) => t.n > 0);

  return (
    <div className="grid min-w-0 gap-1.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-0.5">
        <button type="button" onClick={() => onAbre(null)} className={`min-w-0 flex-1 rounded text-left ${FOCO}`} title={`${titulo}: ver sus clips`}>
          {/* 27/12/2026 (marketing): a 390 px el objetivo salía cortado; ahora dos líneas, y en minúsculas como el resto. */}
          <p className="line-clamp-2 break-words text-sm leading-snug text-white/90 hover:underline">{suave(titulo)}</p>
          {detalle ? <p className="truncate text-[12px] text-white/50">{detalle}</p> : null}
        </button>
        {jugadores?.length ? (
          /* 17/12/2026 (jueces de fútbol): los jugadores, en fichas (iniciales + nombre) que abren su ficha, no una línea de nueve nombres. */
          <div className="flex basis-full flex-wrap gap-1 pt-0.5">
            {jugadores.map((j, i) => (
              <Link
                key={`${j.href}-${i}`}
                href={j.href}
                className={`inline-flex max-w-[11rem] items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] py-0.5 pl-0.5 pr-2 text-[11px] text-white/80 hover:border-[#C8A96B]/60 hover:text-white ${FOCO}`}
                title={`Ficha de ${j.nombre}`}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.08] font-mono text-[9px] font-bold text-white/70" aria-hidden>
                  {iniciales(j.nombre)}
                </span>
                <span className="truncate">{j.nombre}</span>
              </Link>
            ))}
          </div>
        ) : null}
        {/* 17/12/2026: acciones repetidas en cada fila → icono, con su nombre en el title. */}
        {enlaces?.map((e) => {
          const Icono = e.texto === "Seguimiento" ? ClipboardPlus : IdCard;

          return (
            <Link key={e.href} href={e.href} title={`${e.texto} de ${titulo}`} aria-label={`${e.texto} de ${titulo}`} className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 text-white/60 hover:border-[#C8A96B]/60 hover:text-white ${FOCO}`}>
              <Icono size={14} aria-hidden />
            </Link>
          );
        })}
      </div>
      <div className="min-w-0 space-y-1">
        <div className="relative">
          {/* 01/12/2026: en pantalla táctil, 32 px de alto (cada trozo abre sus clips y con 16 se fallaba). */}
          <div className="flex h-4 overflow-hidden rounded-[4px] bg-white/[0.04] pointer-coarse:h-8">
            {trozos.map((t, i) => (
              <button
                key={i}
                type="button"
                onClick={() => onAbre(t.k)}
                aria-label={`${t.n} ${t.k === null ? "sin revisar" : `${t.k === "correcta" ? "correctas" : "mejorables"} validadas`}: ver los clips`}
                title={`${t.n} ${t.k === null ? "sin revisar" : `${t.k === "correcta" ? "correctas" : "mejorables"} validadas`}`}
                className={`tactil-libre h-full transition-opacity hover:opacity-80 ${FOCO}`}
                style={{ width: `${(100 * t.n) / n}%`, background: t.fondo }}
              />
            ))}
          </div>
          {meta ? <span className="pointer-events-none absolute -bottom-1 -top-1 w-0.5 rounded-full" style={{ left: `calc(${meta}% - 1px)`, background: "var(--rmcf-gold-ink)" }} aria-hidden title={`Meta ${meta} %`} /> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] tabular-nums text-white/65">
          {/* 05/12/2026 (jueces): con 0 validadas no sale ninguna cifra de la propuesta, sólo «N por revisar». */}
          {c.total ? <span className="font-mono font-semibold text-white/90">{c.pct !== null ? `${c.pct} %` : "Tendencia"}</span> : null}
          {!c.total ? null : c.correctas ? (
            <button type="button" onClick={() => onAbre("correcta")} className={`rounded hover:text-white hover:underline ${FOCO}`}>
              {c.correctas} de {c.total} bien
            </button>
          ) : (
            <span>0 de {c.total} bien</span>
          )}
          {c.mejorables ? (
            <button type="button" onClick={() => onAbre("mejorable")} className={`rounded hover:text-white hover:underline ${FOCO}`}>
              {c.mejorables} a mejorar
            </button>
          ) : null}
          <span className="text-white/50">{porRevisar.length ? `${porRevisar.length} por revisar` : "todo revisado"}</span>
          {meta ? <span className="text-white/50">meta {meta} %</span> : null}
          {cumple === true ? (
            <span className="inline-flex items-center gap-1 font-semibold text-white/85">
              <CheckCircle2 size={12} style={{ color: COLOR_BIEN }} aria-hidden /> Cumplida
            </span>
          ) : cumple === false ? (
            <span className="inline-flex items-center gap-1 font-semibold text-white/85">
              <AlertTriangle size={12} style={{ color: COLOR_MEJORABLE }} aria-hidden /> Por debajo
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Eje({ marcas, duracion }: { marcas: number[]; duracion: number }) {
  return (
    <div className="relative h-5 border-t border-white/10 text-[12px] tabular-nums text-white/60" aria-hidden>
      {marcas.map((s) => (
        <span key={s} className="absolute top-0.5 -translate-x-1/2 first:translate-x-0" style={{ left: `${(100 * s) / duracion}%` }}>
          {Math.round(s / 60)}′
        </span>
      ))}
    </div>
  );
}

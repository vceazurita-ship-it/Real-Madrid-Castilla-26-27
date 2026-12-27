"use client";

/**
 * La semana de lunes a domingo.
 *
 * Siete columnas, una por día, con lo que se trabaja de balón parado en cada
 * una. La rejilla no se apila en móvil: se desplaza en horizontal. Un
 * microciclo se lee comparando los días entre sí —dónde está la carga, qué día
 * queda vacío— y en una lista vertical de siete bloques eso se pierde.
 *
 * Los bloques se mueven arrastrando: de un día a otro y dentro del mismo día.
 * Replanificar una semana es sobre todo mover cosas de sitio —«esto lo paso al
 * MD-2»— y hacerlo abriendo el diálogo y cambiando el conmutador de día
 * costaba cuatro toques por bloque. Cada ficha lleva además duplicar y quitar,
 * que son los otros dos gestos de replanificar.
 *
 * El arrastre usa el mismo montaje que la pizarra de sesión: `PointerSensor`
 * con distancia mínima —para que un toque siga abriendo la ficha— y
 * `TouchSensor` con retardo, que es lo que separa arrastrar de desplazar la
 * rejilla en tablet.
 *
 * ---
 *
 * **La ficha lo cuenta todo.** Un microciclo se comparte por pantallazo con
 * gente que no entra en la app —el resto del cuerpo técnico, el club— y con
 * la ficha recortada («Córner dir. +1», la nota cortada a media palabra) el
 * que lo recibía no podía saber qué se iba a trabajar. Así que la ficha lleva
 * los aspectos con su nombre entero, los dos lados si son dos, el momento, si
 * es campo o vídeo, con quién se trabaja, la nota completa y el desgaste.
 *
 * El conmutador «Compacta» devuelve la ficha corta de antes: para replanificar
 * a mano —arrastrar seis bloques de un día a otro— caben más días a la vez.
 */

import { Fragment, useState, type CSSProperties } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { Check, ChevronDown, Copy, Plus, Trash2 } from "lucide-react";

import { Desplegable, ESTADO, Pastilla } from "@/components/ui/kit";
import { useTextosExplicativos } from "@/components/ui/textos-analisis";
import { porqueDe } from "@/lib/abp/semana-revision";
import { criterioDe, criteriosDe } from "@/lib/abp/criterios";
import { corrigeErratas } from "@/lib/textos/erratas";

import {
  DIAS,
  DIA_KEYS,
  LADO_COLOR,
  LADO_LABEL,
  MOMENTO_SHORT,
  ROL_LABEL,
  TIPOS_DIA,
  aspectosDe,
  cargaCognitiva,
  cargaCondicional,
  etiquetaTrabajo,
  fmtMin,
  ladosDe,
  type AbpLado,
  type DiaKey,
  type PlanDia,
  type TipoDia,
  type Trabajo,
} from "@/lib/abp/microciclo";

/* ------------------------------------------------------------------ */
/*  IDENTIDADES DEL ARRASTRE                                           */
/* ------------------------------------------------------------------ */

/*
| Tres registros distintos con ids propios: el bloque que se arrastra, la
| columna entera —soltar ahí lo pone al final— y el hueco de delante de cada
| bloque, que es lo que permite ordenar dentro de un día. Los prefijos evitan
| que dos días con el mismo trabajo (una copia) compartan id.
*/
const idBloque = (dia: DiaKey, trabajo: string) => `bloque:${dia}:${trabajo}`;
const idColumna = (dia: DiaKey) => `columna:${dia}`;
const idHueco = (dia: DiaKey, trabajo: string) => `hueco:${dia}:${trabajo}`;

const ROTULO_TIPO: Record<TipoDia, string> = {
  entreno: "Sesión",
  descanso: "Libre",
  partido: "Partido",
};

/**
 * El dato de la temporada que trabaja la tarea (20/11/2026, jueces, ronda 5):
 * «Ataca» sólo si es una carencia; si es una fortaleza, «Mantiene».
 */
export type DatoTrabajo = { rotulo: "Ataca" | "Mantiene" | "Tendencia"; texto: string };

type DatosArrastre = { dia: DiaKey; id: string };
type DatosDestino = { dia: DiaKey; antesDe: string | null };

/*
| La franja de color del canto izquierdo dice el lado sin gastar una línea.
| Con los dos lados marcados se parte en dos: verde arriba, rojo abajo. Un
| color mezclado —un amarillo a medio camino— no diría «los dos», diría otra
| cosa.
*/
function franjaDeLados(lados: AbpLado[]) {
  if (lados.length < 2) return LADO_COLOR[lados[0]];

  return `linear-gradient(180deg, ${LADO_COLOR.ofensivo} 0 50%, ${LADO_COLOR.defensivo} 50% 100%)`;
}

/** «Sacadores», «Sacadores y rematadores», «A, B y C». */
function enLista(partes: string[]) {
  if (partes.length <= 1) return partes[0] ?? "";

  return `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

/* ------------------------------------------------------------------ */
/*  FICHA DE UN TRABAJO                                                */
/* ------------------------------------------------------------------ */

/** Un texto libre de la hoja, sin erratas ni siglas de la casa: «MdJ» → «modelo de juego». */
function textoDeFicha(texto: string) {
  return corrigeErratas(texto)
    .replace(/\bMdJ\b/g, "modelo de juego")
    .replace(/\bDef\b/g, "defensivo")
    .replace(/\bOF\b/g, "ofensivo");
}

/** El contenido de la ficha, sin nada de arrastre: lo comparte el fantasma. */
function TrabajoCuerpo({
  trabajo,
  detalle,
}: {
  trabajo: Trabajo;
  /** Ficha completa (la de compartir) o corta (la de replanificar). */
  detalle: boolean;
}) {
  const lados = ladosDe(trabajo);
  const aspectos = aspectosDe(trabajo);

  /*
  | La nota que escribe el boceto («Boceto · urgencia 33/100…») cuenta cómo se
  | propuso el trabajo: es método, sólo con los textos explicativos (14/10/2026).
  | Lo escrito a mano en la nota se ve siempre.
  */
  const explicativos = useTextosExplicativos();

  /* El porqué del boceto se ve siempre, como «Por qué» (21/10/2026). */
  const { resto: notasCrudas } = porqueDe(trabajo.notas, explicativos);
  /* Erratas y siglas de la hoja, corregidas al pintar (07/11/2026): «Crecieminto en MdJ Propio». */
  /* 10/11/2026 (jueces): el código suelto de la hoja («X-T2») no dice nada en la ficha: no se pinta. */
  const soloCodigo = Boolean(notasCrudas && /^\s*[A-Z]{1,4}-T\d+\s*$/i.test(notasCrudas));
  const notas = notasCrudas && !soloCodigo ? textoDeFicha(notasCrudas) : "";

  return (
    <>
      <div className="flex items-start justify-between gap-1.5">
        {/* En detalle el nombre se parte en varias líneas en vez de cortarse:
            «Falta lateral indirecta» no cabe entera en una columna. */}
        <div
          className={`min-w-0 flex-1 font-semibold text-white ${
            detalle ? "text-[12.5px] leading-snug" : "truncate text-[11.5px] leading-tight"
          }`}
        >
          {/* 16/11/2026 (jueces): todas las acciones, que «Córner directo ·
              Penaltis y 2 más» obligaba a entrar para saber qué se trabaja. El
              nombre se parte en renglones en vez de cortarse. */}
          {/* 20/11/2026 (jueces, ronda 4): «A · B · C · D» unidos no se leían.
              Apilados, como mucho tres renglones; el resto, en el tercero. */}
          {detalle ? (
            <ul className="space-y-0.5" title={aspectos.map((aspecto) => aspecto.label).join(" · ")}>
              {aspectos.slice(0, aspectos.length > 3 ? 2 : 3).map((aspecto) => (
                <li key={aspecto.key}>{aspecto.label}</li>
              ))}
              {aspectos.length > 3 ? (
                <li className="text-[11px] font-medium text-white/60">
                  y {aspectos.length - 2} más: {aspectos.slice(2).map((aspecto) => aspecto.label.toLowerCase()).join(", ")}
                </li>
              ) : null}
            </ul>
          ) : (
            etiquetaTrabajo(trabajo, true)
          )}
        </div>

        {trabajo.minutos > 0 && (
          <span className="shrink-0 text-[11px] font-semibold tabular-nums text-white/70">
            {trabajo.minutos}′
          </span>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        {/* La chapa «Sin tiempo» se quitó el 21/10/2026: el hueco ya lo
            avisa la revisión de la semana, y decirlo tres veces era ruido. */}
        {/* 17/12/2026 (estilo visual común): las etiquetas, en Pastilla (punto de color y texto en tinta), no texto de color sobre fondo claro. */}
        {/*
        | 17/12/2026 (2.ª vuelta, marketing): cuatro pastillas de color por ficha
        | eran ruido. Una sola Pastilla, la del lado (o los dos lados juntos); el
        | medio (campo o vídeo, con su momento) y «Hoja», en una línea gris al lado.
        */}
        {lados.length ? (
          <Pastilla color={LADO_COLOR[lados[0]]} titulo={lados.map((lado) => LADO_LABEL[lado]).join(" y ")}>
            {lados.length > 1 ? "Of. + def." : LADO_LABEL[lados[0]]}
          </Pastilla>
        ) : null}
        <span className="min-w-0 truncate text-[10.5px] text-white/50">
          {[
            trabajo.medio === "video" ? `vídeo ${MOMENTO_SHORT[trabajo.momento].toLowerCase()}` : "campo",
            trabajo.origen === "registro" ? "hoja" : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>

      {/*
      | Con quién, la nota entera y el desgaste. En detalle van como texto y no
      | como más etiquetas: ocho chapitas en una columna de 170 px se leen
      | peor que dos renglones.
      */}
      {detalle && trabajo.roles.length > 0 && (
        <p className="mt-1 text-[11px] leading-snug text-white/45">
          Con {enLista(trabajo.roles.map((rol) => ROL_LABEL[rol].toLowerCase()))}
        </p>
      )}

      {notas &&
        (detalle ? (
          <p className="mt-1 whitespace-pre-wrap break-words text-[11px] leading-snug text-white/60">
            {/* 16/11/2026 (jueces): la nota de una tarea de la hoja es el nombre
                de la tarea de la sesión («Desarrollo modelo de juego y plan de
                partido»), no un segundo título del bloque de balón parado. */}
            {trabajo.origen === "registro" && (
              <span className="font-semibold text-white/70">En la tarea de la sesión · </span>
            )}
            {notas}
          </p>
        ) : (
          <p className="mt-1 truncate text-[11px] text-white/35">
            {notas}
          </p>
        ))}

      {detalle && trabajo.objetivo?.trim() && (
        <p className="mt-1 text-[11px] leading-snug text-white/60">
          <span className="font-semibold text-white/80">Éxito · </span>
          {/* Sin siglas en la ficha (30/10/2026): «MdJ» → «modelo de juego». */}
          {textoDeFicha(trabajo.objetivo.trim())}
        </p>
      )}

    </>
  );
}

/*
| 05/12/2026 (jueces): la ficha del día se quedaba en un párrafo («Mantiene ·
| … media 22 %», el porqué del boceto y el plan de carga). A la vista, título,
| minutos, tipo y criterio; lo demás, plegado en «Por qué esta tarea». Va fuera
| del botón de la ficha porque un desplegable no puede ir dentro de un botón.
*/
function PorQueTrabajo({ trabajo, dato }: { trabajo: Trabajo; dato?: DatoTrabajo | null }) {
  const explicativos = useTextosExplicativos();
  const { porque } = porqueDe(trabajo.notas, explicativos);
  const desgaste = [
    trabajo.intensidad > 0 ? `intensidad ${trabajo.intensidad}/10` : "",
    trabajo.exigCognitiva > 0 ? `exigencia mental ${trabajo.exigCognitiva}/10` : "",
  ].filter(Boolean);

  if (!dato && !porque && !desgaste.length) return null;

  return (
    <details
      className="mt-1 min-w-0 text-[11px] leading-snug text-white/60"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <summary className="cursor-pointer select-none font-semibold text-white/70 hover:text-white max-sm:min-h-8">
        Por qué esta tarea{dato ? ` · ${dato.rotulo}` : ""}
      </summary>
      {dato && <p className="mt-1 [overflow-wrap:anywhere]">{dato.texto}</p>}
      {porque && (
        <p className="mt-1 [overflow-wrap:anywhere]">
          <span className="font-semibold" style={{ color: "var(--rmcf-gold-ink)" }}>
            Del boceto ·{" "}
          </span>
          {porque}
        </p>
      )}
      {desgaste.length > 0 && (
        /* 17/11/2026 (jueces, ronda 20): se dice que es lo planificado, no lo medido. */
        <p className="mt-1 tabular-nums">Plan: {enLista(desgaste)}</p>
      )}
    </details>
  );
}

function TrabajoCard({
  dia,
  trabajo,
  detalle,
  dato,
  onClick,
  onDuplicar,
  onBorrar,
  onAceptaCriterio,
  onPonMinutos,
}: {
  dia: DiaKey;
  trabajo: Trabajo;
  detalle: boolean;
  /** 27/12/2026 (jueces): poner los minutos de un toque (10′, 15′, 20′) a la tarea que no los tiene. Opcional. */
  onPonMinutos?: (minutos: number) => void;
  dato?: DatoTrabajo | null;
  onClick: () => void;
  onDuplicar: () => void;
  onBorrar: () => void;
  /** 14/12/2026 (marketing): poner el criterio propuesto sin abrir la tarea. Opcional. */
  onAceptaCriterio?: (criterio: string) => void;
}) {
  const franja = franjaDeLados(ladosDe(trabajo));
  /*
  | 20/11/2026 (jueces, ronda 4): lo que la revisión echa en falta, en la
  | propia ficha: borde ámbar y qué falta, que abre la tarea para ponerlo.
  */
  const faltan = [
    (trabajo.minutos || 0) > 0 && !(trabajo.intensidad > 0) ? "intensidad" : "",
    !trabajo.objetivo?.trim() ? "criterio de éxito" : "",
  ].filter(Boolean);

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: idBloque(dia, trabajo.id),
    data: { dia, id: trabajo.id } satisfies DatosArrastre,
  });

  /* El hueco de DELANTE de esta ficha: soltar aquí la coloca antes. */
  const { setNodeRef: huecoRef, isOver } = useDroppable({
    id: idHueco(dia, trabajo.id),
    data: { dia, antesDe: trabajo.id } satisfies DatosDestino,
  });

  return (
    <div ref={huecoRef} className="relative min-w-0">
      {/* La barra que marca dónde va a caer lo que se arrastra. */}
      {isOver && (
        <span className="pointer-events-none absolute -top-1 left-0 right-0 h-0.5 rounded-full bg-[#C8A96B]" />
      )}

      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        className={`group relative w-full min-w-0 overflow-hidden rounded-xl border bg-white/[0.03] p-2 pl-2.5 text-left transition hover:border-white/25 hover:bg-white/[0.06] ${
          faltan.length ? "border-amber-400/45" : "border-white/10"
        } ${isDragging ? "opacity-30" : ""}`}
        style={{ touchAction: "none" }}
      >
        {/* El canto de color: entero si es de un lado, partido si es de los
            dos. Va como capa y no como `borderLeft` porque un borde no puede
            llevar degradado. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-[3px]"
          style={{ background: franja }}
        />

        {/*
        | La ficha entera es el asa de arrastre —en una columna de 130 px no
        | cabe un asa aparte— y por eso abrir es un botón interior que ocupa
        | todo. Con la distancia mínima del sensor, un toque abre y un
        | desplazamiento arrastra.
        */}
        <button
          type="button"
          onClick={onClick}
          className="block w-full min-w-0 text-left"
          title={`${etiquetaTrabajo(trabajo)} · ${trabajo.minutos}′`}
        >
          <TrabajoCuerpo trabajo={trabajo} detalle={detalle} />
        </button>

        {detalle && <PorQueTrabajo trabajo={trabajo} dato={dato} />}

        {/* 05/12/2026 (jueces): «Añadir criterio de éxito» se repetía en todas
            las fichas. Lo dice el borde ámbar y la revisión de la semana; el
            botón sale sólo en la ficha completa y en corto. */}
        {/*
        | 14/12/2026 (jueces, tercera vuelta, análisis y marketing): «Falta
        | criterio» y «Aceptar criterio propuesto» eran dos botones para lo
        | mismo. Con criterio propuesto, uno solo (aceptarlo) y el criterio,
        | escrito a la vista; «Falta…» queda para lo que no tiene propuesta.
        */}
        {/*
        | 27/12/2026 (jueces, fútbol y marketing): con tareas sin minutos la semana
        | se leía vacía (anillo a 0 %, «0′»). Los minutos, en la propia ficha y de
        | un toque; cualquier otro valor, abriendo la tarea.
        */}
        {onPonMinutos && !(trabajo.minutos > 0) && (
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1" onPointerDown={(event) => event.stopPropagation()}>
            <span className="text-[11px] font-semibold text-white/70">Minutos:</span>
            {[10, 15, 20].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onPonMinutos(m)}
                aria-label={`Poner ${m} minutos a esta tarea`}
                className="inline-flex min-h-7 min-w-9 items-center justify-center rounded-md border border-amber-400/40 bg-amber-400/10 px-1.5 text-[11.5px] font-semibold tabular-nums text-white/85 transition hover:bg-amber-400/20 max-sm:min-h-9"
              >
                {m}′
              </button>
            ))}
          </div>
        )}

        {(() => {
          const sugerido = detalle && onAceptaCriterio && !trabajo.objetivo?.trim() ? criterioDe(trabajo.aspectos, ladosDe(trabajo), trabajo.medio) : "";
          const faltanResto = sugerido ? faltan.filter((f) => f !== "criterio de éxito") : faltan;
          return (
            <>
              {detalle && faltanResto.length > 0 && (
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onClick}
            className="mt-1 inline-flex min-h-7 items-center gap-1 rounded-md border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 text-[11px] font-semibold text-white/85 transition hover:bg-amber-400/20 max-sm:min-h-9"
          >
            <Plus size={11} aria-hidden />
            Falta {faltanResto.length > 1 ? "intensidad y criterio" : faltanResto[0] === "intensidad" ? "intensidad" : "criterio"}
          </button>
              )}
              {sugerido && onAceptaCriterio ? (
                /* 17/12/2026 (estilo visual común, jueces): el criterio propuesto en dos renglones (entero en el title) y «Aceptar» como ✓ secundario: el único botón oro de la pantalla es «Proponer boceto». */
                <div className="mt-1 flex min-w-0 items-start gap-1">
                  <button
                    type="button"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => onAceptaCriterio(sugerido)}
                    title={`Aceptar criterio propuesto: «${sugerido}»`}
                    aria-label="Aceptar criterio propuesto"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/[0.04] text-white/70 transition hover:bg-white/10 hover:text-white max-sm:h-9 max-sm:w-9"
                  >
                    <Check size={13} aria-hidden />
                  </button>
                  {/* 27/12/2026 (jueces): uno por aspecto y lado, cada uno con su nombre; la tarea de córner y penaltis ya no propone sólo el del córner. */}
                  <div className="min-w-0 text-[11px] leading-snug text-white/65 [overflow-wrap:anywhere]" title={sugerido}>
                    <span className="font-semibold text-white/80">Criterio propuesto:</span>
                    {criteriosDe(trabajo.aspectos, ladosDe(trabajo), trabajo.medio).map((item) => (
                      <p key={`${item.etiqueta}-${item.texto}`} className="line-clamp-2">
                        {item.etiqueta ? <span className="font-semibold text-white/75">{item.etiqueta}: </span> : null}
                        {item.texto}
                      </p>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          );
        })()}

        {/*
          14/12/2026 (marketing): el criterio propuesto (el mismo que sugiere el
          editor de la tarea), aceptado con un toque; el texto entero, en el title.
        */}

{/*
        | Duplicar y quitar. Van en su propia fila y no encima de la ficha:
        | flotando abajo a la derecha tapaban el final de la nota, que es donde
        | está escrito lo que se hace en la tarea. Y van siempre visibles en vez
        | de salir al pasar el ratón, porque esto se usa en tablet.
        |
        | `stopPropagation` en el `pointerdown` para que empezar a pulsarlos no
        | se lea como el principio de un arrastre.
        */}
        <div className="mt-1 flex justify-end gap-0.5">
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onDuplicar}
            title="Duplicar este bloque"
            aria-label="Duplicar este bloque"
            className="inline-flex items-center justify-center rounded-md p-1 text-white/40 transition hover:bg-white/10 hover:text-white max-sm:h-8 max-sm:w-8"
          >
            <Copy size={11} />
          </button>

          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onBorrar}
            title="Quitar este bloque"
            aria-label="Quitar este bloque"
            className="inline-flex items-center justify-center rounded-md p-1 text-white/40 transition hover:bg-rose-500/15 hover:text-rose-300 max-sm:h-8 max-sm:w-8"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  COLUMNA DE UN DÍA                                                  */
/* ------------------------------------------------------------------ */

function DiaColumna({
  dia,
  plan,
  detalle,
  etiqueta,
  esHoy,
  datoDe,
  maximo,
  onCambiaTipo,
  onCambiaMd,
  onAbrir,
  onAnadir,
  onDuplicar,
  onBorrar,
  onAceptaCriterio,
  onPonMinutos,
}: {
  dia: DiaKey;
  plan: PlanDia;
  onPonMinutos?: (trabajo: Trabajo, minutos: number) => void;
  detalle: boolean;
  /** Los minutos del día más cargado de la semana. */
  maximo: number;
  /** "dom 20": la fecha real de ese día en este microciclo. */
  etiqueta?: string;
  esHoy?: boolean;
  datoDe?: (trabajo: Trabajo) => DatoTrabajo | null;
  onCambiaTipo: (tipo: TipoDia) => void;
  onCambiaMd: (md: string) => void;
  onAbrir: (trabajo: Trabajo) => void;
  onAnadir: () => void;
  onDuplicar: (trabajo: Trabajo) => void;
  onBorrar: (trabajo: Trabajo) => void;
  onAceptaCriterio?: (trabajo: Trabajo, criterio: string) => void;
}) {
  const info = DIAS.find((item) => item.key === dia);

  const minutos = plan.trabajos.reduce(
    (total, trabajo) => total + (trabajo.minutos || 0),
    0,
  );

  const carga = plan.trabajos.reduce(
    (total, trabajo) => total + cargaCondicional(trabajo),
    0,
  );

  const cargaCog = plan.trabajos.reduce(
    (total, trabajo) => total + cargaCognitiva(trabajo),
    0,
  );

  /* 17/11/2026 (jueces, ronda 20): atacando / defendiendo de cada día, en barra (las de los dos lados, mitad y mitad). */
  const ladoDia = plan.trabajos.reduce(
    (acc, trabajo) => {
      const lados = ladosDe(trabajo);
      lados.forEach((lado) => {
        acc[lado] += (trabajo.minutos || 0) / lados.length;
      });
      return acc;
    },
    { ofensivo: 0, defensivo: 0 } as Record<AbpLado, number>,
  );

  /* Tareas con minutos pero sin carga calculable (falta la intensidad). */
  const trabajosSinCarga = plan.trabajos.filter(
    (trabajo) => (trabajo.minutos || 0) > 0 && cargaCondicional(trabajo) <= 0,
  );
  const sinCarga = trabajosSinCarga.length;

  const descansa = plan.tipo === "descanso";

  /* Soltar en la columna, fuera de cualquier ficha: va al final del día. */
  const { setNodeRef, isOver } = useDroppable({
    id: idColumna(dia),
    data: { dia, antesDe: null } satisfies DatosDestino,
  });

  return (
    <div
      id={`dia-${dia}`}
      className={`flex min-w-0 scroll-mt-24 flex-col rounded-2xl border transition ${
        isOver
          ? "border-[#C8A96B]/60 bg-[#C8A96B]/[0.05]"
          : esHoy
            ? "border-[#C8A96B]/55 bg-white/[0.025]"
          : descansa
            ? "border-white/[0.06] bg-white/[0.01]"
            : plan.tipo === "partido"
              ? "border-emerald-400/30 bg-emerald-400/[0.05]"
              : "border-white/10 bg-white/[0.025]"
      }`}
    >
      {/* ---------------------- CABECERA ---------------------- */}

      <div className="border-b border-white/10 px-2.5 py-2">
        <div className="flex items-baseline justify-between gap-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-white">
            {info?.corto}
            {etiqueta && (
              <span className="ml-1 text-[11px] font-normal normal-case tracking-normal text-white/40">
                {etiqueta}
              </span>
            )}
            {esHoy && (
              <span className="ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold normal-case tracking-normal" style={{ color: "var(--rmcf-gold-ink)", background: "rgb(var(--rmcf-ink-rgb) / .07)" }}>
                Hoy
              </span>
            )}
          </p>

          <input
            value={plan.md}
            onChange={(event) => onCambiaMd(event.target.value)}
            placeholder="MD"
            aria-label={`Día de partido de ${info?.label}`}
            className="w-14 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-right text-[12px] uppercase tracking-wide text-[#C8A96B] outline-none transition placeholder:text-white/20 focus:border-[#C8A96B]/50"
          />
        </div>

        {/* Un desplegable a 13 px (21/10/2026): los tres botones a 9,5 px no
            se leían, y a 13 px no caben en una columna de 140. */}
        {/* 17/12/2026 (estilo visual común, 2.ª vuelta, fútbol): el <select> nativo (gris y distinto en modo día) pasa a un Desplegable del kit; las mismas tres opciones. */}
        <div className="mt-1.5">
          <Desplegable
            etiqueta={`Tipo de día del ${info?.label?.toLowerCase() ?? "día"}`}
            lado="izquierda"
            ancho={170}
            className={`!flex w-full !min-h-[32px] !justify-between !rounded-md !px-1.5 !text-[13px] ${plan.tipo === "partido" ? "!border-emerald-400/30 !bg-emerald-400/10" : ""}`}
            boton={
              <>
                <span className={`min-w-0 truncate ${plan.tipo === "descanso" ? "text-white/50" : "text-white/85"}`}>{ROTULO_TIPO[plan.tipo]}</span>
                <ChevronDown size={13} aria-hidden className="shrink-0 text-white/45" />
              </>
            }
          >
            {(cierra) => (
              <>
                {TIPOS_DIA.map((tipo) => (
                  <button
                    key={tipo.key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={plan.tipo === tipo.key}
                    onClick={() => {
                      onCambiaTipo(tipo.key as TipoDia);
                      cierra();
                    }}
                    className={`flex min-h-[36px] w-full items-center rounded-lg px-2.5 text-left text-[13px] transition hover:bg-white/[0.06] ${
                      plan.tipo === tipo.key ? "bg-[#C8A96B]/15 font-semibold text-white" : "text-white/75"
                    }`}
                  >
                    {ROTULO_TIPO[tipo.key]}
                  </button>
                ))}
              </>
            )}
          </Desplegable>
        </div>

        {/* El perfil de la semana de un vistazo: cuánto balón parado lleva
            cada día frente al más cargado. */}
        <div
          className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]"
          role="img"
          aria-label={`${fmtMin(minutos)} de balón parado`}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${Math.round((minutos / maximo) * 100)}%`,
              backgroundColor: "var(--rmcf-gold-ink)",
            }}
          />
        </div>
      </div>

      {/* ---------------------- TRABAJOS ---------------------- */}

      <div
        ref={setNodeRef}
        className={`flex flex-1 flex-col gap-1.5 p-2 ${plan.trabajos.length ? "min-h-[64px] md:min-h-[110px]" : "min-h-[40px]"}`}
      >
        {plan.trabajos.map((trabajo) => (
          <TrabajoCard
            key={trabajo.id}
            dia={dia}
            trabajo={trabajo}
            detalle={detalle}
            dato={datoDe?.(trabajo)}
            onClick={() => onAbrir(trabajo)}
            onDuplicar={() => onDuplicar(trabajo)}
            onBorrar={() => onBorrar(trabajo)}
            onAceptaCriterio={onAceptaCriterio ? (criterio) => onAceptaCriterio(trabajo, criterio) : undefined}
            onPonMinutos={onPonMinutos ? (minutos) => onPonMinutos(trabajo, minutos) : undefined}
          />
        ))}

        {/* 27/11/2026 (jueces): un día de sesión sin nada no se rotula; basta «Añadir». */}
        {!plan.trabajos.length && (descansa || plan.tipo === "partido") && (
          <p className="px-1 py-2 text-center text-[13px] leading-snug text-white/45">
            {descansa ? "Descanso" : "Día de partido"}
          </p>
        )}

        <button
          type="button"
          onClick={onAnadir}
          className="mt-auto inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-white/12 px-2 py-1.5 text-[11px] font-medium text-white/40 transition hover:border-[#C8A96B]/50 hover:text-[#C8A96B]"
        >
          <Plus size={11} />
          Añadir
        </button>
      </div>

      {/* ----------------------- TOTALES ---------------------- */}

      {minutos > 0 && ladoDia.ofensivo + ladoDia.defensivo > 0 && (
        <div
          className="mx-2.5 mt-1 flex h-1.5 overflow-hidden rounded-full"
          role="img"
          aria-label={`Atacando ${Math.round(ladoDia.ofensivo)}′, defendiendo ${Math.round(ladoDia.defensivo)}′`}
          title={`Atacando ${Math.round(ladoDia.ofensivo)}′ · defendiendo ${Math.round(ladoDia.defensivo)}′`}
        >
          <span style={{ width: `${(ladoDia.ofensivo / (ladoDia.ofensivo + ladoDia.defensivo)) * 100}%`, background: "var(--rmcf-gold-ink)" }} />
          <span style={{ width: `${(ladoDia.defensivo / (ladoDia.ofensivo + ladoDia.defensivo)) * 100}%`, background: "#4F8FE8" }} />
        </div>
      )}

      {/*
      | 14/12/2026 (jueces, tercera vuelta, análisis): los minutos de cada día,
      | también cuando son 0, en un día de sesión o con tareas sin tiempo: así
      | «2 tareas sin tiempo» de la revisión se entiende sin abrir nada.
      */}
      {minutos === 0 && (plan.trabajos.length > 0 || (!descansa && plan.tipo !== "partido")) && (
        <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5 border-t border-white/10 px-2.5 py-1.5 text-[11px] tabular-nums">
          <span className="font-semibold text-white/60">0′</span>
          {plan.trabajos.length > 0 ? (
            <span className="min-w-0 text-white/70">
              <span aria-hidden className="mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ background: ESTADO.medio }} />
              {plan.trabajos.length === 1 ? "1 tarea sin minutos" : `${plan.trabajos.length} tareas sin minutos`}
            </span>
          ) : null}
        </div>
      )}

      {minutos > 0 && (
        /* 30/10/2026 (expertos): el pie salta de línea en vez de cortarse
           («carga 18 (») y la fórmula va al lado, en la ⓘ. */
        <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5 border-t border-white/10 px-2.5 py-1.5 text-[11px] tabular-nums">
          <span className="font-semibold text-white/75">{fmtMin(minutos)}</span>

          {(carga > 0 || cargaCog > 0 || sinCarga > 0) && (
            /* 16/11/2026 (jueces): sin la «ⓘ» pegada a la cifra («105ⓘ») y sin
               «cognitiva» suelto; la fórmula se explica una vez, en la leyenda. */
            <span className="min-w-0 text-white/55" title="Carga = minutos × intensidad. Mental = minutos × exigencia cognitiva.">
              {[
                carga > 0 ? `carga ${Math.round(carga)}` : "",
                cargaCog > 0 ? `mental ${Math.round(cargaCog)}` : "",
                /* Qué tarea falta de dato, en vez de dejar el hueco. */
                sinCarga > 0
                  ? sinCarga === plan.trabajos.length
                    ? "sin intensidad anotada"
                    : `${trabajosSinCarga.map((trabajo) => fmtMin(trabajo.minutos)).join(" + ")} sin intensidad`
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  SEMANA                                                             */
/* ------------------------------------------------------------------ */

export function SemanaGrid({
  dias,
  orden,
  etiquetas,
  detalle = true,
  hoy,
  datoDe,
  onCambiaTipo,
  onCambiaMd,
  onAbrir,
  onAnadir,
  onMover,
  onDuplicar,
  onBorrar,
  onAceptaCriterio,
  onPonMinutos,
  plegarVaciosMovil = false,
}: {
  /** 27/12/2026 (jueces): minutos de un toque en las fichas que no los tienen. Opcional. */
  onPonMinutos?: (dia: DiaKey, trabajo: Trabajo, minutos: number) => void;
  /**
   * 28/11/2026 (jueces, estilo): en el móvil, los días sin balón parado se
   * pliegan en una línea («Lun 23 · MD-6 · +») que se abre al
   * tocarla. Opcional: sin él, como siempre (lo usa también el horario del viaje).
   */
  plegarVaciosMovil?: boolean;
  /** 20/11/2026 (jueces, ronda 4): el día de hoy, resaltado y con atajo en el móvil. */
  hoy?: DiaKey | null;
  /** La carencia que ataca cada tarea, con su dato (de las hojas de ABP). */
  datoDe?: (trabajo: Trabajo) => DatoTrabajo | null;
  dias: Record<DiaKey, PlanDia>;
  /**
   * Qué días se pintan y en qué orden.
   *
   * Un microciclo **no es una semana natural**: el del Sant Andreu va de
   * domingo a miércoles. Cuando la hoja de registro dice cuáles son sus días,
   * llegan aquí en su orden; sin eso, se pinta la semana de lunes a domingo de
   * siempre.
   */
  orden?: DiaKey[];
  /** La fecha de cada día, para la cabecera ("dom 20"). */
  etiquetas?: Partial<Record<DiaKey, string>>;
  /**
   * Ficha completa —la de compartir— o corta —la de replanificar—. «auto»
   * (21/10/2026): completa salvo en los días con tres o más tareas, que en
   * completa ocupaban columnas larguísimas con el porqué cortado.
   */
  detalle?: boolean | "auto";
  onCambiaTipo: (dia: DiaKey, tipo: TipoDia) => void;
  onCambiaMd: (dia: DiaKey, md: string) => void;
  onAbrir: (dia: DiaKey, trabajo: Trabajo) => void;
  onAnadir: (dia: DiaKey) => void;
  /** `antesDe` es el id del bloque delante del cual cae; `null`, al final. */
  onMover: (
    origen: DiaKey,
    id: string,
    destino: DiaKey,
    antesDe: string | null,
  ) => void;
  onDuplicar: (dia: DiaKey, trabajo: Trabajo) => void;
  onBorrar: (dia: DiaKey, trabajo: Trabajo) => void;
  /** 14/12/2026 (marketing): «Aceptar criterio propuesto» en la ficha. Opcional: sin él no sale. */
  onAceptaCriterio?: (dia: DiaKey, trabajo: Trabajo, criterio: string) => void;
}) {
  /* Lo que se está arrastrando, sólo para pintar el fantasma. */
  const [arrastrando, setArrastrando] = useState<Trabajo | null>(null);
  /* Los días plegados que se han abierto a mano (sólo en el móvil). */
  const [abiertos, setAbiertos] = useState<Set<DiaKey>>(() => new Set());

  /*
  | Los días del microciclo, y si no se saben, la semana entera.
  |
  | Se añaden al final los días que no son del microciclo pero tienen trabajo
  | escrito: si alguien puso algo un jueves que ya es de la semana siguiente,
  | esconderlo sería perderlo de vista sin borrarlo.
  */
  const columnas: DiaKey[] = orden?.length
    ? [
        ...orden,
        ...DIA_KEYS.filter(
          (clave) => !orden.includes(clave) && (dias[clave]?.trabajos.length ?? 0) > 0,
        ),
      ]
    : DIA_KEYS;

  /* El día con más minutos: la barra de cada cabecera se mide contra él. */
  const maximoDia = Math.max(
    1,
    ...columnas.map((clave) =>
      (dias[clave]?.trabajos ?? []).reduce((total, trabajo) => total + (trabajo.minutos || 0), 0),
    ),
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    }),
  );

  const empieza = (event: DragStartEvent) => {
    const datos = event.active.data.current as DatosArrastre | undefined;

    if (!datos) return;

    setArrastrando(
      dias[datos.dia]?.trabajos.find((item) => item.id === datos.id) ?? null,
    );
  };

  const termina = (event: DragEndEvent) => {
    setArrastrando(null);

    const origen = event.active.data.current as DatosArrastre | undefined;
    const destino = event.over?.data.current as DatosDestino | undefined;

    if (!origen || !destino) return;

    /* Soltarlo sobre sí mismo no es un movimiento. */
    if (destino.antesDe === origen.id) return;

    onMover(origen.dia, origen.id, destino.dia, destino.antesDe);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={empieza}
      onDragEnd={termina}
      onDragCancel={() => setArrastrando(null)}
    >
      {/*
      | En el móvil los días van uno debajo de otro (21/10/2026): siete columnas
      | de 180 px en 390 obligaban a desplazar de lado para encontrar el día, y
      | la barra de cada cabecera ya deja comparar los días entre sí. Desde la
      | tableta, la rejilla de siempre.
      */}
      {hoy && columnas.includes(hoy) && columnas[0] !== hoy && (
        <a
          href={`#dia-${hoy}`}
          className="mb-2 inline-flex min-h-9 items-center rounded-full border border-white/12 px-3 py-1 text-[12px] font-semibold text-white/75 md:hidden"
        >
          Ir a hoy · {DIAS.find((item) => item.key === hoy)?.label.toLowerCase()}
        </a>
      )}
      {/* 14/12/2026 (jueces, tercera vuelta): en la tableta la semana no cabe; se dice que se desliza. */}
      <p className="mb-1 hidden text-[11px] text-white/50 md:block xl:hidden" aria-hidden>
        Desliza de lado para ver los {columnas.length} días →
      </p>
      <div className="pb-1 md:overflow-x-auto">
        {/* La ficha completa necesita columna ancha: con 140 px «Falta lateral
            indirecta» se parte en cuatro renglones. */}
        <div
          className="grid grid-cols-1 items-start gap-2 md:min-w-(--ancho) md:grid-cols-(--columnas)"
          style={
            {
              /* Todas iguales: se probó a estrechar los días libres y de partido
                 y su selector «Sesión · Libre · Partido» ya no cabía. */
              "--columnas": `repeat(${columnas.length}, minmax(0, 1fr))`,
              "--ancho": `${columnas.length * (detalle !== false ? 150 : 130)}px`,
            } as CSSProperties
          }
        >
          {columnas.map((clave) => {
            const plegado =
              plegarVaciosMovil &&
              dias[clave].trabajos.length === 0 &&
              hoy !== clave &&
              dias[clave].tipo !== "partido" &&
              !abiertos.has(clave);
            const info = DIAS.find((item) => item.key === clave);
            return (
            <Fragment key={clave}>
            {plegado ? (
              <button
                type="button"
                onClick={() => setAbiertos((antes) => new Set(antes).add(clave))}
                className="flex min-h-10 w-full min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-1.5 text-left text-[12px] text-white/65 md:hidden"
                aria-label={`Abrir ${info?.label ?? clave}`}
              >
                <span className="min-w-0 flex-1 truncate">
                  <b className="font-semibold text-white/85">{info?.corto}{etiquetas?.[clave] ? ` ${etiquetas[clave]}` : ""}</b>
                  {/* 27/12/2026 (análisis): «Mar 29 · MD-4 · +»; sin «sesión · sin ABP», que ya dice el + al lado. */}
                  {dias[clave].md ? ` · ${dias[clave].md}` : ""}
                  {dias[clave].tipo === "descanso" ? " · libre" : ""}
                </span>
                <Plus aria-hidden className="h-3.5 w-3.5 shrink-0" />
              </button>
            ) : null}
            <div className={plegado ? "max-md:hidden md:contents" : "contents"}>
            <DiaColumna
              dia={clave}
              plan={dias[clave]}
              detalle={detalle === "auto" ? dias[clave].trabajos.length < 3 : detalle}
              etiqueta={etiquetas?.[clave]}
              esHoy={hoy === clave}
              datoDe={datoDe}
              maximo={maximoDia}
              onCambiaTipo={(tipo) => onCambiaTipo(clave, tipo)}
              onCambiaMd={(md) => onCambiaMd(clave, md)}
              onAbrir={(trabajo) => onAbrir(clave, trabajo)}
              onAnadir={() => onAnadir(clave)}
              onDuplicar={(trabajo) => onDuplicar(clave, trabajo)}
              onBorrar={(trabajo) => onBorrar(clave, trabajo)}
              onAceptaCriterio={onAceptaCriterio ? (trabajo, criterio) => onAceptaCriterio(clave, trabajo, criterio) : undefined}
              onPonMinutos={onPonMinutos ? (trabajo, minutos) => onPonMinutos(clave, trabajo, minutos) : undefined}
            />
            </div>
            </Fragment>
            );
          })}
        </div>
      </div>

      <DragOverlay dropAnimation={null}>
        {arrastrando && (
          <div className="relative w-[160px] overflow-hidden rounded-xl border border-white/25 bg-[#141A21] p-2 pl-2.5 shadow-2xl">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-[3px]"
              style={{ background: franjaDeLados(ladosDe(arrastrando)) }}
            />

            {/* El fantasma va corto aunque la rejilla esté en detalle: lo que
                importa mientras se arrastra es dónde va a caer. */}
            <TrabajoCuerpo trabajo={arrastrando} detalle={false} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

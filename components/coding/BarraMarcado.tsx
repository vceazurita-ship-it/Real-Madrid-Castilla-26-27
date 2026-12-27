"use client";

/*
|--------------------------------------------------------------------------
| MARCAR CON EL DEDO
|--------------------------------------------------------------------------
|
| El coding se hizo para el teclado —la I y la O sin soltar la mano— y eso
| sigue siendo lo más rápido delante de un ordenador. Pero el partido se ve
| muchas veces en una tablet, en el autobús o en el banquillo, y ahí no hay
| teclas: había que enchufar un teclado o no se podía marcar nada.
|
| Esta barra es la misma marca de siempre, pulsable. Tres decisiones:
|
| **Un solo botón grande, no dos.** Marcar el inicio y cerrar el corte son dos
| momentos del mismo gesto y nunca se piden a la vez: mientras no hay marca
| sólo cabe abrir, y con la marca abierta sólo cabe cerrar. Con dos botones
| medio ancho cada uno, el dedo tiene que apuntar y en un partido no se está
| mirando la barra, se está mirando el vídeo. Uno que ocupa todo el ancho se
| pulsa sin mirar.
|
| **Del ancho entero y de 56 px de alto** (`min-h-14`), que es lo que pide un
| pulgar. Debajo de eso se falla, y fallar aquí significa un corte que empieza
| dos segundos tarde.
|
| **Quién y qué, en dos chapas que abren el selector.** Los paneles de
| jugadores y categorías viven en la columna de la derecha, que en un móvil
| cae **debajo** del vídeo: elegir jugador obligaba a bajar, elegir, y volver a
| subir para marcar. Desde aquí se abre una hoja encima y se vuelve solo.
| Y si se pulsa «marcar» sin jugador, en vez del aviso de siempre se abre esa
| misma hoja: el aviso decía qué falta, pero no llevaba a ninguna parte.
*/

import { CircleDot, Play, Redo2, Square, Undo2, X, Zap } from "lucide-react";

import type {
  CategoriaCoding,
  ComportamientoColectivo,
  DescriptorCoding,
  JugadorCoding,
} from "@/lib/coding/modelo";
import {
  PanelCategorias,
  PanelColectivos,
  PanelJugadores,
} from "@/components/coding/piezas";

/** Lo que se sabe del sujeto elegido, ya resuelto por la pantalla. */
export type SujetoMarcado = {
  tipo: "jugador" | "colectivo";
  nombre: string;
} | null;

export function BarraMarcado({
  inicioMs,
  tiempoMs,
  sujeto,
  categoria,
  formatea,
  onInicio,
  onFinal,
  onCancelar,
  onDeshacer,
  onElegirSujeto,
  onElegirCategoria,
  listo,
  ultimo = null,
  onVerUltimo,
  onRehacer,
  toque,
  onToque,
  descriptores = [],
  objetivo = null,
  onDescriptor,
}: {
  /** Milisegundo del IN, o `null` si no hay marca abierta. */
  inicioMs: number | null;
  tiempoMs: number;
  sujeto: SujetoMarcado;
  categoria: CategoriaCoding | null;
  formatea: (ms: number) => string;
  onInicio: () => void;
  onFinal: () => void;
  onCancelar: () => void;
  onDeshacer: () => void;
  /** Abren la hoja de selección, ya en la sección que toca. */
  onElegirSujeto: () => void;
  onElegirCategoria: () => void;
  /** Sin vídeo no hay nada que marcar. */
  listo: boolean;
  /**
   * El último corte que se cerró, para verlo al momento (10/10/2026).
   *
   * Codificando en directo la duda de siempre es «¿lo he cogido bien?», y
   * comprobarlo obligaba a bajar a la lista, buscar la última fila y pulsar
   * su play. Desde aquí es un toque, sin dejar de mirar el vídeo.
   */
  ultimo?: { nombre: string; largoMs: number } | null;
  onVerUltimo?: () => void;
  onRehacer?: () => void;
  /**
   * La marca de un toque (Intro): lo que coge hacia atrás y hacia delante.
   *
   * Es para el directo: se ve la acción y se pulsa una vez, sin haber
   * llegado a marcar el inicio.
   */
  toque?: { antesMs: number; despuesMs: number };
  onToque?: () => void;
  /** Lo que se dice del corte con ⇧1…⇧9, y a qué corte se le dice. */
  descriptores?: DescriptorCoding[];
  objetivo?: { numero: number; nombre: string; tags: string[] } | null;
  onDescriptor?: (nombre: string) => void;
}) {
  const abierta = inicioMs !== null;

  /* Lo que llevaría el corte si se cerrara ahora mismo. */
  const largoMs = abierta ? Math.max(0, tiempoMs - inicioMs) : 0;

  return (
    /* Con el dorado de la casa y no un bloque negro translúcido: en modo día
       salía un rectángulo gris que no casaba con nada de la pantalla. */
    /* 29/10/2026: en el móvil, «Marcar inicio» sube a lo primero de la barra
       (`order-first`) y los selectores quedan debajo; en pantalla grande el
       orden de siempre. Es lo que se pulsa sin mirar, no debe ir tras
       jugador y categoría. */
    <div className="mt-3 flex min-w-0 flex-col rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.07] p-2.5">
      {/* ------------------------- QUIÉN Y QUÉ ------------------------- */}

      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2 sm:order-none sm:mt-0 order-2">
        <button
          type="button"
          onClick={onElegirSujeto}
          className={`flex min-w-0 shrink items-center gap-2 rounded-lg border px-3 py-2 text-left text-[13px] transition ${
            sujeto
              ? "border-[#C8A96B]/50 bg-[#C8A96B]/10 text-white"
              : "border-dashed border-white/20 text-white/45 hover:border-[#C8A96B]/60 hover:text-white"
          }`}
        >
          {sujeto?.tipo === "colectivo" && (
            <span className="shrink-0 text-[10px] uppercase tracking-[0.14em] text-white/40">
              Equipo
            </span>
          )}

          <span className="truncate font-semibold">
            {sujeto ? sujeto.nombre : "Elegir jugador"}
          </span>
        </button>

        <button
          type="button"
          onClick={onElegirCategoria}
          className={`flex min-w-0 shrink items-center gap-2 rounded-lg border px-3 py-2 text-left text-[13px] transition ${
            categoria
              ? "text-white"
              : "border-dashed border-white/20 text-white/45 hover:border-[#C8A96B]/60 hover:text-white"
          }`}
          style={
            categoria
              ? {
                  borderColor: `${categoria.color}80`,
                  background: `${categoria.color}1A`,
                }
              : undefined
          }
        >
          <span className="truncate">
            {categoria ? categoria.nombre : "Categoría"}
          </span>
        </button>

        <button
          type="button"
          onClick={onDeshacer}
          title="Deshacer lo último que se ha hecho con los cortes: marcar, borrar, mover o vaciar (tecla Retroceso)"
          aria-label="Deshacer lo último"
          className="ml-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 text-white/50 transition hover:border-white/25 hover:text-white"
        >
          <Undo2 size={16} />
        </button>

        {onRehacer && (
          <button
            type="button"
            onClick={onRehacer}
            title="Rehacer lo que se acaba de deshacer (⇧ + Retroceso)"
            aria-label="Rehacer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 text-white/50 transition hover:border-white/25 hover:text-white"
          >
            <Redo2 size={16} />
          </button>
        )}
      </div>

      {/* --------------------------- MARCAR ---------------------------- */}

      <div className="order-1 flex min-w-0 items-stretch gap-2 sm:order-none sm:mt-2">
        <button
          type="button"
          disabled={!listo}
          onClick={abierta ? onFinal : onInicio}
          className={`flex min-h-14 min-w-0 flex-1 items-center justify-center gap-3 rounded-xl px-4 text-base font-semibold transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 ${
            abierta
              ? "cdg-boton-rec hover:brightness-110"
              : "bg-gradient-to-b from-[#D9BC82] to-[#B8955A] text-[#0B0F14] shadow-[0_10px_24px_-12px_rgba(200,169,107,0.9)] hover:brightness-105"
          }`}
        >
          {abierta ? (
            <span aria-hidden className="cdg-piloto h-3 w-3 shrink-0 rounded-full bg-white" />
          ) : (
            <CircleDot size={18} />
          )}

          <span className="truncate">
            {abierta ? (
              <>
                <span className="max-sm:hidden">Grabando · cerrar corte</span>
                <span className="sm:hidden">Cerrar</span>
              </>
            ) : (
              "Marcar inicio"
            )}
          </span>

          {abierta ? (
            <span className="shrink-0 rounded-md bg-black/25 px-1.5 py-0.5 font-mono text-sm font-bold tabular-nums sm:px-2 sm:text-lg">
              {formatea(largoMs)}
            </span>
          ) : (
            <kbd className="hidden rounded border border-black/25 px-1.5 font-mono text-[11px] sm:inline">I</kbd>
          )}

          {abierta && <Square size={16} className="shrink-0 opacity-80 max-sm:hidden" />}
        </button>

        {/*
        | Cancelar sólo existe con la marca abierta, y va aparte y estrecho: es
        | la salida de un error, no una opción del mismo rango. Un botón fijo
        | del mismo tamaño al lado del de marcar sería el que se pulsa por
        | equivocación con el pulgar.
        */}
        {/*
        | El toque va al lado y no en lugar del botón grande: marcar inicio y
        | final sigue siendo lo preciso, y el toque es lo rápido del directo.
        */}
        {!abierta && toque && onToque && (
          <button
            type="button"
            disabled={!listo}
            onClick={onToque}
            title={`Un toque (Intro): coge los ${Math.round(toque.antesMs / 1000)} s de antes y los ${Math.round(toque.despuesMs / 1000)} s de después del instante`}
            className="flex min-h-14 shrink-0 flex-col items-center justify-center rounded-xl border border-[#C8A96B]/50 px-3 text-[#C8A96B] transition hover:bg-[#C8A96B]/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="flex items-center gap-1.5 text-sm font-semibold">
              <Zap size={15} />
              Un toque
            </span>

            <span className="font-mono text-[10px] tabular-nums opacity-75">
              −{Math.round(toque.antesMs / 1000)} s · +
              {Math.round(toque.despuesMs / 1000)} s
            </span>
          </button>
        )}

        {abierta && (
          <button
            type="button"
            onClick={onCancelar}
            title="Cancelar la marca"
            aria-label="Cancelar la marca"
            className="flex min-h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/15 text-white/55 transition hover:border-red-400/50 hover:text-red-300"
          >
            <X size={20} />
          </button>
        )}
      </div>

      {/* 10/11/2026: un botón apagado sin motivo parecía roto. */}
      {!listo && !abierta && (
        <p className="order-1 mt-1.5 text-center text-[11px] text-white/55 sm:order-none">
          Abre un vídeo del partido para marcar
          {sujeto ? "" : " y elige el jugador o el equipo"}.
        </p>
      )}

      {/* --------------------------- LOS TIEMPOS ----------------------- */}

      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[12px] tabular-nums">
        {/* «Inicio» y «Final», no IN y OUT: son la I y la O del teclado y
            en castellano (19/10/2026). */}
        {/* Sin corte abierto no hay inicio ni final que enseñar: nada de guiones. */}
        {abierta ? (
          <>
            <span className="font-sans text-white/35">
              Inicio{" "}
              <b className="font-mono text-white/80">{formatea(inicioMs)}</b>
            </span>

            <span className="text-white/15">→</span>

            <span className="font-sans text-white/35">
              Final{" "}
              <b className="font-mono text-white/80">{formatea(Math.max(inicioMs, tiempoMs))}</b>
            </span>
          </>
        ) : null}

        <span className="ml-auto flex min-w-0 items-center gap-2 font-sans">
          {ultimo && onVerUltimo && !abierta && (
            <button
              type="button"
              onClick={onVerUltimo}
              title="Reproducir el último corte que se ha cerrado"
              className="flex min-w-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/70 transition hover:border-[#C8A96B]/50 hover:text-white"
            >
              <Play size={11} className="shrink-0" />
              <span className="truncate">Ver el último · {ultimo.nombre}</span>
              <span className="shrink-0 font-mono tabular-nums text-white/40">
                {formatea(ultimo.largoMs)}
              </span>
            </button>
          )}

          <span className="hidden text-[11px] text-white/55 sm:pointer-fine:inline">
            Teclado: I inicio · O cierre · Intro, un toque
          </span>
        </span>
      </div>

      {/* ------------------------ DESCRIPTORES ------------------------ */}

      {descriptores.length > 0 && objetivo && onDescriptor && (
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5 border-t border-white/10 pt-2">
          <span className="min-w-0 truncate text-[11px] text-white/40">
            Al corte{" "}
            <b className="font-mono font-semibold text-white/70">
              {String(objetivo.numero).padStart(3, "0")}
            </b>{" "}
            · {objetivo.nombre}
          </span>

          {descriptores.map((descriptor, indice) => {
            const puesto = objetivo.tags.some(
              (tag) =>
                tag.trim().toLowerCase() ===
                descriptor.nombre.trim().toLowerCase(),
            );

            return (
              <button
                key={descriptor.id}
                type="button"
                aria-pressed={puesto}
                onClick={() => onDescriptor(descriptor.nombre)}
                title={`${puesto ? "Quitar" : "Poner"} «${descriptor.nombre}» (⇧${indice + 1})`}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition ${
                  puesto ? "font-semibold text-white" : "text-white/55 hover:text-white"
                }`}
                style={{
                  borderColor: puesto ? descriptor.color : `${descriptor.color}55`,
                  background: puesto ? `${descriptor.color}33` : "transparent",
                }}
              >
                <span className="font-mono text-[10px] opacity-60">
                  ⇧{indice + 1}
                </span>
                {descriptor.nombre}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| LA HOJA DE SELECCIÓN
|--------------------------------------------------------------------------
|
| Los mismos paneles de la columna de la derecha, encima del vídeo y a un
| toque. Sube desde abajo en el móvil —donde está el pulgar— y sale centrada
| en un ordenador, que es donde hay sitio.
|
| Se cierra sola al elegir. Es un selector, no un panel de trabajo: quien lo
| ha abierto quiere volver al vídeo, y obligar a cerrar a mano después de cada
| toque es un segundo toque por cada corte.
*/
export function SelectorDeMarca({
  jugadores,
  teclas,
  comportamientos,
  categorias,
  sujetoActivo,
  categoriaActiva,
  cuentasJugador,
  cuentasColectivo,
  cuentasCategoria,
  onJugador,
  onColectivo,
  onCategoria,
  onCerrar,
}: {
  jugadores: JugadorCoding[];
  teclas: Record<string, string>;
  comportamientos: ComportamientoColectivo[];
  categorias: CategoriaCoding[];
  sujetoActivo: { tipo: "jugador" | "colectivo"; id: string } | null;
  categoriaActiva: string;
  cuentasJugador: Record<string, number>;
  cuentasColectivo: Record<string, number>;
  cuentasCategoria: Record<string, number>;
  onJugador: (id: string) => void;
  onColectivo: (id: string) => void;
  onCategoria: (id: string) => void;
  onCerrar: () => void;
}) {
  return (
    <div
      /* `modal-veil` y no `bg-black/80`: esa clase de Tailwind arrastra a
         blanco el texto de dentro en modo día (ver `app/globals.css`). */
      className="modal-veil fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Elegir jugador y categoría"
      onClick={onCerrar}
    >
      <div
        className="flex max-h-[85vh] w-full min-w-0 flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-[#11161D] shadow-2xl sm:max-w-[640px] sm:rounded-2xl"
        onClick={(evento) => evento.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <span className="text-xs uppercase tracking-[0.2em] text-white/40">
            De quién es el corte
          </span>

          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="flex h-10 w-10 items-center justify-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-w-0 space-y-4 overflow-y-auto p-4">
          <section className="min-w-0">
            <span className="mb-2 block text-[10px] uppercase tracking-[0.2em] text-white/25">
              Jugadores
            </span>

            <PanelJugadores
              jugadores={jugadores}
              teclas={teclas}
              activo={
                sujetoActivo?.tipo === "jugador" ? sujetoActivo.id : null
              }
              cuentas={cuentasJugador}
              onElegir={(id) => {
                onJugador(id);
                onCerrar();
              }}
            />
          </section>

          {comportamientos.length > 0 && (
            <section className="min-w-0">
              <span className="mb-2 block text-[10px] uppercase tracking-[0.2em] text-white/25">
                Comportamientos colectivos
              </span>

              <PanelColectivos
                comportamientos={comportamientos}
                activo={
                  sujetoActivo?.tipo === "colectivo" ? sujetoActivo.id : null
                }
                cuentas={cuentasColectivo}
                onElegir={(id) => {
                  onColectivo(id);
                  onCerrar();
                }}
              />
            </section>
          )}

          <section className="min-w-0">
            <span className="mb-2 block text-[10px] uppercase tracking-[0.2em] text-white/25">
              Categoría · opcional
            </span>

            <PanelCategorias
              categorias={categorias}
              activa={categoriaActiva}
              cuentas={cuentasCategoria}
              onElegir={(id) => {
                onCategoria(id);
                onCerrar();
              }}
            />
          </section>
        </div>
      </div>
    </div>
  );
}

export default BarraMarcado;

"use client";

/**
 * PEDIR A MANO (Ajustes → Datos y actualizaciones). Los cinco procesos que se
 * pueden lanzar sin esperar a su hora: Opta, la quiniela, la jornada de
 * BeSoccer, Wyscout y el análisis del partido. Sacado de app/ajustes/page.tsx
 * el 25/12/2026 sin tocar la lógica: el estado, el sondeo y los pedidos siguen
 * en la página y llegan aquí por `m`. Lo que explica cada uno va al ⓘ.
 */

import type { CSSProperties } from "react";
import { AlertTriangle, BarChart3, Check, Clapperboard, Download, RefreshCw, Trophy, UploadCloud } from "lucide-react";

import { Button } from "@/components/abp/ui";
import { Bloque } from "@/components/ui/kit";
import { DatosWyscout } from "@/components/ajustes/DatosWyscout";
import { OptaDirecto } from "@/components/ajustes/OptaDirecto";
import { Plegable, type Tono } from "@/components/ajustes/Plegable";
import { EstadoLinea, EstadoVigia, type ParteJornada } from "@/components/ajustes/encargos";
import type { PartidoNuestro } from "@/lib/castilla/calendario";
import type { EstadoEncargo, Mantenimiento, OrdenEncargo, Tarea, Vigia } from "@/lib/mantenimiento";

export const TAREAS_PANEL: Tarea[] = ["opta", "quiniela", "rivales", "wyscout", "partido"];

export type MandosEncargos = {
  yo: boolean;
  estado: Mantenimiento;
  estados: Record<Tarea, EstadoEncargo>;
  vigia: Vigia | null;
  ahora: number;
  pidiendo: Tarea | null;
  ocupada: (tarea: Tarea) => boolean;
  rotulo: (tarea: Tarea, libre: string) => string;
  tonoDe: (tarea: Tarea) => Tono;
  resumenDe: (tarea: Tarea) => string;
  pide: (tarea: Tarea, plan?: number[], jornada?: number, completo?: boolean) => Promise<void>;
  ordena: (tarea: Tarea, que: OrdenEncargo) => Promise<void>;
  actualizaQuiniela: () => Promise<void>;
  parte: ParteJornada[] | null;
  jugados: PartidoNuestro[];
  jornadaElegida: number;
  setJornadaElegida: (n: number) => void;
};

/* Lo que pide atención, arriba: con aviso y en marcha antes que lo hecho. */
const PESO: Record<Tono, number> = { aviso: 0, marcha: 1, neutro: 2, ok: 3 };

export function cuentaTonos(tonoDe: (t: Tarea) => Tono) {
  return TAREAS_PANEL.reduce(
    (c, t) => {
      c[tonoDe(t)] += 1;
      return c;
    },
    { ok: 0, marcha: 0, aviso: 0, neutro: 0 } as Record<Tono, number>,
  );
}

export function PanelEncargos({ m }: { m: MandosEncargos }) {
  const { yo, estado, estados, vigia, ahora, pidiendo, ocupada, rotulo, tonoDe, resumenDe, pide, ordena, actualizaQuiniela, parte, jugados, jornadaElegida, setJornadaElegida } = m;

  const orden = (tarea: Tarea): CSSProperties => ({ order: PESO[tonoDe(tarea)] });
  const bloqueado = (tarea: Tarea) => !yo || pidiendo !== null || ocupada(tarea);
  const c = cuentaTonos(tonoDe);
  const total = TAREAS_PANEL.length;

  const frase = !ahora
    ? "Leyendo cómo va cada proceso…"
    : `${c.ok} de ${total} al día${c.marcha ? ` · ${c.marcha} en marcha` : ""}${c.aviso ? ` · ${c.aviso} con aviso` : ""}`;

  return (
    <Bloque
      id="pedir"
      titulo="Pedir a mano"
      frase={frase}
      info={
        <>
          Lo que normalmente se actualiza solo, pedido cuando no se quiere esperar. Cada botón deja un encargo que el vigía del
          ordenador del club recoge en segundos (Opta corre en la nube, en GitHub). Si el ordenador está apagado, el encargo espera
          a que se encienda. Lo que está al día va plegado: pulsa la línea para verlo entero. Lo que está en marcha, falló, se cortó o
          está en pausa sale abierto y arriba.
        </>
      }
    >
      <EstadoVigia vigia={vigia} ahora={ahora} />

      <div className="mt-3 flex min-w-0 flex-col gap-3">
        {/* ------------------- OPTA (09/11/2026) ------------------- */}

        <div style={orden("opta")} className="min-w-0">
          <Plegable
            id="opta"
            ancla="encargo-opta"
            titulo="Datos de Opta"
            subtitulo="Primera RFEF entera, de Opta ProVision · cada lunes"
            icono={BarChart3}
            tono={tonoDe("opta")}
            resumen={resumenDe("opta")}
            info={
              <>
                Los 40 equipos con todas sus métricas, cada partido, los jugadores de la categoría y los nuestros con todo. Alimenta el
                área Opta, el Laboratorio de ABP y la ficha individual. Corre en la nube (GitHub), sin el ordenador del club: cada lunes a
                primera hora y al pulsar.
              </>
            }
            accion={
              <Button tone="primary" icon={RefreshCw} disabled={bloqueado("opta")} onClick={() => void pide("opta")}>
                {rotulo("opta", "Traer y publicar")}
              </Button>
            }
          >
            <EstadoLinea
              tarea="opta"
              estado={estados.opta}
              encargo={estado.opta}
              vigia={vigia}
              ahora={ahora}
              ocupado={bloqueado("opta")}
              /* Sin esto, tras «Pausar» no salía el botón «Reanudar». */
              onPide={() => void pide("opta")}
              /* En la nube no hay vigía que corte: sin pausar ni cancelar. */
              onOrden={estado.opta?.pedidoPor === "nube" || estado.opta?.enLaNube ? undefined : (que) => void ordena("opta", que)}
            />

            <OptaDirecto deshabilitado={!yo} />
          </Plegable>
        </div>

        {/* ------------------- LA QUINIELA ------------------- */}

        <div style={orden("quiniela")} className="min-w-0">
          <Plegable
            id="quiniela"
            ancla="encargo-quiniela"
            titulo="Resultados de la quiniela"
            subtitulo="El 1-X-2 de la jornada, de Opta"
            icono={Trophy}
            tono={tonoDe("quiniela")}
            resumen={resumenDe("quiniela")}
            info={
              <>
                Mira la jornada en curso y la anterior, y pone el 1-X-2 de los partidos que ya se hayan jugado: de Opta (los que el
                directo o el repaso de la mañana ya guardaron) y, si falta alguno, de BeSoccer. Con Opta se pone solo, a la vez que el
                directo, sin pulsar. No toca una jornada que no apostó nadie: sin apuestas, poner resultados sólo repartiría fallos.
              </>
            }
            accion={
              <Button tone="primary" icon={RefreshCw} disabled={bloqueado("quiniela")} onClick={() => void actualizaQuiniela()}>
                {rotulo("quiniela", "Actualizar ahora")}
              </Button>
            }
          >
            <EstadoLinea
              tarea="quiniela"
              estado={estados.quiniela}
              encargo={estado.quiniela}
              vigia={vigia}
              ahora={ahora}
              ocupado={bloqueado("quiniela")}
              onPide={() => void actualizaQuiniela()}
              onOrden={(que) => void ordena("quiniela", que)}
            />

            {parte && parte.length > 0 && (
              <ul className="mt-3 space-y-2 text-[11px] leading-relaxed">
                {parte.map((jornada) => (
                  <li key={jornada.jornada} className="rounded-xl border border-white/[0.07] px-3 py-2">
                    <p className="flex items-center gap-1.5 text-white/70">
                      {jornada.escritos > 0 ? (
                        <Check size={12} className="text-emerald-300" aria-hidden />
                      ) : (
                        <AlertTriangle size={12} className="text-white/25" aria-hidden />
                      )}
                      Jornada {jornada.jornada}:{" "}
                      {jornada.saltada ? jornada.saltada : jornada.escritos > 0 ? `${jornada.escritos} resultado(s) puestos` : "sin novedades"}
                    </p>

                    {jornada.detalle.length > 0 && (
                      <ul className="mt-1 space-y-0.5 pl-5 text-white/35">
                        {jornada.detalle.map((linea) => (
                          <li key={linea}>{linea}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Plegable>
        </div>

        {/* -------------------- BESOCCER ------------------- */}

        <div style={orden("rivales")} className="min-w-0">
          <Plegable
            id="rivales"
            ancla="encargo-rivales"
            titulo="Jornada de BeSoccer"
            subtitulo="Equipos y jugadores: rivales y los nuestros"
            icono={Download}
            tono={tonoDe("rivales")}
            resumen={resumenDe("rivales")}
            info={
              <>
                Resultados, goleadores y alineaciones de los rivales, clasificación, las fichas de sus jugadores y de los nuestros,
                altas, bajas, dorsales y las caras que falten. Es la misma pasada que se hace cada noche, lanzada ahora. Mientras
                BeSoccer no deja leer, lo que falte sale de Opta en la misma pasada.
              </>
            }
            accion={
              <Button tone="primary" icon={RefreshCw} disabled={bloqueado("rivales")} onClick={() => void pide("rivales")}>
                {rotulo("rivales", "Actualizar ahora")}
              </Button>
            }
          >
            <EstadoLinea
              tarea="rivales"
              estado={estados.rivales}
              encargo={estado.rivales}
              vigia={vigia}
              ahora={ahora}
              ocupado={bloqueado("rivales")}
              onPide={(plan) => void pide("rivales", plan)}
              onOrden={(que) => void ordena("rivales", que)}
            />
          </Plegable>
        </div>

        {/* -------------------- WYSCOUT ------------------- */}

        <div style={orden("wyscout")} className="min-w-0">
          <Plegable
            id="wyscout"
            ancla="encargo-wyscout"
            titulo="Datos de Wyscout"
            subtitulo="Los informes nuevos de toda la liga, y publicados"
            icono={BarChart3}
            tono={tonoDe("wyscout")}
            resumen={resumenDe("wyscout")}
            info={
              <>
                Baja de Wyscout sólo lo que ha cambiado desde la última vez: los equipos a los que les falta un partido ya jugado
                (también los aplazados, hasta que Wyscout los carga) y los jugadores de los equipos que han jugado desde entonces.
                Después relee la carpeta, guarda la foto de la jornada y lo publica: en un par de minutos más lo tiene Data Análisis. Si
                una pasada se corta, la siguiente sigue desde ahí. «Desde cero» lo vuelve a bajar todo. En el ordenador del club se abre
                un Chrome que se mueve solo: que nadie lo toque mientras trabaja. Si cambia la contraseña, se vuelve a guardar con
                scripts\guardar-clave-wys.cmd. Después de cada partido del Castilla, el ordenador del club lo pide solo hasta que Wyscout
                publica el partido.
              </>
            }
            accion={
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  icon={RefreshCw}
                  disabled={bloqueado("wyscout")}
                  onClick={() => void pide("wyscout", undefined, undefined, true)}
                  title="Baja los veinte equipos y todos los lotes de jugadores, aunque no se haya jugado nada nuevo"
                >
                  Desde cero
                </Button>
                <Button tone="primary" icon={UploadCloud} disabled={bloqueado("wyscout")} onClick={() => void pide("wyscout")}>
                  {rotulo("wyscout", "Traer y publicar")}
                </Button>
              </div>
            }
          >
            {estado.wyscout?.datosWyscout && estados.wyscout !== "en-marcha" && <DatosWyscout datos={estado.wyscout.datosWyscout} ahora={ahora} />}

            <EstadoLinea
              tarea="wyscout"
              estado={estados.wyscout}
              encargo={estado.wyscout}
              vigia={vigia}
              ahora={ahora}
              ocupado={bloqueado("wyscout")}
              onPide={(plan) => void pide("wyscout", plan)}
              onOrden={(que) => void ordena("wyscout", que)}
            />
          </Plegable>
        </div>

        {/* ---------------- EL ANÁLISIS DEL PARTIDO ---------------- */}

        <div style={orden("partido")} className="min-w-0">
          <Plegable
            id="partido"
            ancla="encargo-partido"
            titulo="Análisis del partido"
            subtitulo="El partido que elijas (por defecto, el último jugado) en todas las secciones que lo leen, y su vídeo"
            icono={Clapperboard}
            tono={tonoDe("partido")}
            resumen={resumenDe("partido")}
            info={
              <>
                Al acabar comprueba cada sección leyendo lo que ve la plataforma y dice cuál falta, si falta alguna. Mientras trabaja, en
                el ordenador del club se abre un Chrome que se mueve solo: que nadie lo toque. Si el partido aún no está en Hudl, lo dice
                y se puede volver a pedir más tarde. «Sólo el vídeo» rehace sólo el vídeo (cortes de Hudl, lectura y música).
              </>
            }
            accion={
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <select
                  aria-label="Partido"
                  className="min-h-[36px] min-w-0 max-w-full rounded-lg border border-white/10 bg-[#11161C] px-2 py-1.5 text-[12px] text-white/80"
                  value={jornadaElegida}
                  disabled={bloqueado("partido")}
                  onChange={(e) => setJornadaElegida(Number(e.target.value))}
                >
                  <option value={0}>El último jugado</option>
                  {jugados.map((x) => (
                    <option key={x.jornada} value={x.jornada}>
                      J{x.jornada} · {x.rival} ({x.golesFavor}-{x.golesContra})
                    </option>
                  ))}
                </select>
                <Button
                  icon={Clapperboard}
                  disabled={bloqueado("partido")}
                  title="Sólo el vídeo del partido (cortes de Hudl, lectura y música); el partido tiene que estar analizado"
                  onClick={() => void pide("partido", [6], jornadaElegida || undefined)}
                >
                  Sólo el vídeo
                </Button>
                <Button tone="primary" icon={RefreshCw} disabled={bloqueado("partido")} onClick={() => void pide("partido", undefined, jornadaElegida || undefined)}>
                  {rotulo("partido", "Actualizar análisis")}
                </Button>
              </div>
            }
          >
            <details className="group rounded-xl border border-white/[0.07] px-3 py-2 text-[12px] leading-relaxed text-white/55">
              <summary className="flex min-h-[32px] cursor-pointer items-center text-white/70 hover:text-white">De dónde sale y qué deja al día</summary>
              <div className="mt-2 grid gap-4 lg:grid-cols-2">
                <div>
                  <p className="text-white/70">De dónde sale, sin decirle nada</p>
                  <ul className="mt-1.5 space-y-1">
                    <li>
                      <strong className="text-white/65">El partido</strong>: el último que ha jugado el Castilla según el calendario.
                    </li>
                    <li>
                      <strong className="text-white/65">Cámara táctica</strong>: el vídeo «J 06 - …» de{" "}
                      <code className="break-all text-white/50">Downloads\RMCF CASTILLA\PARTIDOS</code>.
                    </li>
                    <li>
                      <strong className="text-white/65">Hudl</strong>: la retransmisión de TV con todo el etiquetado (el vídeo «AAAA-MM-DD
                      Local - Visitante x - y»).
                    </li>
                    <li>
                      <strong className="text-white/65">Wyscout</strong>: los datos del partido y de cada jugador.
                    </li>
                  </ul>
                </div>

                <div>
                  <p className="text-white/70">Lo que deja al día</p>
                  <ul className="mt-1.5 space-y-1">
                    <li>
                      <strong className="text-white/65">Data Análisis</strong>: el partido, la liga y la foto de la jornada de los jugadores.
                    </li>
                    <li>
                      <strong className="text-white/65">ABP</strong>: córners, faltas a balón parado y penaltis, a favor y en contra, y los
                      saques de banda ofensivos y defensivos, con el análisis de cada jugada mirado en vídeo.
                    </li>
                    <li>
                      <strong className="text-white/65">Faltas</strong> y <strong className="text-white/65">Robos</strong>.
                    </li>
                  </ul>
                </div>
              </div>
            </details>

            <EstadoLinea
              tarea="partido"
              estado={estados.partido}
              encargo={estado.partido}
              vigia={vigia}
              ahora={ahora}
              ocupado={bloqueado("partido")}
              onPide={(plan) => void pide("partido", plan, jornadaElegida || undefined)}
              onOrden={(que) => void ordena("partido", que)}
            />
          </Plegable>
        </div>
      </div>
    </Bloque>
  );
}

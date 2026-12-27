"use client";

/*
| ACCIONES POR TIPO (27/12/2026, radar semanal h4, aprobado por el analista).
|
| Encima de la radiografía de «Área de mejora»: por tipo de acción, cuántas
| por 90′, qué porcentaje le sale y su puesto («n.º 3 de 41») entre los de su
| demarcación en la categoría, con una barra del color de su percentil.
| Inspirado en el panel por acción de StatsBomb. El cálculo, en
| lib/data-analisis/acciones.ts; los datos, los de Wyscout que ya carga la
| pestaña. Sin dato, no se pinta.
*/

import { useMemo } from "react";

import { ESTADO, Bloque, Pastilla } from "@/components/ui/kit";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { PUESTOS, type Puesto } from "@/lib/data-analisis/individual";
import { INTENTOS_MIN, ACCIONES_MIN, accionesPorTipo, type FilaAccion, type Puestito } from "@/lib/data-analisis/acciones";

const coma = (n: number, d = 1) => n.toFixed(d).replace(".", ",");
const colorDe = (pct: number) => (pct >= 66 ? ESTADO.bien : pct >= 40 ? ESTADO.medio : ESTADO.mal);

function Celda({ cifra, sufijo, puesto, nota }: { cifra: string; sufijo?: string; puesto: Puestito | null; nota?: string }) {
  return (
    <div className="min-w-0">
      <p className="flex flex-wrap items-baseline gap-x-1 font-mono tabular-nums">
        <b className="text-[13px] text-white">{cifra}</b>
        {sufijo && <span className="font-sans text-[10.5px] text-white/50">{sufijo}</span>}
      </p>
      {puesto ? (
        <>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
            <span className="block h-full rounded-full" style={{ width: `${Math.max(4, puesto.pct)}%`, background: colorDe(puesto.pct) }} />
          </span>
          <p className="mt-0.5 font-mono text-[10.5px] tabular-nums text-white/70" title={`Percentil ${puesto.pct}: mejor que ${puesto.pct} de cada 100 de su puesto`}>
            n.º {puesto.n} de {puesto.de}
          </p>
        </>
      ) : (
        nota && <p className="mt-1 text-[10.5px] text-white/45">{nota}</p>
      )}
    </div>
  );
}

export function AccionesPorTipo({ fila, pares, puesto, minimo }: { fila: FilaJugador; pares: FilaJugador[]; puesto: Puesto; minimo: number }) {
  const filas = useMemo(() => accionesPorTipo(fila, pares, puesto), [fila, pares, puesto]);
  if (filas.length < 3) return null;

  const deQuien = (PUESTOS.find((p) => p.key === puesto)?.label ?? puesto).toLowerCase();
  const total = filas[0].volumen.de;
  const corto = fila.minutos < minimo;

  /* El titular: su mejor puesto, en volumen o en acierto. */
  const candidatos = filas.flatMap((f: FilaAccion) => [
    { texto: `${f.tipo.nombre.toLowerCase()} por 90′`, p: f.volumen },
    ...(f.aciertoPuesto ? [{ texto: `${f.tipo.nombre.toLowerCase()} ${f.tipo.queEsAcierto ?? ""}`.trim() + " (%)", p: f.aciertoPuesto }] : []),
  ]);
  const mejor = candidatos.sort((a, b) => b.p.pct - a.p.pct || a.p.n - b.p.n)[0];

  return (
    <Bloque
      id="acciones-por-tipo"
      titulo="Acciones por tipo"
      frase={
        <>
          Su mejor cifra: {mejor.texto}, <span className="font-mono tabular-nums">n.º {mejor.p.n} de {mejor.p.de}</span>
        </>
      }
      accion={corto ? <Pastilla color={ESTADO.neutro} titulo={`Con menos de ${minimo}′ sus cifras por 90′ aún se mueven mucho`}>tendencia · {fila.minutos}′</Pastilla> : undefined}
      info={
        <>
          <p>
            Cada tipo de acción: cuántas hace <b>por 90′</b> (≈ el total de la temporada debajo del nombre), el <b>% que le sale</b> y su <b>puesto</b> entre los {total} {deQuien} de los dos grupos de Primera RFEF con {minimo}′ o más (él entra siempre). La barra va del último (corta) al primero (llena): verde en el tercio de arriba, ámbar en el medio, rojo en el de abajo.
          </p>
          <p className="mt-1.5">
            El acierto sólo se ordena entre los que lo intentaron {INTENTOS_MIN} veces o más; con menos, se da su % sin puesto. No sale la acción que ni él ni la mediana de su puesto harían {ACCIONES_MIN} veces en sus minutos.
          </p>
          <p className="mt-1.5">
            Fuente: Wyscout de la temporada ({fila.minutos}′), la misma descarga que la radiografía de abajo. Wyscout no da recuperaciones como tal: «Recuperaciones» es su «acciones defensivas realizadas». Las recuperaciones de Opta, en el bloque de Opta de esta pestaña. Idea: el panel por acción de StatsBomb.
          </p>
        </>
      }
    >
      <div className="min-w-0" role="table" aria-label={`Acciones por tipo frente a los ${total} ${deQuien} de la categoría`}>
        <div role="row" className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-3 border-b border-white/10 pb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-white/50">
          <span role="columnheader">Acción</span>
          <span role="columnheader">Por 90′</span>
          <span role="columnheader">Acierto</span>
        </div>
        {filas.map((f) => (
          <div key={f.tipo.clave} role="row" className="grid grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1fr)] items-start gap-x-3 border-b border-white/[0.06] py-2 last:border-b-0">
            <div role="cell" className="min-w-0">
              <p className="text-[13px] font-semibold leading-tight text-white/90 [overflow-wrap:anywhere]">{f.tipo.nombre}</p>
              <p className="mt-0.5 font-mono text-[10.5px] tabular-nums text-white/50">≈ {f.total} en total</p>
            </div>
            <div role="cell" className="min-w-0">
              <Celda cifra={coma(f.porNoventa, f.porNoventa >= 10 ? 1 : 2)} puesto={f.volumen} />
            </div>
            <div role="cell" className="min-w-0">
              {f.acierto !== null ? (
                <Celda cifra={`${coma(f.acierto)} %`} sufijo={f.tipo.queEsAcierto} puesto={f.aciertoPuesto} nota={`pocos intentos (≈ ${f.total})`} />
              ) : (
                <span className="text-[11px] text-white/35" aria-label="Sin porcentaje">·</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </Bloque>
  );
}

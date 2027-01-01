"use client";

/**
 * LO QUE HA CAMBIADO (ficha del jugador en /rivals, 01/01/2027, idea de X).
 *
 * Su temporada frente a la anterior: las tres cosas que más hace ahora y las
 * tres que menos, cada una con dos puntos unidos (hueco = antes, lleno =
 * ahora) sobre el percentil de su puesto y una raya en la media. Las cuentas,
 * en `lib/rivals/frente-a-su-pasado.ts`; las hace el servidor.
 */

import { tinta } from "@/components/data/graficas";
import { Bloque, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { anclaPedida } from "@/lib/ancla-pedida";
import { MINUTOS_MINIMOS_ANTERIOR } from "@/lib/data-analisis/individual";
import { formatea } from "@/lib/data-analisis/metricas";
import { declara } from "@/lib/export/vista-sencilla";
import { CASOS_MINIMOS_CAMBIO, MINUTOS_AHORA, RELATIVO_MINIMO, SALTO_MINIMO, type FrenteASuPasado, type MetricaCambio } from "@/lib/rivals/frente-a-su-pasado";
import { MINUTOS_TENDENCIA } from "@/lib/rivals/metricas-del-puesto";

const ID = "x-idea-2138623892386177417-1";
const TITULO = "Lo que ha cambiado";

const cifra = (v: number) => formatea(v, "decimal");
const miles = (v: number) => v.toLocaleString("es-ES", { useGrouping: "always" });

export function LoQueHaCambiado({ cambio, companeros }: { cambio: FrenteASuPasado | null | undefined; companeros: string[] }) {
  if (!cambio) {
    if (!anclaPedida(ID)) return null;
    return (
      <p id={ID} className="mt-5 scroll-mt-28 rounded-2xl border border-white/10 bg-white/[0.02] p-3 text-[12px] text-white/60">
        {TITULO}: de este jugador no hay temporada anterior en Wyscout que se pueda comparar (misma categoría, {MINUTOS_MINIMOS_ANTERIOR}′ o más entonces y {MINUTOS_AHORA}′ o más ahora).
        {companeros.length > 0 && ` En este equipo sí sale en la ficha de ${companeros.join(", ")}.`}
      </p>
    );
  }

  const filas = [...cambio.suben, ...cambio.bajan];

  return (
    <Bloque
      id={ID}
      className="mt-5"
      titulo={TITULO}
      frase={cambio.frase}
      accion={cambio.minutosAhora < MINUTOS_TENDENCIA ? <Pastilla color={ESTADO.neutro} titulo={`Lleva ${cambio.minutosAhora}′ esta temporada`}>tendencia</Pastilla> : undefined}
      info={
        <>
          Wyscout, por 90′. Cada punto es su percentil de cantidad: 100 es el que más lo hace de su puesto, no el mejor. Cada temporada se mide contra los de su puesto de ahora con {MINUTOS_MINIMOS_ANTERIOR}′ o más ese año ({cambio.igualesAntes} entonces, {cambio.igualesAhora} ahora). Salen las tres que más suben y las tres que más bajan en percentil, si se mueven {SALTO_MINIMO} puntos y un {Math.round(RELATIVO_MINIMO * 100)} % o más y lo ha hecho al menos {CASOS_MINIMOS_CAMBIO} veces en una de las dos. La raya es la media de su puesto esta temporada.
        </>
      }
    >
      <p className="text-[12px] text-white/60">
        Antes: {cambio.equipoAntes}
        {cambio.otroEquipo ? " (otro equipo)" : ""}, {miles(cambio.minutosAntes)}′ · Ahora: {miles(cambio.minutosAhora)}′ · contra {cambio.puestoLabel.toLowerCase()}
        {cambio.puestoAntes && ` (la temporada pasada Wyscout lo situaba con ${cambio.puestoAntes.toLowerCase()})`}
      </p>

      {filas.length > 0 && (
        <div
          className="mt-3 min-w-0"
          data-grafico-datos={declara({
            titulo: TITULO,
            columnas: ["Temporada pasada, por 90′", "Ahora, por 90′"],
            filas: filas.map((m) => ({ nombre: m.nombre, valores: [m.antes, m.ahora] })),
          })}
        >
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/60" aria-hidden>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: tinta(0.55) }} /> antes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: ORO_CP }} /> ahora
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-0.5" style={{ background: tinta(0.55) }} /> media de su puesto
            </span>
          </div>

          <div className="grid min-w-0 gap-x-8 gap-y-5 md:grid-cols-2">
            <Lado titulo="Hace más" filas={cambio.suben} />
            <Lado titulo="Hace menos" filas={cambio.bajan} />
          </div>
        </div>
      )}
    </Bloque>
  );
}

function Lado({ titulo, filas }: { titulo: string; filas: MetricaCambio[] }) {
  if (!filas.length) return null;
  return (
    <div className="min-w-0">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">{titulo}</p>
      <ul className="space-y-3">
        {filas.map((m) => (
          <Fila key={m.columna} m={m} />
        ))}
      </ul>
      {/* La escala, una vez por lado. */}
      <div className="mt-1 flex justify-between text-[10px] text-white/45" aria-hidden>
        <span>el que menos</span>
        <span>el que más de su puesto</span>
      </div>
    </div>
  );
}

function Fila({ m }: { m: MetricaCambio }) {
  const salto = m.pAhora - m.pAntes;
  const detalle = `${m.nombre}: ${cifra(m.antes)} por 90′ la temporada pasada (percentil ${m.pAntes}) y ${cifra(m.ahora)} ahora (percentil ${m.pAhora}); media de su puesto, ${cifra(m.media)}`;
  /* 2 % de margen: en el 0 y en el 100 el punto no se sale de la pista. */
  const x = (p: number) => `${2 + p * 0.96}%`;

  return (
    <li className="min-w-0" title={detalle}>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 text-[12px]">
        <span className="min-w-0 text-white/85">{m.nombre}</span>
        <span className="font-mono tabular-nums text-white/60">
          {cifra(m.antes)} → <span className="font-semibold text-white">{cifra(m.ahora)}</span>
          <span className="ml-2 text-[11px]">
            {salto > 0 ? "▲" : "▼"} {Math.abs(salto)} pts
          </span>
        </span>
      </div>

      <div className="relative mt-1 h-5" role="img" aria-label={detalle}>
        <span className="absolute inset-x-0 top-1/2 h-px" style={{ background: tinta(0.15) }} />
        <span className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2" style={{ left: x(m.pMedia), background: tinta(0.55) }} />
        <span
          className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full"
          style={{ left: x(Math.min(m.pAntes, m.pAhora)), width: `${Math.abs(salto) * 0.96}%`, background: `${ORO_CP}80` }}
        />
        <span
          className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
          style={{ left: x(m.pAntes), borderColor: tinta(0.55), background: "var(--background)" }}
        />
        <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: x(m.pAhora), background: ORO_CP }} />
      </div>
    </li>
  );
}

export default LoQueHaCambiado;

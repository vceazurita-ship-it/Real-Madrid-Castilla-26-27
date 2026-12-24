"use client";

/**
 * PROYECCIÓN DEL JUEGO · NUESTRA FASE CONTRA LA SUYA (24/12/2026, idea de X).
 *
 * Barras divergentes desde un 0 discontinuo: a la izquierda, en oro, la
 * ventaja nuestra; a la derecha, en el azul del rival, la suya; en gris, lo
 * igualado. Las cuentas, en `lib/proyeccion/fases-enfrentadas.ts`.
 */

import { COMPARADO, tinta } from "@/components/data/graficas";
import { Bloque, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { anclaPedida } from "@/lib/ancla-pedida";
import { declara } from "@/lib/export/vista-sencilla";
import { MIN_PARTIDOS_FASE, MIN_VENTAJA, type CruceFases, type FasesEnfrentadas as Datos, type LadoCruce } from "@/lib/proyeccion/fases-enfrentadas";

const ID = "x-idea-2130634048116588644-1";
const TITULO = "Nuestra fase contra la suya";

const signo = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${Math.abs(v)}` : "0");
const enMinuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const cifra = (l: LadoCruce) => `${l.valor.toFixed(l.dec).replace(".", ",")} ${l.unidad}`;

/** Sin datos sólo se pinta si se llega desde el enlace de la idea: que aterrice y diga por qué. */
export function FasesSinDatos() {
  if (!anclaPedida(ID)) return null;
  return (
    <p id={ID} className="scroll-mt-56 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/70">
      {TITULO}: hace falta que los dos equipos tengan al menos {MIN_PARTIDOS_FASE} partidos en Opta esta temporada.
    </p>
  );
}

export function FasesEnfrentadas({ d, rival }: { d: Datos | null | undefined; rival: string }) {
  if (!d) return <FasesSinDatos />;
  const todos = [...d.conBalon, ...d.sinBalon];
  const cuenta = (v: CruceFases["ventaja"]) => todos.filter((c) => c.ventaja === v).length;
  const porDif = [...todos].sort((a, b) => b.dif - a.dif);
  const mejor = porDif[0];
  const peor = porDif[porDif.length - 1];
  const frase = [
    mejor.ventaja === "nos" ? `Ventaja en ${enMinuscula(mejor.nos.nombre)} (${signo(mejor.dif)})` : "",
    peor.ventaja === "riv" ? `${mejor.ventaja === "nos" ? "sufrimos" : "Sufrimos"} en ${enMinuscula(peor.nos.nombre)} (${signo(peor.dif)})` : "",
  ]
    .filter(Boolean)
    .join("; ");
  const tendencia = Math.min(d.partidos.nos, d.partidos.riv) < 15;

  return (
    <Bloque
      id={ID}
      className="scroll-mt-56"
      titulo={TITULO}
      frase={frase || "Todo igualado: ninguna fase se separa 10 puntos"}
      accion={tendencia ? <Pastilla color={ESTADO.neutro} titulo="Menos de 15 partidos con dato de alguno de los dos">tendencia</Pastilla> : undefined}
      info={
        <>
          <span className="block">
            Cada fila cruza una fase nuestra con la opuesta del {rival}. La cifra es nuestro percentil menos el suyo, cada uno entre los {d.equipos} equipos del grupo (P100 = el mejor; donde menos es mejor, ya va invertido). Con menos de {MIN_VENTAJA} puntos, igualado.
          </span>
          <span className="mt-1 block">
            Progresión y freno: % de secuencias que llegan al último tercio. Área: toques dentro. Remate y contención: xG (goles esperados). Seguridad: pérdidas en el propio tercio. Presión: PPDA, pases que se dejan dar antes de presionar. Córner: remates tras córner.
          </span>
          <span className="mt-1 block">
            Opta, temporada: {d.partidos.nos} partidos nuestros y {d.partidos.riv} del {rival}. Compara puestos en el grupo; no predice el resultado.
          </span>
        </>
      }
    >
      <figure
        className="m-0 min-w-0"
        data-grafico-datos={declara({
          titulo: `${TITULO} · ${rival}`,
          columnas: ["Ventaja (puntos de percentil)"],
          filas: [
            ...d.conBalon.map((c) => ({ nombre: `Con balón: ${enMinuscula(c.nos.nombre)}`, valores: [c.dif] })),
            ...d.sinBalon.map((c) => ({ nombre: `Sin balón: ${enMinuscula(c.nos.nombre)}`, valores: [c.dif] })),
          ],
        })}
      >
        <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
          <Leyenda color={ORO_CP} texto={`Ventaja nuestra (${cuenta("nos")})`} />
          <Leyenda color={COMPARADO} texto={`Ventaja del ${rival} (${cuenta("riv")})`} />
          <Leyenda color={tinta(0.35)} texto={`Igualado (${cuenta("igualado")})`} />
        </figcaption>
        <Grupo titulo="Con balón" cruces={d.conBalon} rival={rival} />
        <Grupo titulo="Sin balón" cruces={d.sinBalon} rival={rival} />
      </figure>
    </Bloque>
  );
}

function Leyenda({ color, texto }: { color: string; texto: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span className="h-2 w-3 shrink-0 rounded-sm" style={{ background: color }} aria-hidden />
      {texto}
    </span>
  );
}

function Grupo({ titulo, cruces, rival }: { titulo: string; cruces: CruceFases[]; rival: string }) {
  if (!cruces.length) return null;
  return (
    <div className="mt-4 min-w-0">
      <h4 className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/60">{titulo}</h4>
      <ul className="mt-1">
        {cruces.map((c) => (
          <Fila key={c.clave} c={c} rival={rival} />
        ))}
      </ul>
    </div>
  );
}

function Fila({ c, rival }: { c: CruceFases; rival: string }) {
  const izquierda = c.dif > 0;
  const color = c.ventaja === "nos" ? ORO_CP : c.ventaja === "riv" ? COMPARADO : tinta(0.35);
  /* Escala fija de ±100 en cada mitad, con sitio reservado para la cifra de la punta. */
  const ancho = `calc((100% - 3rem) * ${Math.abs(c.dif) / 100})`;
  const detalle = `Nosotros, ${enMinuscula(c.nos.nombre)}: P${c.nos.percentil} (${cifra(c.nos)}). ${rival}, ${enMinuscula(c.riv.nombre)}: P${c.riv.percentil} (${cifra(c.riv)}). Diferencia ${signo(c.dif)}${c.ventaja === "igualado" ? ", igualado" : ""}.`;
  const barra = (
    <>
      <span className="h-3.5 shrink-0" style={{ width: ancho, background: color, borderRadius: izquierda ? "4px 0 0 4px" : "0 4px 4px 0" }} />
      <span className="shrink-0 whitespace-nowrap font-mono text-xs font-bold tabular-nums text-white">
        {signo(c.dif)}
        {c.ventaja === "igualado" && <span className="ml-1 font-sans font-normal text-white/60">igualado</span>}
      </span>
    </>
  );
  return (
    <li title={detalle} className="grid min-w-0 grid-cols-2 gap-x-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(0,12rem)] sm:items-center">
      <span className="sr-only">{detalle}</span>
      <Fase l={c.nos} className="pt-2 sm:py-2 sm:text-right" />
      {/* En el móvil los dos nombres van encima y la barra, a todo el ancho; el eje, seguido de fila a fila. */}
      <div aria-hidden className="relative order-last col-span-2 grid min-w-0 grid-cols-2 self-stretch py-1.5 sm:order-none sm:col-span-1">
        <span className="absolute inset-y-0 left-1/2 border-l border-dashed" style={{ borderColor: tinta(0.5) }} />
        <div className="flex min-w-0 flex-row-reverse items-center gap-1.5">{izquierda && barra}</div>
        <div className="flex min-w-0 items-center gap-1.5">{!izquierda && barra}</div>
      </div>
      <Fase l={c.riv} className="pt-2 text-right sm:py-2 sm:text-left" />
    </li>
  );
}

function Fase({ l, className }: { l: LadoCruce; className: string }) {
  return (
    <p aria-hidden className={`min-w-0 text-[13px] leading-tight text-white/85 ${className}`}>
      {l.nombre} <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-white/55">P{l.percentil}</span>
    </p>
  );
}

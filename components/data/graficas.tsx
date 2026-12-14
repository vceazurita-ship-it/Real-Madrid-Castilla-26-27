"use client";

/**
 * Las piezas de dibujo del análisis de datos.
 *
 * Todo se dibuja a mano en SVG y HTML, sin librería de gráficas. No es
 * cabezonería: cada forma de aquí tiene una regla que ninguna librería aplica
 * sola —el percentil va orientado a «bien/mal» y no a «alto/bajo», la mediana
 * de la liga es una marca y no una serie, el Castilla se distingue por su color
 * de club y todos los demás son fondo— y pelearse con las opciones de una
 * librería para conseguir eso sale más caro que ponerlo.
 *
 * **La paleta está comprobada, no elegida a ojo.** Verde azulado `#1B9E77` y
 * naranja `#D95F02` son el par divergente: pasan las seis comprobaciones del
 * validador —banda de luminosidad, croma, separación para daltonismo (ΔE 11,6
 * en deuteranopía), contraste— sobre el fondo oscuro **y** sobre el blanco. El
 * verde y el rojo de manual no las pasan: para un deuteranope son el mismo
 * color. Aun así el signo va escrito además de pintado, que el color nunca sea
 * el único que lo dice.
 *
 * El oro del club marca al Castilla y el resto de equipos van en tinta al 28 %:
 * no es una paleta de dos series, es una cosa destacada sobre un fondo que debe
 * ser fondo. La identidad la lleva el rótulo de cada barra, no el color.
 */

import { InterruptorNombres, useEscudosVisibles } from "@/components/data/visual/InterruptorNombres";
import { useEffect, useId, useMemo, useState } from "react";

import { CASOS_MINIMOS, formatea, type Unidad } from "@/lib/data-analisis/metricas";
import { curvaSuave } from "@/components/ui/GraficosVivos";
import { usePathname } from "next/navigation";
import { MarcoGrafico, useTipoGrafico } from "@/components/data/visual/MarcoGrafico";
import { MapaDosEjes } from "@/components/data/visual/MapaDosEjes";
import { EtiquetaEquipo, useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { BarrasMedia, Desviacion, Franja, MediaMovil, Pesas, Piruleta, TablaEquipos, TablaSerie, aPercentiles } from "@/components/data/visual/VistasData";
import {
  buscadorDeEscudos,
  traeEscudos,
  type Escudos,
} from "@/lib/data-analisis/escudos";

/* ------------------------------------------------------------------ */
/*  ESCUDOS                                                            */
/* ------------------------------------------------------------------ */

/**
 * El escudo de cada equipo, para quien lo quiera pintar.
 *
 * Lo piden los gráficos por su cuenta y no por una prop que atraviese media
 * pantalla: la lista se pide **una vez por pestaña** —`traeEscudos` guarda la
 * promesa— así que da igual cuántos gráficos la usen.
 *
 * Mientras no llega, y si no llega nunca, devuelve `null` para todos y los
 * gráficos pintan discos, que es como estaban antes.
 */
export function useEscudos() {
  const [lista, setLista] = useState<Escudos>([]);

  useEffect(() => {
    let vivo = true;

    void traeEscudos().then((escudos) => {
      if (vivo) setLista(escudos);
    });

    return () => {
      vivo = false;
    };
  }, []);

  return useMemo(() => buscadorDeEscudos(lista), [lista]);
}

/* ------------------------------------------------------------------ */
/*  COLOR                                                              */
/* ------------------------------------------------------------------ */

export const MEJOR = "#1B9E77";
export const PEOR = "#D95F02";

/** Tinta del tema al tanto por uno que se pida. Vale en día y en noche. */
export const tinta = (alfa: number) => `rgb(var(--rmcf-ink-rgb) / ${alfa})`;

export const ORO = "var(--rmcf-gold-ink)";

/*
| LA ESCALA DEL PERCENTIL, UNA SOLA (02/11/2026)
|
| Cada panel pintaba el percentil a su manera: «Contra la liga» y «Los más
| destacados» partían en P50 (verde o naranja), «Un equipo de un vistazo» en
| P60/P40 con oro en medio y «Jugador a jugador» en P60/P35. El mismo P45 era
| naranja en una pestaña y oro en la de al lado. Ahora todas usan ésta.
*/
export const PERCENTIL_ALTO = 60;
export const PERCENTIL_BAJO = 40;

export const colorPercentil = (p: number | null) =>
  p === null ? tinta(0.3) : p >= PERCENTIL_ALTO ? MEJOR : p <= PERCENTIL_BAJO ? PEOR : ORO;

/** La leyenda de esa escala, para la cabecera de cada área. */
export function LeyendaPercentil({ poblacion }: { poblacion?: string } = {}) {
  const punto = (color: string) => (
    <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
  );

  /* 07/11/2026: la leyenda dice contra quién y qué es un percentil la primera vez. */
  return (
    <span
      className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/55"
      title="P80 es estar mejor que el 80 % de los equipos (o de los jugadores de su puesto) con los que se compara"
    >
      <span className="font-semibold uppercase tracking-[0.14em] text-white/40">
        Percentil{poblacion ? ` frente ${/^el /i.test(poblacion) ? `al ${poblacion.slice(3)}` : `a ${poblacion}`}` : ""}
      </span>
      <span>P60 = mejor que el 60 %{poblacion ? "" : " de con quien se compara"}</span>
      <span className="inline-flex items-center gap-1">{punto(MEJOR)}P{PERCENTIL_ALTO} o más</span>
      <span className="inline-flex items-center gap-1">{punto(ORO)}en la media</span>
      <span className="inline-flex items-center gap-1">{punto(PEOR)}P{PERCENTIL_BAJO} o menos</span>
    </span>
  );
}

/**
 * El equipo (o la temporada) con el que uno se compara a mano.
 *
 * Azul porque no se confunde ni con el oro nuestro ni con el verde y el naranja
 * de mejor y peor, y se lee igual en modo día y en modo noche.
 */
export const COMPARADO = "#4F8FE8";

/*
| EL ESCUDO DE UN EQUIPO EN UN GRÁFICO (24/11/2026). Petición del analista:
| «que se vean todos los escudos pero más destacados los protagonistas». Los
| protagonistas (nosotros en oro, el comparado o el próximo rival en azul) van
| grandes, con halo y anillo de su color; el resto, pequeños y atenuados, que
| se reconozcan sin tapar. Sin escudo, el punto de siempre. Quien la usa pinta
| los protagonistas los últimos (encima).
*/
export type RolEscudo = "nuestro" | "comparado" | "fondo";

export const ladoEscudo = (rol: RolEscudo) => (rol === "fondo" ? 18 : 34);

export function EscudoPunto({ cx, cy, escudo, rol, color }: { cx: number; cy: number; escudo: string | null; rol: RolEscudo; color?: string }) {
  const protagonista = rol !== "fondo";
  const lado = ladoEscudo(rol);
  const tono = color ?? (rol === "nuestro" ? ORO : rol === "comparado" ? COMPARADO : tinta(0.18));
  return (
    <g style={{ opacity: protagonista ? 1 : 0.55 }}>
      {protagonista && <circle cx={cx} cy={cy} r={lado / 2 + 8} style={{ fill: tono, fillOpacity: 0.16 }} />}
      {escudo ? (
        <>
          <circle cx={cx} cy={cy} r={lado / 2 + 2} style={{ fill: "var(--rmcf-surface, #11161C)", stroke: tono, strokeWidth: protagonista ? 2.5 : 1 }} />
          <image href={escudo} x={cx - lado / 2} y={cy - lado / 2} width={lado} height={lado} preserveAspectRatio="xMidYMid meet" />
        </>
      ) : (
        <circle cx={cx} cy={cy} r={protagonista ? 7.5 : 4.5} style={{ fill: protagonista ? tono : tinta(0.32), stroke: "var(--rmcf-surface, #11161C)", strokeWidth: 2 }} />
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/*  BARRA DE PERCENTIL                                                 */
/* ------------------------------------------------------------------ */

export type FilaPercentil = {
  key: string;
  nombre: string;
  unidad: Unidad;
  /** `null` cuando la métrica es estilo y no rendimiento. */
  mejorAlto: boolean | null;
  valor: number | null;
  mediana: number | null;
  percentil: number | null;
  puesto: number | null;
  deCuantos: number;
  comoLeer: string;
  /** «0 de 5 contraataques»: la base de un porcentaje de pocos casos. */
  base?: string | null;
  /** Casos detrás de un porcentaje de pocos casos; con menos de 10 se lee como tendencia, sin percentil ni color. */
  casos?: number | null;
};

/**
 * Una métrica del Castilla frente a la liga.
 *
 * La barra va de 0 a 100 y **siempre significa lo mismo**: a la derecha, mejor.
 * En PPDA o en pérdidas eso quiere decir que el número es bajo; el percentil ya
 * viene dado la vuelta desde `metricas.ts`, así que aquí no hay que pensar.
 *
 * La marca del 50 es la mediana de la liga, no el centro del dibujo: es la
 * referencia contra la que se lee todo.
 */
export function BarraPercentil({
  fila,
  otra,
  nombreOtra,
}: {
  fila: FilaPercentil;
  /** La misma métrica del equipo elegido para compararse, si lo hay. */
  otra?: FilaPercentil | null;
  nombreOtra?: string;
}) {
  const [abierta, setAbierta] = useState(false);

  const pct = fila.percentil;

  /*
  | 14/12/2026 (jueces, visual): una media por partido que cae en entero salía
  | «Goles encajados por partido 1» o «Penaltis parados 0» junto a «liga 0,27».
  | Si la fila es por partido, siempre con su decimal («1,0», «0,0»).
  */
  const porPartido = /por partido/i.test(fila.nombre) && fila.unidad === "entero";
  const cifra = (v: number | null) =>
    porPartido && v !== null && Number.isFinite(v) && Math.abs(v - Math.round(v)) < 1e-9 ? `${Math.round(v)},0` : formatea(v, fila.unidad);

  const esEstilo = fila.mejorAlto === null;

  /* Con muy pocos casos («0 de 5 contraataques») el percentil engaña: tendencia, sin color ni raya. */
  const pocos = fila.casos != null && fila.casos < CASOS_MINIMOS;

  const color = esEstilo || pocos
    ? tinta(0.45)
    : pct === null
      ? tinta(0.25)
      : colorPercentil(pct);

  /*
  | EL SENTIDO, ESCRITO (19/10/2026)
  |
  | La barra ya viene dada la vuelta en las métricas en las que menos es
  | mejor, pero eso sólo lo sabía quien leyó el código: un entrenador veía
  | «PPDA 9,80» en verde y no sabía si 9,80 era mucho. Ahora cada fila dice
  | si es de «menos es mejor» o de estilo, y el pN dice contra quién se
  | compara al pasar por encima.
  */
  const sentido =
    fila.mejorAlto === false
      ? "Menos es mejor: la barra ya está dada la vuelta, a la derecha sigue siendo mejor."
      : esEstilo
        ? "Es estilo, no rendimiento: no hay mejor ni peor. A la derecha, más que la liga."
        : "Más es mejor.";

  const quePercentil = (p: number | null, quien: string) =>
    p === null
      ? "Sin percentil: faltan equipos con este dato"
      : esEstilo
        ? `Percentil ${Math.round(p)}: ${quien} tiene más que el ${Math.round(p)} % de los ${fila.deCuantos} equipos de la liga`
        : `Percentil ${Math.round(p)}: ${quien} está mejor que el ${Math.round(p)} % de los ${fila.deCuantos} equipos de la liga`;

  return (
    <div className="min-w-0 border-b border-white/[0.06] py-2 last:border-0">
      <div className="flex min-w-0 items-baseline gap-2">
        <button
          type="button"
          onClick={() => setAbierta(!abierta)}
          aria-expanded={abierta}
          title="Pulsa para ver qué mide y cómo se lee"
          /* 10/11/2026: sin cortar, para que el sentido («menos es mejor»,
             «estilo») se lea siempre, también en el móvil. */
          className="line-clamp-2 min-w-0 flex-1 text-left text-[13px] leading-snug text-white/80 underline decoration-dotted underline-offset-4 transition hover:text-white"
        >
          {fila.nombre}{" "}
          {fila.mejorAlto === false && (
            <span className="ml-1 inline-block text-[11px] font-normal text-white/55" title="En esta métrica, menos es mejor">
              (menos es mejor)
            </span>
          )}
          {esEstilo && (
            <span className="ml-1 inline-block text-[11px] font-normal text-white/55" title="Estilo de juego: no hay mejor ni peor">
              (estilo)
            </span>
          )}
        </button>

        <span className="shrink-0 text-[13px] font-semibold tabular-nums text-white">
          {cifra(fila.valor)}
          {fila.base ? (
            <span className="ml-1.5 text-[11px] font-normal text-white/45">({fila.base})</span>
          ) : null}
        </span>

        <span
          className="w-20 shrink-0 text-right text-[12px] tabular-nums text-white/55"
          title={`Mediana de los ${fila.deCuantos} equipos de la liga: la mitad tiene más y la mitad menos`}
        >
          liga {cifra(fila.mediana)}
        </span>

        <span
          className="w-16 shrink-0 text-right text-[12px] font-semibold tabular-nums"
          style={{ color: esEstilo ? tinta(0.45) : color }}
          title={
            fila.puesto
              ? esEstilo
                ? `Puesto ${fila.puesto} de ${fila.deCuantos}, del que más tiene al que menos`
                : `Puesto ${fila.puesto} de ${fila.deCuantos}, del mejor al peor`
              : undefined
          }
        >
          {/* 30/10/2026: con pocos casos el puesto no se da (0 de 5 no es «13º de 20»). */}
          {fila.puesto && !pocos ? `${fila.puesto}º/${fila.deCuantos}` : ""}
        </span>
      </div>

      <div className="mt-1.5 flex items-center gap-2">
        {/* La pista, con la mediana marcada en el centro. */}
        <div
          className="relative h-2 min-w-0 flex-1 rounded-full"
          style={{ background: tinta(0.08) }}
        >
          <span
            className="absolute inset-y-[-3px] w-px"
            style={{ left: "50%", background: tinta(0.3) }}
            aria-hidden
          />

          {otra?.percentil !== null && otra?.percentil !== undefined && (
            <span
              className="absolute inset-y-[-4px] w-[3px] -translate-x-1/2 rounded-full"
              style={{ left: `${otra.percentil}%`, background: COMPARADO }}
              title={`${nombreOtra ?? "El otro"}: p${Math.round(otra.percentil)}`}
              aria-hidden
            />
          )}

          {pct !== null && !pocos && (
            <span
              className="absolute inset-y-0 rounded-full"
              style={{
                /* Desde la mediana hacia el lado que toque: así el dibujo
                   dice de un vistazo cuánto se separa uno de la liga. */
                left: `${Math.min(50, pct)}%`,
                width: `${Math.abs(pct - 50)}%`,
                background: color,
              }}
            />
          )}
        </div>

        <span
          className={`shrink-0 text-right text-[12px] font-semibold tabular-nums ${pocos ? "whitespace-nowrap font-normal" : "w-10"}`}
          style={{ color: pocos ? tinta(0.5) : tinta(0.65) }}
          title={pocos ? `Con ${fila.casos} casos el percentil no se sostiene: es una tendencia` : quePercentil(pct, "el Castilla")}
        >
          {/* 30/10/2026: la base («0 de 5») ya va junto a la cifra; aquí, sólo el aviso. */}
          {pocos ? (fila.base ? "muestra pequeña" : `muestra pequeña, ${fila.casos} casos`) : pct === null ? "" : `P${Math.round(pct)}`}
        </span>
      </div>

      {otra && (
        <p className="mt-1 flex min-w-0 items-baseline gap-2 text-[11px] tabular-nums">
          <span className="min-w-0 flex-1 truncate" style={{ color: COMPARADO }}>
            {nombreOtra}
          </span>
          <span className="shrink-0 font-semibold" style={{ color: COMPARADO }}>
            {formatea(otra.valor, otra.unidad)}
          </span>
          <span className="w-16 shrink-0 text-right" style={{ color: COMPARADO }}>
            {otra.puesto ? `${otra.puesto}º/${otra.deCuantos}` : ""}
          </span>
          <span
            className="w-9 shrink-0 text-right text-[11px]"
            style={{ color: tinta(0.4) }}
            title={quePercentil(otra.percentil, nombreOtra ?? "el otro equipo")}
          >
            {otra.percentil === null ? "" : `P${Math.round(otra.percentil)}`}
          </span>
        </p>
      )}

      {abierta && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-white/45">
          {fila.comoLeer} <span className="text-white/60">{sentido}</span>
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  BARRAS ORDENADAS                                                   */
/* ------------------------------------------------------------------ */

export type FilaEquipo = { equipo: string; valor: number | null };

/**
 * Todos los equipos en una métrica, de mejor a peor.
 *
 * El orden lo manda `mejorAlto`, no el número: en PPDA el primero es el que
 * menos tiene. El Castilla va en oro y los demás en tinta apagada, y cada barra
 * lleva su nombre escrito: el color destaca, pero quien identifica es el rótulo.
 */
function BarrasEquiposBase({
  filas,
  unidad,
  mejorAlto,
  destacado,
  comparado,
  alPulsar,
}: {
  filas: FilaEquipo[];
  unidad: Unidad;
  mejorAlto: boolean | null;
  destacado: string;
  /** El segundo equipo que se quiere ver resaltado, en azul. */
  comparado?: string;
  alPulsar?: (equipo: string) => void;
}) {
  const escudoDe = useEscudos();
  const [modo] = useModoEquipo();

  const orden = useMemo(() => {
    const conValor = filas.filter((f) => f.valor !== null) as {
      equipo: string;
      valor: number;
    }[];

    return [...conValor].sort((a, b) =>
      mejorAlto === false ? a.valor - b.valor : b.valor - a.valor,
    );
  }, [filas, mejorAlto]);

  const tope = Math.max(...orden.map((f) => Math.abs(f.valor)), 1);
  /*
  | Una sola precisión por gráfico (27/11/2026, jueces, ronda 9): «0,70» de
  | Teruel con dos decimales entre cifras de uno. Si alguna barra pasa de 1,
  | todas a un decimal; si todas quedan por debajo, se respeta el formato común.
  */
  const unDecimal = unidad === "decimal" && orden.some((f) => Math.abs(f.valor) >= 1);
  const cifra = (v: number) => (unDecimal ? v.toFixed(1).replace(".", ",").replace(/^-/, "−") : formatea(v, unidad));

  /* La mediana y el sitio del destacado, encima (06/11/2026): la lista sola no lo decía. */
  const n = orden.length;
  const vals = orden.map((f) => f.valor).sort((a, b) => a - b);
  const med = n ? (n % 2 ? vals[(n - 1) / 2] : (vals[n / 2 - 1] + vals[n / 2]) / 2) : 0;
  const iNuestro = orden.findIndex((f) => f.equipo === destacado);
  const pDe = (i: number) => (n > 1 ? Math.round((100 * (n - 1 - i)) / (n - 1)) : 50);

  return (
    <div className="min-w-0 space-y-1">
      {n > 0 && (
        <p className="mb-2 flex flex-wrap gap-x-3 text-[12px] text-white/60">
          <span>Mediana de los {n}: <b className="text-white/85">{cifra(med)}</b></span>
          {mejorAlto !== null && <span className="font-semibold text-white/75">{mejorAlto ? "Más es mejor" : "Menos es mejor"}</span>}
          {iNuestro >= 0 && <span><b style={{ color: ORO }}>{destacado}</b>: {iNuestro + 1}º de {n}{mejorAlto === null ? "" : ` (P${pDe(iNuestro)})`}</span>}
          {mejorAlto !== null && <span>Color: <span style={{ color: MEJOR }}>P60 o más</span> · en la media · <span style={{ color: PEOR }}>P40 o menos</span></span>}
        </p>
      )}
      {orden.map((fila, indice) => {
        const esNuestro = fila.equipo === destacado;
        const esOtro = !!comparado && fila.equipo === comparado;
        /* El color que promete la leyenda de percentiles (06/11/2026): antes todas grises. */
        const p = pDe(indice);
        const deFondo = mejorAlto === null ? tinta(0.28) : p >= 60 ? `${MEJOR}B3` : p <= 40 ? `${PEOR}B3` : tinta(0.32);

        return (
          <button
            key={fila.equipo}
            type="button"
            onClick={() => alPulsar?.(fila.equipo)}
            className="flex w-full min-w-0 items-center gap-2 rounded-lg px-1 py-0.5 text-left transition hover:bg-white/[0.04]"
          >
            <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-white/25">
              {indice + 1}
            </span>

            {/* El escudo delante del nombre: se busca la fila por el escudo
                mucho antes que leyendo veinte rótulos. Escudo, nombre o los
                dos, según el mando de la esquina (30/11/2026). */}
            <span className={`flex shrink-0 items-center gap-1.5 ${modo === "escudo" ? "w-7 justify-center" : "w-40"}`}>
              {/* Sin escudo, el hueco: que los nombres sigan alineados. */}
              {modo === "ambos" && !escudoDe(fila.equipo) && <span className="h-4 w-4 shrink-0" aria-hidden />}
              <EtiquetaEquipo
                nombre={fila.equipo}
                escudo={escudoDe(fila.equipo)}
                textoClassName={`text-[12px] ${esNuestro || esOtro ? "font-semibold text-white" : "text-white/60"}`}
                className={modo === "nombre" ? "" : "min-h-4"}
              />
            </span>

            <span className="h-3 min-w-0 flex-1">
              <span
                className="block h-3 rounded-[3px]"
                style={{
                  width: `${Math.max(2, (Math.abs(fila.valor) / tope) * 100)}%`,
                  /* El Castilla en el oro de la marca también en modo día
                     (el oro de texto es marrón y se confundía con las demás);
                     el canto oscuro lo separa del blanco (07/11/2026). */
                  background: esNuestro ? "#C8A96B" : esOtro ? COMPARADO : deFondo,
                  boxShadow: esNuestro ? `inset 0 0 0 1px ${ORO}` : undefined,
                }}
              />
            </span>

            <span
              className={`w-16 shrink-0 text-right text-[12px] tabular-nums ${
                esNuestro || esOtro ? "font-semibold text-white" : "text-white/55"
              }`}
            >
              {cifra(fila.valor)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  DISPERSIÓN                                                         */
/* ------------------------------------------------------------------ */

export type Punto = { equipo: string; x: number; y: number };

/**
 * Dos métricas a la vez, un punto por equipo.
 *
 * Es la forma de ver un estilo: cuánto se progresa contra cuánto se circula,
 * cuánto se presiona contra cuánto se concede. Las medianas parten el dibujo en
 * cuatro para poder decir «arriba a la derecha» y que signifique algo.
 */
function DispersionBase({
  puntos,
  etiquetaX,
  etiquetaY,
  unidadX,
  unidadY,
  destacado,
  comparado,
  alPulsar,
  rotulaTodos = false,
  cadaPunto,
  medianasDe,
}: {
  puntos: Punto[];
  etiquetaX: string;
  etiquetaY: string;
  unidadX: Unidad;
  unidadY: Unidad;
  destacado: string;
  /** El segundo punto resaltado, en azul: el equipo o la temporada elegidos. */
  comparado?: string;
  alPulsar?: (equipo: string) => void;
  /**
   * Escribe el rótulo de **todos** los puntos, no sólo el del destacado.
   *
   * Es lo que pide la nube de nuestra historia: ahí cada punto es una
   * temporada y sin el año no dice nada —«¿cuál de estos cinco es el 23/24?»—,
   * y son seis puntos, así que caben los seis rótulos. En la liga son veinte
   * equipos y ahí el nombre lo lleva el escudo.
   */
  rotulaTodos?: boolean;
  /**
   * Qué es cada punto y de quién son las medianas, para la línea de ayuda de
   * debajo (19/10/2026): en nuestra historia cada punto es una temporada y
   * las rayas son las medianas de nuestras temporadas, no de la liga.
   */
  cadaPunto?: string;
  medianasDe?: string;
}) {
  const id = useId();

  const [encima, setEncima] = useState<Punto | null>(null);
  /* «Destacados / Todos» (26/11/2026, el analista): el nombre de cada punto si se quiere. */
  const [todos, setTodos] = useState(rotulaTodos);
  const [conEscudos, setConEscudos] = useEscudosVisibles();
  /* Escudo · Nombre · Ambos (30/11/2026): el mando va en el marco del gráfico. */
  const [modoPref] = useModoEquipo();

  const cadaUno = cadaPunto ?? "equipo";
  /* Si cada punto es una temporada, los escudos serían todos el nuestro: siempre nombre. */
  const sonEquipos = cadaUno === "equipo";
  const modo = sonEquipos ? modoPref : "nombre";
  const deQuien = medianasDe ?? "de la liga";

  const escudoDe = useEscudos();

  const W = 720;
  const H = 420;
  const M = { arriba: 16, derecha: 16, abajo: 38, izquierda: 52 };

  const dentroW = W - M.izquierda - M.derecha;
  const dentroH = H - M.arriba - M.abajo;

  const xs = puntos.map((p) => p.x);
  const ys = puntos.map((p) => p.y);

  const rango = (vals: number[]) => {
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const aire = (max - min) * 0.08 || 1;

    return { min: min - aire, max: max + aire };
  };

  const rx = rango(xs);
  const ry = rango(ys);

  const px = (v: number) => M.izquierda + ((v - rx.min) / (rx.max - rx.min)) * dentroW;
  const py = (v: number) => M.arriba + dentroH - ((v - ry.min) / (ry.max - ry.min)) * dentroH;

  /* La mediana de verdad (30/11/2026): con un número par de equipos se cogía
     el de arriba de los dos centrales y la raya no partía la liga en dos mitades. */
  const mediana = (v: number[]) => {
    const o = [...v].sort((a, b) => a - b);
    const m = o.length >> 1;
    return o.length ? (o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2) : 0;
  };
  const medX = mediana(xs);
  const medY = mediana(ys);

  /* Los extremos de cada eje también llevan nombre (07/11/2026): sin pasar el
     ratón se sabe quién marca el techo y el suelo de la liga. */
  const extremos = new Set<string>();
  if (puntos.length > 3) {
    const por = (f: (p: Punto) => number) => [...puntos].sort((a, b) => f(a) - f(b));
    const ox = por((p) => p.x);
    const oy = por((p) => p.y);
    for (const p of [ox[0], ox[ox.length - 1], oy[0], oy[oy.length - 1]]) if (p) extremos.add(p.equipo);
  }

  return (
    <div className="min-w-0">
      {puntos.length > 4 && <InterruptorNombres todos={todos} onCambia={setTodos} cuantos={puntos.length} {...(modo !== "nombre" && puntos.some((q) => escudoDe(q.equipo)) ? { escudos: conEscudos, onEscudos: setConEscudos } : {})} />}
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[560px]"
          role="img"
          aria-labelledby={`${id}-titulo`}
        >
          <title id={`${id}-titulo`}>
            {etiquetaY} frente a {etiquetaX}, un punto por {cadaUno}
          </title>

          {/* Las medianas: los cuatro cuadrantes son la lectura. */}
          <line
            x1={px(medX)}
            y1={M.arriba}
            x2={px(medX)}
            y2={M.arriba + dentroH}
            stroke={tinta(0.16)}
            strokeWidth={1}
            strokeDasharray="3 3"
          />

          <line
            x1={M.izquierda}
            y1={py(medY)}
            x2={M.izquierda + dentroW}
            y2={py(medY)}
            stroke={tinta(0.16)}
            strokeWidth={1}
            strokeDasharray="3 3"
          />

          {/* Ejes, recesivos. */}
          <line
            x1={M.izquierda}
            y1={M.arriba + dentroH}
            x2={M.izquierda + dentroW}
            y2={M.arriba + dentroH}
            stroke={tinta(0.2)}
            strokeWidth={1}
          />

          <line
            x1={M.izquierda}
            y1={M.arriba}
            x2={M.izquierda}
            y2={M.arriba + dentroH}
            stroke={tinta(0.2)}
            strokeWidth={1}
          />

          {[rx.min, rx.max].map((v, i) => (
            <text
              key={`x${i}`}
              x={px(v)}
              y={H - 20}
              textAnchor={i === 0 ? "start" : "end"}
              fontSize={10}
              fill={tinta(0.4)}
            >
              {formatea(v, unidadX)}
            </text>
          ))}

          {[ry.min, ry.max].map((v, i) => (
            <text
              key={`y${i}`}
              x={M.izquierda - 6}
              y={py(v) + (i === 0 ? -2 : 8)}
              textAnchor="end"
              fontSize={10}
              fill={tinta(0.4)}
            >
              {formatea(v, unidadY)}
            </text>
          ))}

          <text
            x={M.izquierda + dentroW / 2}
            y={H - 5}
            textAnchor="middle"
            fontSize={11}
            fill={tinta(0.55)}
          >
            {etiquetaX}
          </text>

          <text
            x={12}
            y={M.arriba + dentroH / 2}
            textAnchor="middle"
            fontSize={11}
            fill={tinta(0.55)}
            transform={`rotate(-90 12 ${M.arriba + dentroH / 2})`}
          >
            {etiquetaY}
          </text>

          {/* Los dos resaltados, los últimos: encima de los demás. */}
          {[...puntos]
            .sort(
              (a, b) =>
                Number(a.equipo === destacado || a.equipo === comparado) -
                Number(b.equipo === destacado || b.equipo === comparado),
            )
            .map((punto) => {
            const esNuestro = punto.equipo === destacado;
            const esOtro = !!comparado && punto.equipo === comparado;

            /* Todos los escudos o sólo los implicados (el nuestro y el comparado). */
            const escudo = modo !== "nombre" && (conEscudos || esNuestro || esOtro) ? escudoDe(punto.equipo) : null;

            /* Sin escudo, el rótulo pegado al punto (antes quedaba a la altura de un escudo que no estaba). */
            const lado = escudo ? ladoEscudo(esNuestro ? "nuestro" : esOtro ? "comparado" : "fondo") : esNuestro || esOtro ? 15 : 9;
            /* Modo «Escudo»: el escudo ya dice quién es; sólo se rotulan los protagonistas y el que no tiene escudo. */
            const rotula = esNuestro || esOtro || ((todos || extremos.has(punto.equipo)) && !(modo === "escudo" && escudo));

            const cx = px(punto.x);
            const cy = py(punto.y);

            return (
              <g key={punto.equipo}>
                {/* Todos con su escudo; los protagonistas, grandes y con halo (24/11/2026, EscudoPunto). */}
                <EscudoPunto cx={cx} cy={cy} escudo={escudo} rol={esNuestro ? "nuestro" : esOtro ? "comparado" : "fondo"} />

                {/* El blanco del ratón, siempre encima y siempre del mismo
                    tamaño: con el escudo, el <image> se comería el hover. */}
                <circle
                  cx={cx}
                  cy={cy}
                  r={lado / 2 + 3}
                  fill="transparent"
                  onMouseEnter={() => setEncima(punto)}
                  onMouseLeave={() => setEncima(null)}
                  /* En la tableta no hay «pasar el ratón»: tocar el punto
                     también enseña sus cifras debajo (19/10/2026). */
                  onClick={() => {
                    setEncima(punto);
                    alPulsar?.(punto.equipo);
                  }}
                  style={{ cursor: alPulsar ? "pointer" : "default" }}
                />

                {rotula && (
                  <text
                    x={cx}
                    y={cy - lado / 2 - 5}
                    textAnchor={cx < M.izquierda + 50 ? "start" : cx > W - M.derecha - 50 ? "end" : "middle"}
                    fontSize={esNuestro || esOtro ? 11 : todos && !rotulaTodos ? 9 : 10}
                    fontWeight={esNuestro || esOtro ? 700 : 500}
                    fill={esNuestro ? tinta(0.9) : esOtro ? COMPARADO : tinta(0.55)}
                  >
                    {punto.equipo}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <p className="mt-1 min-h-4 text-[11px] tabular-nums text-white/45">
        {encima
          ? `${encima.equipo} · ${etiquetaX} ${formatea(encima.x, unidadX)} · ${etiquetaY} ${formatea(encima.y, unidadY)}`
          : `Pasa el ratón por un punto (o tócalo) para ver sus cifras. Cada punto es ${/* «una temporada», no «un temporada» (19/10/2026) */ /^temporada/.test(cadaUno) ? "una" : "un"} ${cadaUno}; las rayas son las medianas ${deQuien}.`}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  EVOLUCIÓN                                                          */
/* ------------------------------------------------------------------ */

export type PuntoSerie = { etiqueta: string; valor: number | null; nota?: string };

/**
 * Una métrica a lo largo del tiempo: temporadas, o partido a partido.
 *
 * Una sola serie a propósito. Dos métricas de escalas distintas en el mismo
 * dibujo obligarían a dos ejes verticales, que es la forma más rápida de hacer
 * decir a una gráfica lo que uno quiera. Si hacen falta dos, van dos gráficas.
 */
function EvolucionBase({
  serie,
  unidad,
  media,
}: {
  serie: PuntoSerie[];
  unidad: Unidad;
  /** La referencia con la que se compara: la media del propio equipo. */
  media?: number | null;
}) {
  const id = useId();

  const [encima, setEncima] = useState<number | null>(null);

  const W = 720;
  const H = 240;
  const M = { arriba: 14, derecha: 14, abajo: 34, izquierda: 48 };

  const dentroW = W - M.izquierda - M.derecha;
  const dentroH = H - M.arriba - M.abajo;

  const validos = serie
    .map((p, i) => ({ ...p, i }))
    .filter((p): p is PuntoSerie & { valor: number; i: number } => p.valor !== null);

  if (validos.length === 0) {
    return (
      <p className="py-10 text-center text-xs text-white/35">
        No hay datos de esta métrica en el periodo elegido.
      </p>
    );
  }

  const vals = validos.map((p) => p.valor);

  const min = Math.min(...vals, media ?? Infinity);
  const max = Math.max(...vals, media ?? -Infinity);

  const aire = (max - min) * 0.12 || 1;

  const y = (v: number) =>
    M.arriba + dentroH - ((v - (min - aire)) / (max + aire - (min - aire))) * dentroH;

  const x = (i: number) =>
    M.izquierda + (serie.length === 1 ? dentroW / 2 : (i / (serie.length - 1)) * dentroW);

  /* Curva suave (22/11/2026) con su área en degradado y un brillo tenue. */
  const camino = curvaSuave(validos.map((p) => [x(p.i), y(p.valor)] as [number, number]));
  const suelo = M.arriba + dentroH;
  const areaEvo = `${camino} L ${x(validos[validos.length - 1].i)} ${suelo} L ${x(validos[0].i)} ${suelo} Z`;
  const ultimoEvo = validos[validos.length - 1];
  const gid = `evo${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <div className="min-w-0">
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[520px]"
          role="img"
          aria-labelledby={`${id}-t`}
        >
          <title id={`${id}-t`}>{`Evolución de la métrica: ${validos.map((p) => `${p.etiqueta} ${formatea(p.valor, unidad)}`).join("; ")}`}</title>
          <defs>
            <linearGradient id={`${gid}-area`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={ORO} stopOpacity={0.28} />
              <stop offset="100%" stopColor={ORO} stopOpacity={0} />
            </linearGradient>
            <filter id={`${gid}-brillo`} filterUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
              <feGaussianBlur stdDeviation="2.5" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {media !== null && media !== undefined && (
            <>
              <line
                x1={M.izquierda}
                y1={y(media)}
                x2={M.izquierda + dentroW}
                y2={y(media)}
                stroke={tinta(0.22)}
                strokeWidth={1}
                strokeDasharray="4 4"
              />

              <text
                x={M.izquierda + dentroW}
                y={y(media) - 4}
                textAnchor="end"
                fontSize={10}
                fill={tinta(0.4)}
              >
                media {formatea(media, unidad)}
              </text>
            </>
          )}

          <line
            x1={M.izquierda}
            y1={M.arriba + dentroH}
            x2={M.izquierda + dentroW}
            y2={M.arriba + dentroH}
            stroke={tinta(0.2)}
            strokeWidth={1}
          />

          {[min, max].map((v, i) => (
            <text
              key={i}
              x={M.izquierda - 6}
              y={y(v) + (i === 0 ? 4 : 4)}
              textAnchor="end"
              fontSize={10}
              fill={tinta(0.4)}
            >
              {formatea(v, unidad)}
            </text>
          ))}

          {validos.length > 1 && <path d={areaEvo} fill={`url(#${gid}-area)`} />}
          <path d={camino} fill="none" stroke={ORO} strokeWidth={2.2} strokeLinecap="round" filter={`url(#${gid}-brillo)`} />
          <circle className="punto-vivo" cx={x(ultimoEvo.i)} cy={y(ultimoEvo.valor)} r={4} fill={ORO} />

          {validos.map((p) => (
            <g key={p.i}>
              <circle
                cx={x(p.i)}
                cy={y(p.valor)}
                r={encima === p.i ? 6 : 4}
                fill={ORO}
                stroke="var(--rmcf-surface, #11161C)"
                strokeWidth={2}
                pointerEvents="none"
              />

              {/* El blanco del dedo: un punto de 4 px no se acierta en la
                  tableta, y tocar también enseña el detalle (19/10/2026). */}
              <circle
                cx={x(p.i)}
                cy={y(p.valor)}
                r={12}
                fill="transparent"
                onMouseEnter={() => setEncima(p.i)}
                onMouseLeave={() => setEncima(null)}
                onClick={() => setEncima(p.i)}
              />
            </g>
          ))}

          {/* Sólo se rotulan los extremos: un número en cada punto es ruido. */}
          {serie.map((p, i) =>
            i === 0 || i === serie.length - 1 || serie.length <= 8 ? (
              <text
                key={p.etiqueta + i}
                x={x(i)}
                y={H - 12}
                textAnchor={i === 0 ? "start" : i === serie.length - 1 ? "end" : "middle"}
                fontSize={10}
                fill={tinta(0.4)}
              >
                {p.etiqueta}
              </text>
            ) : null,
          )}
        </svg>
      </div>

      <p className="mt-1 min-h-4 text-[11px] tabular-nums text-white/45">
        {encima !== null && serie[encima]
          ? `${serie[encima].etiqueta} · ${formatea(serie[encima].valor, unidad)}${
              serie[encima].nota ? ` · ${serie[encima].nota}` : ""
            }`
          : media !== null && media !== undefined
            ? "La línea dorada es la métrica; la raya discontinua, su media en el periodo. Pasa el ratón por un punto (o tócalo) para ver el detalle."
            : "Pasa el ratón por un punto (o tócalo) para ver el detalle."}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  «VER COMO» EN LAS TRES PIEZAS COMUNES (06/11/2026)                 */
/* ------------------------------------------------------------------ */
/*
| Toda pantalla que usa estas piezas gana el selector: clásicos y actuales.
| Cada gráfico recuerda la suya (por pantalla y por su sitio en ella), y se
| cambia cuando se quiera, las veces que se quiera.
*/

/** Un id por gráfico: la pantalla y su sitio en el árbol (useId es estable entre recargas). */
function useIdGrafico(tipo: string) {
  const ruta = usePathname();
  return `${tipo}:${ruta}:${useId()}`;
}

const VISTAS_BARRAS = [
  { clave: "barras", nombre: "Barras (clásico)" },
  { clave: "piruleta", nombre: "Piruleta ordenada" },
  { clave: "desviacion", nombre: "Desviación sobre la mediana" },
  { clave: "franja", nombre: "Franja de puntos" },
  { clave: "tabla", nombre: "Tabla con percentil" },
] as const;

export function BarrasEquipos(props: Parameters<typeof BarrasEquiposBase>[0]) {
  const [tipo, setTipo] = useTipoGrafico(useIdGrafico("barras"), "barras", VISTAS_BARRAS.map((v) => v.clave));
  const orden = props.filas
    .filter((f): f is { equipo: string; valor: number } => f.valor !== null)
    .sort((a, b) => (props.mejorAlto === false ? a.valor - b.valor : b.valor - a.valor));
  const comun = { filas: orden, unidad: props.unidad, destacado: props.destacado, comparado: props.comparado };
  return (
    <MarcoGrafico equipos tipos={[...VISTAS_BARRAS]} tipo={tipo} onTipo={(t) => setTipo(t as typeof tipo)}>
      {tipo === "barras" && <BarrasEquiposBase {...props} />}
      {tipo === "piruleta" && <Piruleta {...comun} />}
      {tipo === "desviacion" && <Desviacion {...comun} mejorAlto={props.mejorAlto} />}
      {tipo === "franja" && <Franja {...comun} />}
      {tipo === "tabla" && <TablaEquipos {...comun} mejorAlto={props.mejorAlto} />}
    </MarcoGrafico>
  );
}

const VISTAS_DISPERSION = [
  { clave: "dispersion", nombre: "Dispersión (clásico)" },
  { clave: "elite", nombre: "Mapa de élite (percentiles)" },
  { clave: "pesas", nombre: "Pesas: los dos ejes por equipo" },
  { clave: "ranking", nombre: "Ranking por la suma" },
] as const;

export function Dispersion(props: Parameters<typeof DispersionBase>[0]) {
  const [tipo, setTipo] = useTipoGrafico(useIdGrafico("dispersion"), "dispersion", VISTAS_DISPERSION.map((v) => v.clave));
  const conP = aPercentiles(props.puntos);
  /* Las temporadas del Castilla no llevan mando de escudos: son todas el nuestro. */
  const sonEquipos = (props.cadaPunto ?? "equipo") === "equipo";
  return (
    <MarcoGrafico equipos={sonEquipos} tipos={[...VISTAS_DISPERSION]} tipo={tipo} onTipo={(t) => setTipo(t as typeof tipo)}>
      {tipo === "dispersion" && <DispersionBase {...props} />}
      {tipo === "elite" && (
        <MapaDosEjes
          puntos={conP.map((p) => ({
            id: p.equipo,
            nombre: p.equipo,
            x: p.px,
            y: p.py,
            propio: p.equipo === props.destacado || p.equipo === props.comparado,
            color: p.equipo === props.destacado ? "#C8A96B" : p.equipo === props.comparado ? "#4F8FE8" : undefined,
            detalle: `${props.etiquetaX} ${formatea(p.x, props.unidadX)} · ${props.etiquetaY} ${formatea(p.y, props.unidadY)}`,
          }))}
          ejeX={props.etiquetaX}
          ejeY={props.etiquetaY}
          rotulos={{ ambos: "Altos en las dos", soloX: `Sólo ${props.etiquetaX.toLowerCase()}`, soloY: `Sólo ${props.etiquetaY.toLowerCase()}`, nada: "Bajos en las dos" }}
          mandoEquipos={false}
          sinEscudos={!sonEquipos}
        />
      )}
      {tipo === "pesas" && <Pesas puntos={conP} etiquetaX={props.etiquetaX} etiquetaY={props.etiquetaY} destacado={props.destacado} comparado={props.comparado} equipos={sonEquipos} />}
      {tipo === "ranking" && (
        <ol className="space-y-1 text-[12px]">
          {[...conP].sort((a, b) => b.px + b.py - (a.px + a.py)).map((p, i) => (
            <li key={p.equipo} className="flex items-center gap-2 border-b border-white/10 py-1">
              <span className="w-6 tabular-nums text-white/45">{i + 1}</span>
              {sonEquipos ? (
                <span className="flex min-w-0 flex-1">
                  <EtiquetaEquipo nombre={p.equipo} color={p.equipo === props.destacado ? "#C8A96B" : p.equipo === props.comparado ? "#4F8FE8" : undefined} textoClassName={p.equipo === props.destacado || p.equipo === props.comparado ? "font-semibold" : "text-white/80"} />
                </span>
              ) : (
                <span className={`min-w-0 flex-1 truncate ${p.equipo === props.destacado || p.equipo === props.comparado ? "font-semibold" : "text-white/80"}`} style={{ color: p.equipo === props.destacado ? "#C8A96B" : p.equipo === props.comparado ? "#4F8FE8" : undefined }}>{p.equipo}</span>
              )}
              <span className="tabular-nums text-white/65">{formatea(p.x, props.unidadX)} · {formatea(p.y, props.unidadY)}</span>
              <span className="w-[5.5rem] shrink-0 text-right tabular-nums text-white/50">P{Math.round(p.px)} · P{Math.round(p.py)}</span>
            </li>
          ))}
        </ol>
      )}
    </MarcoGrafico>
  );
}

const VISTAS_EVOLUCION = [
  { clave: "linea", nombre: "Línea (clásico)" },
  { clave: "barras", nombre: "Barras frente a la media" },
  { clave: "movil", nombre: "Media móvil de 3" },
  { clave: "tabla", nombre: "Tabla" },
] as const;

export function Evolucion(props: Parameters<typeof EvolucionBase>[0]) {
  const [tipo, setTipo] = useTipoGrafico(useIdGrafico("evolucion"), "linea", VISTAS_EVOLUCION.map((v) => v.clave));
  return (
    <MarcoGrafico tipos={[...VISTAS_EVOLUCION]} tipo={tipo} onTipo={(t) => setTipo(t as typeof tipo)}>
      {tipo === "linea" && <EvolucionBase {...props} />}
      {tipo === "barras" && <BarrasMedia serie={props.serie} unidad={props.unidad} media={props.media} />}
      {tipo === "movil" && <MediaMovil serie={props.serie} unidad={props.unidad} />}
      {tipo === "tabla" && <TablaSerie serie={props.serie} unidad={props.unidad} />}
    </MarcoGrafico>
  );
}

"use client";

/*
| VISUAL DEL BALÓN PARADO (16/11/2026, petición del analista: «las áreas
| visuales mucho mejor, trasládalo a los análisis de ABP»).
|
| Lo que se abre en «Visual» en ABP ofensivo y defensivo y en saque de banda
| ofensivo y defensivo (el patrón de components/ui/VistaVisual.tsx). Una sola
| pieza para las cuatro: cada pantalla le da sus filas ya filtradas (con su
| desenlace decidido por su propio lector, que no comparten convención de
| resultado: ver la memoria de arquitectura de ABP) y sus categorías.
|
| Láminas, cada una con su conclusión en el título (orden del 16/11/2026,
| ronda 18: el campo primero):
| 1. Dónde: el campograma que ya tiene la pantalla, con su conclusión.
| 2. Acción a acción con su vídeo (si la pantalla la da).
| 3. ¿Es lo de siempre?: este partido frente a la media, en barras con la
|    raya de la media y la franja del rango; mismo juicio que la tabla.
| 4. Cómo acaban: una barra apilada con el reparto de desenlaces.
| 5. Jornada a jornada: una columna apilada por partido, en orden de
|    calendario (pretemporada antes que liga), y si va a mejor o a peor.
| 6. La categoría: el bloque de Opta de la pantalla.
| Lo que no tiene dato no sale.
*/

import { useState, type ReactNode } from "react";

import { Lamina, TituloConclusion } from "@/components/ui/VistaVisual";
import { ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";
import { tinta } from "@/components/data/graficas";
import { formatoPorcentaje, numeroCorto, type MetricaComparada } from "@/components/abp/ComparativaPartido";
import { comparaCronologico } from "@/lib/abp/analisis";
import type { JornadaAbp } from "@/lib/abp/partido";

export type CategoriaVisual = { clave: string; rotulo: string; color: string };

export type FilaVisualAbp = {
  jornada: JornadaAbp;
  /** La clave de su categoría de desenlace. */
  cat: string;
  /** Si cuenta como acierto (o, en lo defensivo, como peligro concedido). */
  exito: boolean;
  /** Dónde (zona de caída, zona de saque) en palabras; vacío si no hay. */
  zona?: string;
  /** El tipo (córner, falta lateral…), para «¿Qué hace más daño?»; vacío si no hay. */
  tipo?: string;
};

export type ExitoVisual = {
  /** «acaba en gol u ocasión» */
  uno: string;
  /** «acaban en gol u ocasión» */
  varios: string;
  /** Más es mejor (ofensivo) o menos es mejor (defensivo). */
  mejorAlto: boolean;
  /** 17/12/2026 (estilo visual común, opcional): el verbo corto del titular de «¿Va a mejor?» en `compacto` («conservamos», «le llegan»). */
  corto?: string;
};

const pc = (n: number, de: number) => (de ? Math.round((n / de) * 100) : 0);
const mayuscula = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

/** La conclusión del campo: dónde se concentra y si ahí nace lo que importa. */
export function tituloDondeAbp(filas: FilaVisualAbp[], unidad: Unidad, exito: ExitoVisual, ambito?: AmbitoMapa, porPeligro = false): string {
  return tituloDondeAbpConPie(filas, unidad, exito, ambito, porPeligro, false).titulo;
}

/**
 * 14/12/2026 (jueces, segunda vuelta): con `unaBase`, el titular lleva una sola
 * base —lo que recibe la zona que manda y la orden— y el desglose del peligro
 * («de las 32 que acaban en gol u ocasión, 17 caen en las zonas y 9 en segundo
 * palo») baja al pie, bajo el titular. Sin `unaBase`, como siempre.
 */
export function tituloDondeAbpConPie(
  filas: FilaVisualAbp[],
  unidad: Unidad,
  exito: ExitoVisual,
  ambito?: AmbitoMapa,
  porPeligro = false,
  unaBase = false,
  /** 17/12/2026 (estilo visual común, 2.ª vuelta, marketing): con `unaBase`, el titular en ≤ 15 palabras («Segundo palo: 22 de 69 envíos (32 %), la de más gol u ocasión → cargarla más»); la base entera, al pie (ⓘ). */
  corto = false,
): { titulo: string; pie?: string } {
  const conZona = filas.filter((f) => f.zona);
  if (conZona.length < 2) return { titulo: "" };
  const porZona = new Map<string, FilaVisualAbp[]>();
  for (const f of conZona) porZona.set(f.zona!, [...(porZona.get(f.zona!) ?? []), f]);
  const orden = [...porZona.entries()].sort((a, b) => b[1].length - a[1].length);
  const [zona, suyas] = orden[0];
  const empateVolumen = Boolean(orden[1] && orden[1][1].length === suyas.length);
  const total = filas.filter((f) => f.exito).length;
  const aqui = suyas.filter((f) => f.exito).length;
  const f = unidad.genero === "f";
  const nace =
    aqui === 0 || total === 0
      ? ""
      : total === 1
        ? `; ahí nace ${f ? "la única" : "el único"} que ${exito.uno}`
        : `; ahí nacen ${aqui} de ${f ? "las" : "los"} ${total} que ${exito.varios}`;
  /* 16/11/2026 (jueces): «6 de 7» sin decir por qué falta una; se dice cuántas no tienen sitio. */
  const sinSitio = filas.length - conZona.length;
  /* 17/11/2026 (ronda 20): con la regla del mapa, «de las 53 que caen en el área (43 fuera de las cuatro zonas)». */
  const deCuantas =
    sinSitio > 0
      ? ambito
        ? `${f ? "las" : "los"} ${conZona.length} que ${ambito.dentro} (${sinSitio} ${ambito.fuera})`
        : `${conZona.length} con sitio (${sinSitio} sin zona de caída)`
      : `${conZona.length} ${unidad.varios}`;
  /*
  | 27/11/2026 (jueces, ronda 9): manda el PELIGRO, no el volumen. Si hay al
  | menos 3 que acaban en gol u ocasión con sitio en el campo y una zona se
  | lleva más de las que le tocan por volumen, el titular es esa zona y acaba
  | en la orden («cargar» en ataque, «reforzar» en defensa). Si no, la frase
  | de siempre (volumen y dónde nace lo que importa).
  */
  const exitosZona = conZona.filter((fila) => fila.exito).length;
  if (porPeligro && exitosZona >= 3) {
    const zonasPorPeligro = [...porZona.entries()]
      .map(([nombre, lista]) => ({ nombre, n: lista.length, k: lista.filter((fila) => fila.exito).length }))
      .sort((a, b) => b.k - a.k || a.n - b.n);
    const lider = zonasPorPeligro[0];
    const empate = zonasPorPeligro[1] && zonasPorPeligro[1].k === lider.k;
    const cuotaPeligro = pc(lider.k, exitosZona);
    const cuotaVolumen = pc(lider.n, conZona.length);
    if (!empate && lider.k >= 2 && cuotaPeligro > cuotaVolumen) {
      /*
      | 27/11/2026 (jueces, ronda 11): una base por frase. Primero el peligro
      | («7 de las 15 … salen de ahí»), luego el volumen («y sólo recibe 18 de
      | las 57 que caen en el área»), y por qué la base del peligro es menor que
      | la de la conclusión (las que caen fuera de las zonas). Con menos de 15,
      | «tendencia» delante y sin orden.
      */
      const fuera = total - exitosZona;
      const tendencia = exitosZona < MUESTRA_HALLAZGO;
      const orden = tendencia ? (exito.mejorAlto ? "vigilar si se confirma" : "vigilarla") : exito.mejorAlto ? "cargarla más" : "reforzar esa zona";
      const dentro = ambito ? `${f ? "las" : "los"} ${conZona.length} que ${ambito.dentro}` : `${conZona.length} ${unidad.varios} con sitio`;
      /* 10/12/2026 (jueces): la suma tiene que cerrar a la vista: de las N con gol u ocasión, cuántas caen en las zonas y cuántas en la que manda. */
      /* 14/12/2026 (jueces, segunda vuelta): una sola base en el titular; el desglose del peligro, al pie. */
      if (unaBase) {
        const nombre = lider.nombre.toLowerCase();
        const pieUnaBase =
          fuera > 0
            ? `De ${f ? "las" : "los"} ${total} que ${exito.varios}, ${exitosZona} caen en las zonas y ${lider.k} de ${f ? "ellas" : "ellos"} en ${nombre} (${fuera === 1 ? (f ? "la restante" : "el restante") : `${f ? "las" : "los"} ${fuera} restantes`}, fuera de las zonas).`
            : `${lider.k} de ${f ? "las" : "los"} ${exitosZona} que ${exito.varios} salen de ${nombre}.`;
        if (corto) {
          return {
            /* 27/12/2026 (jueces, análisis, fútbol y marketing): «22 de 74 (30 %), la de más gol u ocasión» se leía como 22 ocasiones o un 30 % de éxito. Primero el peligro (lider.k de exitosZona) y luego lo que recibe. */
            titulo: `${tendencia ? "Tendencia · " : ""}${mayuscula(nombre)}: ${lider.k} de ${f ? "las" : "los"} ${exitosZona} ${/^acaban en /.test(exito.varios) ? exito.varios.replace(/^acaban en /, "con ") : `que ${exito.varios}`} y recibe ${lider.n} de ${conZona.length} → ${orden}`,
            pie: `${mayuscula(nombre)} recibe ${lider.n} de ${dentro} (${cuotaVolumen} %). ${pieUnaBase}`,
          };
        }
        return {
          titulo: `${tendencia ? "Tendencia · " : ""}${mayuscula(nombre)} recibe ${lider.n} de ${dentro} (${cuotaVolumen} %) y es la zona con más ${/^acaban en /.test(exito.varios) ? exito.varios.replace(/^acaban en /, "") : `acciones que ${exito.varios}`} → ${orden}`,
          pie:
            fuera > 0
              ? `De ${f ? "las" : "los"} ${total} que ${exito.varios}, ${exitosZona} caen en las zonas y ${lider.k} de ${f ? "ellas" : "ellos"} en ${nombre} (${fuera === 1 ? (f ? "la restante" : "el restante") : `${f ? "las" : "los"} ${fuera} restantes`}, fuera de las zonas).`
              : `${lider.k} de ${f ? "las" : "los"} ${exitosZona} que ${exito.varios} salen de ${nombre}.`,
        };
      }
      if (fuera > 0) {
        return { titulo: `${tendencia ? "Tendencia · " : ""}De ${f ? "las" : "los"} ${total} que ${exito.varios}, ${exitosZona} caen en las zonas y ${lider.k} de ${f ? "ellas" : "ellos"} en ${lider.nombre.toLowerCase()} (${fuera === 1 ? (f ? "la restante" : "el restante") : `${f ? "las" : "los"} ${fuera} restantes`}, fuera de las zonas); ${lider.nombre.toLowerCase()} recibe ${lider.n} de ${dentro} (${cuotaVolumen} %) → ${orden}` };
      }
      return { titulo: `${tendencia ? "Tendencia · " : ""}${mayuscula(lider.nombre)}: ${lider.k} de ${f ? "las" : "los"} ${exitosZona} que ${exito.varios} salen de ahí, y recibe ${lider.n} de ${dentro} (${cuotaVolumen} %) → ${orden}` };
    }
  }
  if (empateVolumen) return { titulo: "" };
  return { titulo: `${mayuscula(zona)} concentra ${suyas.length} de ${deCuantas}, el ${pc(suyas.length, conZona.length)} %${nace}` };
}

export type Unidad = { uno: string; varios: string; genero: "f" | "m" };

/** Cómo se dice la base del campo: «caen en el área» / «fuera de las cuatro zonas». */
export type AmbitoMapa = { dentro: string; fuera: string };

/** Por debajo, una cifra es tendencia y no hallazgo (la misma regla que las tarjetas). */
export const MUESTRA_HALLAZGO = 15;

/** Barra apilada al 100 %, con la leyenda y las cifras debajo. */
export function BarraReparto({
  filas,
  categorias,
  rotulosFuera = false,
  compacta = false,
}: {
  filas: FilaVisualAbp[];
  categorias: CategoriaVisual[];
  /** 20/11/2026 (ronda 7, ABP ofensivo): los tramos que no caben en la barra (1 de 94) llevan su rótulo encima. */
  rotulosFuera?: boolean;
  /**
   * 27/11/2026 (jueces, ronda 11, ABP ofensivo): las cifras dentro de la barra
   * (con el nombre donde cabe) y, debajo, sólo una línea de colores: la lista
   * de cuatro filas repetía lo de la barra y empujaba la conclusión.
   */
  compacta?: boolean;
}) {
  const total = filas.length;
  const tramos = categorias.map((c) => ({ ...c, n: filas.filter((f) => f.cat === c.clave).length })).filter((c) => c.n > 0);
  const pequenos = rotulosFuera
    ? tramos.flatMap((t, i) => {
        const inicio = tramos.slice(0, i).reduce((a, x) => a + x.n / total, 0);
        /* 14/12/2026 (jueces, tercera vuelta, análisis): en la compacta, el tramo que sólo enseña su cifra («10») también lleva su nombre encima («Remate sin ocasión · 10 de 123 (8 %)»). */
        return t.n / total < (compacta ? 0.1 : 0.035) ? [{ ...t, centro: (inicio + t.n / total / 2) * 100 }] : [];
      })
    : [];
  return (
    <div className="min-w-0">
      {pequenos.length ? (
        /* Cada rótulo en su propia línea: dos tramos pequeños cercanos se pisaban. */
        <div className="relative mb-1" style={{ height: `${pequenos.length}rem` }} aria-hidden>
          {pequenos.map((t, i) => (
            <span
              key={t.clave}
              className="absolute flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold tabular-nums text-white/85"
              style={{ bottom: `${(pequenos.length - 1 - i)}rem`, ...(t.centro < 50 ? { left: `max(0px, calc(${t.centro}% - 4px))` } : { right: `max(0px, calc(${100 - t.centro}% - 4px))` }) }}
            >
              <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: t.color }} />
              {/* 27/11/2026 (jueces, ronda 11): con su % y, si son 3 o menos, «tendencia», como en la tarjeta de goles. */}
              {/* 11/12/2026 (jueces, semana3): con su base («1 de 117»); en la versión compacta la leyenda de abajo ya no lo repite. */}
              {t.rotulo} · {t.n} de {total} ({pc(t.n, total)} %){t.n <= 3 ? " · tendencia" : ""} ↓
            </span>
          ))}
        </div>
      ) : null}
      <div className={`flex ${compacta ? "h-10" : "h-9"} w-full overflow-hidden rounded-lg`} role="img" aria-label={tramos.map((t) => `${t.rotulo}: ${t.n}`).join(", ")}>
        {tramos.map((t) => {
          const cuota = t.n / total;
          return (
            <div
              key={t.clave}
              className={`flex h-full min-w-0 items-center justify-center overflow-hidden px-1 font-bold tabular-nums ${compacta ? "text-[12px]" : "text-[11px]"}`}
              style={{ width: `${cuota * 100}%`, background: t.color, color: t.color.startsWith("#") ? "#0B0F14" : "rgb(var(--rmcf-ink-rgb))" }}
              title={`${t.rotulo}: ${t.n} de ${total}`}
            >
              {compacta && cuota >= 0.2 ? (
                <span className="min-w-0 whitespace-nowrap">
                  {/* El nombre sólo donde cabe (en el ordenador); en el móvil y la tableta lo da la línea de colores. */}
                  {/* 27/12/2026 (jueces, fútbol y marketing): «Le llega a último tercio, ocasión o gol · 61» se cortaba a 1440 px; el nombre, sólo si el tramo es ancho o el rótulo corto. */}
                  {cuota >= 0.3 || t.rotulo.length <= 14 ? <span className="hidden lg:inline">{t.rotulo} · </span> : null}
                  {t.n} ({pc(t.n, total)} %)
                </span>
              ) : compacta && cuota >= 0.1 ? (
                `${t.n} · ${pc(t.n, total)} %`
              ) : cuota >= 0.035 ? (
                t.n
              ) : (
                ""
              )}
            </div>
          );
        })}
      </div>
      {compacta ? (
        <p className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/70">
          {tramos.map((t) => (
            <span key={t.clave} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: t.color }} aria-hidden />
              {t.rotulo}
              {/* 28/11/2026 (jueces, estilo): los tramos que en la barra no llevan su % (los pequeños: «7», «gol 1 %»), con la cifra en la leyenda. */}
              {t.n / total < 0.1 && !pequenos.some((x) => x.clave === t.clave) ? <span className="tabular-nums text-white/55">· {t.n} ({pc(t.n, total)} %)</span> : null}
            </span>
          ))}
        </p>
      ) : (
      <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1.5 text-[12px] sm:grid-cols-2">
        {tramos.map((t) => (
          <li key={t.clave} className="flex min-w-0 items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: t.color }} aria-hidden />
            <span className="min-w-0 flex-1 truncate text-white/75">{t.rotulo}</span>
            <span className="shrink-0 tabular-nums text-white/90">
              {t.n} <span className="text-white/50">· {pc(t.n, total)} %</span>
            </span>
          </li>
        ))}
      </ul>
      )}
    </div>
  );
}

type Partido = { jornada: JornadaAbp; filas: FilaVisualAbp[] };

/** Una columna apilada por partido, en orden de calendario. */
function ColumnasJornada({
  partidos,
  categorias,
  exito,
  marca,
  enPorcentaje = false,
  compacto = false,
}: {
  partidos: Partido[];
  categorias: CategoriaVisual[];
  exito: ExitoVisual;
  marca?: string | null;
  /** 17/12/2026 (estilo visual común): la nota de lectura al ⓘ y, en el móvil, sólo los 8 últimos partidos. */
  compacto?: boolean;
  /**
   * 28/11/2026 (jueces de estilo, saque de banda): todas las columnas a la
   * misma altura (100 % del partido) y la raya en la media del % de éxito, para
   * que el gráfico mida lo mismo que el titular. Sólo vale si las categorías de
   * éxito van primero (abajo en la pila). Opcional: sin él, como siempre.
   */
  enPorcentaje?: boolean;
}) {
  const tope = enPorcentaje ? 1 : Math.max(...partidos.map((p) => p.filas.length), 1);
  /* 17/11/2026 (jueces, ronda 20): la media por partido, como raya de referencia. */
  const mediaN = enPorcentaje ? null : partidos.length >= 3 ? partidos.reduce((a, p) => a + p.filas.length, 0) / partidos.length : null;
  const totalFilas = partidos.reduce((a, p) => a + p.filas.length, 0);
  const totalExitos = partidos.reduce((a, p) => a + p.filas.filter((f) => f.exito).length, 0);
  const mediaPc = enPorcentaje && totalFilas && partidos.length >= 3 ? (totalExitos / totalFilas) * 100 : null;
  /* 17/12/2026 (estilo visual común, marketing): en el móvil, los 8 últimos; la serie entera, desde sm. */
  const fueraMovil = (i: number) => (compacto && partidos.length > 8 && i < partidos.length - 8 ? "hidden sm:flex" : "flex");
  const anchoMin = compacto ? undefined : partidos.length * 26;
  const nota = (
    <>
      Encima de cada columna, «a/b»: las que {exito.varios} (a) de las del partido (b). Orden de calendario.
      {mediaPc !== null ? ` Cada columna es el 100 % del partido; abajo, las que ${exito.varios}. Raya discontinua: la media, ${mediaPc.toLocaleString("es-ES", { maximumFractionDigits: 1 })} % (${totalExitos} de ${totalFilas}).` : ""}
      {mediaN !== null ? ` Raya discontinua: la media de acciones por partido, ${mediaN.toLocaleString("es-ES", { maximumFractionDigits: 1 })} (la altura de cada columna es su número de acciones).` : ""}
      {marca && partidos.some((p) => p.jornada.clave === marca) ? " En oro, el último partido." : ""}
      {compacto && partidos.length > 8 ? " En el móvil, los 8 últimos partidos." : ""}
    </>
  );
  return (
    <div className="min-w-0 overflow-x-auto">
      <div className="relative flex h-44 items-end gap-1.5" style={{ minWidth: anchoMin }}>
        {mediaN !== null ? (
          <span
            className="pointer-events-none absolute inset-x-0 border-t border-dashed"
            style={{ bottom: `${(mediaN / tope) * 100 * 0.88}%`, borderColor: "rgb(var(--rmcf-ink-rgb) / .45)" }}
            aria-hidden
          />
        ) : null}
        {mediaPc !== null ? (
          <span
            className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed"
            style={{ bottom: `${mediaPc * 0.88}%`, borderColor: "rgb(var(--rmcf-ink-rgb) / .6)" }}
            aria-hidden
          />
        ) : null}
        {partidos.map((p, i) => {
          const n = p.filas.length;
          const exitos = p.filas.filter((f) => f.exito).length;
          const marcada = marca === p.jornada.clave;
          return (
            <div key={p.jornada.clave} className={`${fueraMovil(i)} h-full min-w-0 flex-1 flex-col items-center justify-end`} title={`${p.jornada.etiqueta}: ${n} · ${exitos} de ${n}`}>
              <span className={`mb-1 text-[11px] tabular-nums ${marcada ? "font-bold" : "text-white/60"}`} style={marcada ? { color: "var(--rmcf-gold-ink)" } : undefined}>
                {`${exitos}/${n}`}
              </span>
              <div
                className="flex w-full max-w-[34px] flex-col-reverse overflow-hidden rounded-t-[4px]"
                style={{ height: enPorcentaje ? "88%" : `${(n / tope) * 100}%`, outline: marcada ? "2px solid #C8A96B" : undefined, outlineOffset: 1 }}
              >
                {categorias.map((c) => {
                  const k = p.filas.filter((f) => f.cat === c.clave).length;
                  return k ? <div key={c.clave} style={{ height: `${(k / n) * 100}%`, background: c.color }} /> : null;
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1.5" style={{ minWidth: anchoMin }}>
        {partidos.map((p, i) => (
          <span
            key={p.jornada.clave}
            className={`${compacto && partidos.length > 8 && i < partidos.length - 8 ? "hidden sm:block" : ""} min-w-0 flex-1 truncate text-center text-[11px] ${marca === p.jornada.clave ? "font-bold" : "text-white/55"}`}
            style={marca === p.jornada.clave ? { color: "var(--rmcf-gold-ink)" } : undefined}
          >
            {p.jornada.corto}
          </span>
        ))}
      </div>
      {compacto ? (
        <p className="mt-2 flex items-center gap-1 text-[11px] text-white/50">
          Cómo se lee
          <InfoTip etiqueta="Cómo se lee: partido a partido">{nota}</InfoTip>
        </p>
      ) : (
        <p className="mt-2 text-[12px] leading-snug text-white/60">{nota}</p>
      )}
    </div>
  );
}

/**
 * 17/12/2026 (estilo visual común, jueces de la 2.ª vuelta): con `corto`, una
 * línea con el verbo de la pantalla («Últimos 3: conservamos 54 % (37 de 68);
 * antes, 69 % → sin cambio claro») y la variación habitual (±N) en `base`, para
 * el ⓘ. Sin `corto`, la frase de siempre. Las cuentas son las mismas.
 */
function tendenciaConBase(partidos: Partido[], unidad: Unidad, exito: ExitoVisual, corto: boolean): { titulo: string; base?: string } {
  if (partidos.length < 2) return { titulo: "" };
  const tasa = (ps: Partido[]) => {
    const fs = ps.flatMap((p) => p.filas);
    return { n: fs.length, k: fs.filter((f) => f.exito).length };
  };
  if (partidos.length >= 4) {
    const ultimos = partidos.slice(-3);
    const antes = partidos.slice(0, -3);
    const u = tasa(ultimos);
    const a = tasa(antes);
    if (!u.n || !a.n) return { titulo: "" };
    const pu = pc(u.k, u.n);
    const pa = pc(a.k, a.n);
    const dif = pu - pa;
    /*
    | 17/11/2026 (jueces, ronda 20): ¿supera la variación habitual? Se compara
    | con la desviación de partido a partido de antes; si no la pasa, se dice
    | «tendencia, dentro de lo habitual».
    */
    /*
    | 27/12/2026 (jueces, fútbol): la vara era la variación de UN partido suelto
    | aplicada a tres juntos, y callaba una caída de 14 puntos con 78 saques
    | mientras otra de 14 con 28 acciones salía «va a peor». Ahora se comparan
    | las dos proporciones con sus muestras (lo que puede variar por azar con
    | esos tamaños, al 95 %), con la misma regla en las cuatro pantallas.
    */
    const comun = (u.k + a.k) / (u.n + a.n);
    const margenAzar = 196 * Math.sqrt(comun * (1 - comun) * (1 / u.n + 1 / a.n));
    const desviacion = Math.round(margenAzar);
    const sentido = (dif > 0) === exito.mejorAlto ? "a mejor" : "a peor";
    const dentroDeLoHabitual = Math.abs(dif) >= 5 && Math.abs(dif) < margenAzar;
    const base = `Últimos 3 partidos: ${u.k} de ${u.n} (${pu} %); los ${antes.length} anteriores: ${a.k} de ${a.n} (${pa} %).${desviacion ? ` Con esas muestras, una diferencia de menos de ±${desviacion} puntos puede ser azar: no es un cambio claro.` : ""}`;
    if (corto) {
      const juicioCorto = Math.abs(dif) < 5 ? "se mantiene" : dentroDeLoHabitual ? "sin cambio claro" : `va ${sentido}`;
      return { titulo: `Últimos 3: ${exito.corto ? `${exito.corto} ` : ""}${pu} % (${u.k} de ${u.n}); antes, ${pa} % → ${juicioCorto}`, base };
    }
    const juicio =
      Math.abs(dif) < 5
        ? "se mantiene"
        : dentroDeLoHabitual
          ? /* 10/12/2026 (jueces): «tendencia a peor, dentro de lo que varía» decía a la vez que empeora y que no. */
            `sin cambio claro: ${pu} % frente a ${pa} %, dentro de lo que puede ser azar con esas muestras (±${desviacion} puntos)`
          : `va ${sentido}`;
    return { titulo: `En los 3 últimos partidos, ${pu} % ${exito.varios} (${u.k} de ${u.n}); antes, ${pa} % (${a.k} de ${a.n}): ${juicio}`, base };
  }
  const mejor = [...partidos]
    .filter((p) => p.filas.length)
    .sort((x, y) => (exito.mejorAlto ? 1 : -1) * (pc(y.filas.filter((f) => f.exito).length, y.filas.length) - pc(x.filas.filter((f) => f.exito).length, x.filas.length)))[0];
  if (!mejor) return { titulo: "" };
  const k = mejor.filas.filter((f) => f.exito).length;
  return { titulo: `${partidos.length} partidos; el mejor, ${mejor.jornada.etiqueta}: ${k} de ${mejor.filas.length} ${unidad.varios} ${k === 1 ? exito.uno : exito.varios}` };
}

/**
 * Los tipos con su lista, del que más tiene al que menos. 17/11/2026 (jueces,
 * ronda 20): los que sólo tienen 1 o 2 acciones van juntos en «otras», al final.
 */
function gruposPorTipo(filas: FilaVisualAbp[]): [string, FilaVisualAbp[]][] {
  const grupos = new Map<string, FilaVisualAbp[]>();
  for (const f of filas) if (f.tipo) grupos.set(f.tipo, [...(grupos.get(f.tipo) ?? []), f]);
  const orden = [...grupos.entries()].sort((a, b) => b[1].length - a[1].length);
  const sueltos = orden.filter(([, fs]) => fs.length <= 2);
  if (sueltos.length < 2) return orden;
  return [...orden.filter(([, fs]) => fs.length > 2), [`otras (${sueltos.length} tipos)`, sueltos.flatMap(([, fs]) => fs)]];
}

/** Una barra apilada por tipo, del que más tiene al que menos, y cuál rinde (o duele) más. */
/* 20/11/2026 (jueces, ronda 8): por debajo de 10 acciones, la fila va atenuada: poca muestra para leerla sola. */
const MUESTRA_FILA_TIPO = 10;

function PorTipo({ filas, categorias }: { filas: FilaVisualAbp[]; categorias: CategoriaVisual[] }) {
  const orden = gruposPorTipo(filas);
  const tope = Math.max(...orden.map(([, fs]) => fs.length), 1);
  const hayPocas = orden.some(([, fs]) => fs.length < MUESTRA_FILA_TIPO);
  return (
    <>
    <ul className="min-w-0 space-y-2">
      {orden.map(([tipo, fs]) => {
        const k = fs.filter((f) => f.exito).length;
        const pocas = fs.length < MUESTRA_FILA_TIPO;
        return (
          <li key={tipo} className={`min-w-0 ${pocas ? "opacity-50" : ""}`} title={pocas ? `Sólo ${fs.length} ${fs.length === 1 ? "acción" : "acciones"}: poca muestra` : undefined}>
            <div className="flex min-w-0 items-baseline justify-between gap-2 text-[12px]">
              <span className="min-w-0 truncate text-white/80">{mayuscula(tipo)}</span>
              <span className="shrink-0 tabular-nums text-white/60">
                {k}/{fs.length}
              </span>
            </div>
            <div className="mt-1 flex h-3 overflow-hidden rounded-[3px]" style={{ width: `${Math.max(6, (fs.length / tope) * 100)}%` }}>
              {categorias.map((c) => {
                const n = fs.filter((f) => f.cat === c.clave).length;
                return n ? <div key={c.clave} style={{ width: `${(n / fs.length) * 100}%`, background: c.color }} title={`${c.rotulo}: ${n}`} /> : null;
              })}
            </div>
          </li>
        );
      })}
    </ul>
    {hayPocas ? (
      <p className="mt-2 text-[12px] text-white/60">Atenuados, los tipos con menos de {MUESTRA_FILA_TIPO} acciones: poca muestra para sacar conclusiones.</p>
    ) : null}
    </>
  );
}

/*
| 17/11/2026 (jueces, ronda 20): el titular no puede elegir un tipo con menos
| de 15 acciones («falta indirecta en zona 4, 3 de 3»): sólo se elige entre los
| que tienen muestra; si ninguno la tiene, se dice «tendencia».
*/
function tituloTipo(filas: FilaVisualAbp[], exito: ExitoVisual, frenteAlResto = false): string {
  const grupos = gruposPorTipo(filas).filter(([t]) => !t.startsWith("otras ("));
  if (grupos.length < 2) return "";
  const tasa = (fs: FilaVisualAbp[]) => fs.filter((f) => f.exito).length / fs.length;
  const conMuestra = grupos.filter(([, fs]) => fs.length >= MUESTRA_HALLAZGO);
  /*
  | 27/11/2026 (jueces, ronda 10, ABP): si sólo un tipo tiene muestra, «lo que
  | más rinde» no compara nada: ese tipo frente al resto, como la conclusión.
  | Sólo en las pantallas que lo piden (frenteAlResto).
  */
  if (frenteAlResto && conMuestra.length === 1) {
    const [tipo, fs] = conMuestra[0];
    const resto = filas.filter((f) => f.tipo && !fs.includes(f));
    if (resto.length) {
      const k = fs.filter((f) => f.exito).length;
      const kR = resto.filter((f) => f.exito).length;
      const p = pc(k, fs.length);
      const pR = pc(kR, resto.length);
      const lado = p === pR ? "igual que" : p > pR ? "por encima del" : "por debajo del";
      return `${mayuscula(tipo.toLowerCase())}, el único tipo con muestra: ${k} de ${fs.length} (${p} %) ${exito.varios}, ${lado} ${pR} % del resto (${kR} de ${resto.length}${resto.length < MUESTRA_HALLAZGO ? ", tendencia" : ""})`;
    }
  }
  const elegido = [...conMuestra].sort((a, b) => tasa(b[1]) - tasa(a[1]))[0];
  const que = exito.mejorAlto ? "Lo que más rinde" : "Lo que más peligro da";
  if (elegido && tasa(elegido[1]) > 0) {
    const [tipo, fs] = elegido;
    const k = fs.filter((f) => f.exito).length;
    return `${que}: ${tipo.toLowerCase()}, ${k} de ${fs.length} ${k === 1 ? exito.uno : exito.varios} (${pc(k, fs.length)} %)`;
  }
  const mayor = grupos[0];
  const kM = mayor[1].filter((f) => f.exito).length;
  const conTres = grupos.filter(([, fs]) => fs.length >= 3).sort((a, b) => tasa(b[1]) - tasa(a[1]))[0];
  if (!elegido && conTres && tasa(conTres[1]) > 0) {
    const k = conTres[1].filter((f) => f.exito).length;
    return `Tendencia, pocas acciones por tipo: ${conTres[0].toLowerCase()}, ${k} de ${conTres[1].length} ${k === 1 ? exito.uno : exito.varios}`;
  }
  return `Lo más repetido: ${mayor[0].toLowerCase()}, ${mayor[1].length} de ${filas.filter((f) => f.tipo).length} (${kM} ${kM === 1 ? exito.uno : exito.varios})`;
}


/* ------------------------------------------------------------------ */
/*  Este partido frente a la media, en barras (16/11/2026, jueces)     */
/* ------------------------------------------------------------------ */

export type ComparativaVisualDatos = {
  /** «Jornada 11 · Hércules». */
  partido: string;
  /** «la media de las 10 jornadas anteriores». */
  rotuloMedia: string;
  metricas: MetricaComparada[];
  /** Desde cuántas acciones una fila se juzga (la misma regla que la tabla de «Detalle»). */
  muestraMinima: number;
  /** 17/11/2026 (ronda 20): la fila clave, que va la primera y destacada; con ella, el resto se pliega. */
  destacada?: string;
  /** 20/11/2026 (jueces, ronda 4): filas que van siempre a la vista, aunque no se juzguen mejor o peor. */
  aLaVista?: string[];
  /** 14/12/2026 (análisis): en qué se cuenta la muestra mínima («saques»); sin ella, la unidad de la fila citada. */
  unidadMuestra?: string;
};

type FilaComparada = { m: MetricaComparada; d: number; juicio: "mejor" | "peor" | "igual" | "tendencia" | null };

/** El mismo juicio que la tabla: «igual» a menos de 2 puntos o del 5 %; con base corta, tendencia. */
function juzgaFila(m: MetricaComparada, muestraMinima: number): FilaComparada | null {
  if (m.actual === null || m.media === null) return null;
  const pct = (m.formato ?? numeroCorto) === formatoPorcentaje;
  const d = m.actual - m.media;
  const juzga = m.mejorAlto === true || m.mejorAlto === false;
  if (!juzga) return { m, d, juicio: null };
  const corta = m.tendencia || (m.de !== undefined && m.de < muestraMinima);
  const margen = pct ? 2 : Math.max(0.05, Math.abs(m.media) * 0.05);
  if (Math.abs(d) < margen) return { m, d, juicio: "igual" };
  if (corta) return { m, d, juicio: "tendencia" };
  return { m, d, juicio: (d > 0) === m.mejorAlto ? "mejor" : "peor" };
}

const lista = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/*
| 14/12/2026 (fútbol): el titular no puede citar una fila escondida en «N cifras
| más». Entre las tendencias, primero las que van a la vista (la destacada y
| las de `aLaVista`); si no hay ninguna, la que cita se saca a la vista
| (ver `ComparativaBarras`, prop `siempre`).
*/
/** 17/12/2026 (estilo visual común, análisis): en `compacto`, una fila con base de menos de 5 («1 de 2 llegadas») no es la principal. */
const BASE_MINIMA_PRINCIPAL = 5;
const baseMinima = (f: FilaComparada) => f.m.de === undefined || f.m.de >= BASE_MINIMA_PRINCIPAL;

function filaTendenciaCitada(filas: FilaComparada[], datos: ComparativaVisualDatos, compacto = false): FilaComparada | null {
  if (filas.some((f) => f.juicio === "mejor" || f.juicio === "peor")) return null;
  const todas = filas.filter((f) => f.juicio === "tendencia");
  const tendencias = compacto && todas.some(baseMinima) ? todas.filter(baseMinima) : todas;
  if (!tendencias.length) return null;
  const peso = (f: FilaComparada) => Math.abs(f.d) / Math.max(0.5, Math.abs(f.m.media ?? 0));
  const visibles = new Set([datos.destacada, ...(datos.aLaVista ?? [])].filter(Boolean));
  const vistas = tendencias.filter((f) => visibles.has(f.m.clave));
  return [...(vistas.length ? vistas : tendencias)].sort((a, b) => peso(b) - peso(a))[0];
}

function tituloComparativa(filas: FilaComparada[], datos: ComparativaVisualDatos, compacto = false): string {
  const nombre = (f: FilaComparada) => f.m.nombre.charAt(0).toLowerCase() + f.m.nombre.slice(1);
  const mejores = filas.filter((f) => f.juicio === "mejor").map(nombre);
  const peores = filas.filter((f) => f.juicio === "peor").map(nombre);
  if (mejores.length || peores.length) {
    /*
    | 27/12/2026 (jueces, marketing): en `compacto`, el titular empieza por el
    | partido y la cifra («Huesca: recuperamos 14 de 27 saques (media 35,3 %)»)
    | y no por «Mejor que de costumbre en…» en tres líneas sin una cifra.
    */
    if (compacto) {
      const juzgadas = filas.filter((f) => f.juicio === "mejor" || f.juicio === "peor");
      const peso = (f: FilaComparada) => Math.abs(f.d) / Math.max(0.5, Math.abs(f.m.media ?? 0));
      const una = juzgadas.find((f) => f.m.clave === datos.destacada) ?? [...juzgadas].sort((a, b) => peso(b) - peso(a))[0];
      const fmt = una.m.formato ?? numeroCorto;
      const rival = datos.partido.includes(" · ") ? datos.partido.split(" · ").slice(1).join(" · ") : datos.partido;
      const base = una.m.n !== undefined && una.m.de !== undefined ? ` (${una.m.n} de ${una.m.de}${una.m.unidad ? ` ${una.m.unidad}` : ""})` : "";
      const otras = juzgadas.length - 1;
      return `${rival}: ${nombre(una)} ${fmt(una.m.actual ?? 0)}${base}, media ${fmt(una.m.media ?? 0)} → ${una.juicio} que de costumbre${otras > 0 ? ` (y ${otras} ${otras === 1 ? "cifra" : "cifras"} más)` : ""}`;
    }
    return [mejores.length ? `Mejor que de costumbre en ${lista(mejores)}` : "", peores.length ? `${mejores.length ? "peor" : "Peor que de costumbre"} en ${lista(peores)}` : ""]
      .filter(Boolean)
      .join("; ");
  }
  const mayor = filaTendenciaCitada(filas, datos, compacto);
  if (mayor) {
    const fmt = mayor.m.formato ?? numeroCorto;
    const pct = fmt === formatoPorcentaje;
    /* 11/12/2026 (jueces, semana3): el umbral, dicho: «tendencia» con 21 saques se leía como un error frente al 15 de ABP. */
    /* 14/12/2026 (fútbol y análisis): con la unidad de su base. Un recuento no es «3 (3 de 6)»: «3 de 6 robos, frente a 1,1 de media por partido». */
    const cifra = pct
      ? `${fmt(mayor.m.actual ?? 0)}${mayor.m.n !== undefined && mayor.m.de !== undefined ? ` (${mayor.m.n} de ${mayor.m.de})` : ""} frente a ${fmt(mayor.m.media ?? 0)} de media`
      : `${mayor.m.n !== undefined && mayor.m.de !== undefined ? `${mayor.m.n} de ${mayor.m.de}${mayor.m.unidad ? ` ${mayor.m.unidad}` : ""}` : fmt(mayor.m.actual ?? 0)}, frente a ${fmt(mayor.m.media ?? 0)} de media por partido`;
    /* 17/12/2026 (estilo visual común, jueces): el titular empieza por la cifra; «tendencia» (con menos de N) va en una Pastilla gris al lado. */
    return `${mayor.m.nombre}: ${cifra}`;
  }
  return filas.some((f) => f.juicio === "igual") ? `En la línea de ${datos.rotuloMedia}` : "";
}

const COLOR_JUICIO: Record<string, string> = { mejor: "var(--rmcf-dif-mejor)", peor: "var(--rmcf-dif-peor)" };
/** 17/12/2026 (estilo visual común): el juicio en Pastilla (punto de color, texto en tinta). */
const ESTADO_JUICIO: Record<string, string> = { mejor: ESTADO.bien, peor: ESTADO.mal, igual: ESTADO.neutro, tendencia: ESTADO.neutro };
const ORO_PUNTO = "#C8A96B";

/*
| 17/11/2026 (jueces, ronda 20): «seis filas con el mismo peso». Con una fila
| clave, va la primera y en grande; a la vista, además, las que se juzgan
| mejor o peor; el resto, a un toque.
*/
function ComparativaBarras({ filas, destacada, siempre = [], compacto = false }: { filas: FilaComparada[]; destacada?: string; siempre?: string[]; compacto?: boolean }) {
  const [todas, setTodas] = useState(false);
  const clave = destacada ? filas.find((f) => f.m.clave === destacada) : undefined;
  const ordenadas = clave ? [clave, ...filas.filter((f) => f !== clave)] : filas;
  /* 17/12/2026 (estilo visual común): en `compacto`, una fila con base de menos de 5 se queda en «N cifras más» aunque vaya en `siempre`. */
  const aLaVista = clave ? ordenadas.filter((f, i) => i === 0 || f.juicio === "mejor" || f.juicio === "peor" || (siempre.includes(f.m.clave) && (!compacto || baseMinima(f)))) : ordenadas;
  const vistas = todas || aLaVista.length >= ordenadas.length - 1 ? ordenadas : aLaVista;
  const ocultas = ordenadas.length - vistas.length;
  /* 17/12/2026 (jueces): con todo en tendencia, la Pastilla va una vez en el titular, no en cada fila. */
  const soloTendencias = filas.every((f) => f.juicio !== "mejor" && f.juicio !== "peor");
  return (
    <>
    <ul className="min-w-0 space-y-3.5">
      {vistas.map(({ m, juicio }) => {
        const esClave = clave?.m.clave === m.clave;
        const fmt = m.formato ?? numeroCorto;
        const pct = fmt === formatoPorcentaje;
        const actual = m.actual ?? 0;
        const media = m.media ?? 0;
        const tope = Math.max(actual, media, m.rango?.[1] ?? 0, pct ? 10 : 1) * 1.08;
        const x = (v: number) => Math.max(0, Math.min(100, (v / tope) * 100));
        const color = juicio && COLOR_JUICIO[juicio] ? COLOR_JUICIO[juicio] : ORO_PUNTO;
        const rango = m.rango && m.rango[0] !== m.rango[1] && !(pct && m.rango[0] <= 0 && m.rango[1] >= 100) ? m.rango : null;
        /* 17/11/2026 (ronda 20): con su unidad, que cambia de fila a fila («0 de 3 llegadas a último tercio»). */
        /* 27/11/2026 (ronda 11): con «n de de», la base ya va junto al valor; aquí sólo la de «de N acciones». */
        const base = m.de !== undefined && m.n === undefined ? `de ${m.de} ${m.unidad ?? "acciones"}` : "";
        const pie = [rango ? `${pct ? "" : "por partido · "}antes, de ${fmt(rango[0])} a ${fmt(rango[1])}` : "", base ? `este partido, ${base}` : ""].filter(Boolean).join(" · ");
        return (
          <li key={m.clave} title={compacto && pie ? pie : undefined} className={`min-w-0 ${esClave ? "rounded-xl px-3 py-2.5" : ""}`} style={esClave ? { background: "rgb(var(--rmcf-ink-rgb) / .045)" } : undefined}>
            <div className={`flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 ${esClave ? "text-[14px] font-semibold" : "text-[12px]"}`}>
              <span className="min-w-0 text-white/85">
                {m.nombre}
                {/* 17/12/2026 (estilo visual común, 2.ª vuelta): en `compacto`, sólo la flecha (el texto, en su `title`). */}
                {m.mejorAlto === true ? (
                  <span className="text-white/50" title="Más es mejor">{compacto ? " ▲" : " · ▲ más es mejor"}</span>
                ) : m.mejorAlto === false ? (
                  <span className="text-white/50" title="Menos es mejor">{compacto ? " ▼" : " · ▼ menos es mejor"}</span>
                ) : null}
              </span>
              <span className="min-w-0 tabular-nums">
                {/* 14/12/2026 (jueces, tercera vuelta): una tendencia no lleva color de veredicto: cifra en tinta y punto hueco gris. */}
                {/* 17/12/2026 (estilo visual común): la cifra en tinta y en mono; el color va en el punto de la tira y en la Pastilla. */}
                <span className="font-mono text-[13px] font-bold text-white">{fmt(actual)}</span>
                {/* 27/11/2026 (jueces, ronda 11): la base del partido, en la misma línea que el valor («18,2 % (4 de 22)»). */}
                {m.de !== undefined && m.n !== undefined ? (
                  <span className="text-white/60">
                    {" "}
                    ({m.n} de {m.de}
                    {m.unidad ? ` ${m.unidad}` : ""})
                  </span>
                ) : null}
                <span className="text-white/60"> · media <span className="font-mono">{fmt(media)}</span></span>
                {juicio && !(juicio === "tendencia" && soloTendencias) ? (
                  <span className="ml-1.5 inline-block align-middle">
                    <Pastilla color={ESTADO_JUICIO[juicio] ?? ESTADO.neutro}>{juicio}</Pastilla>
                  </span>
                ) : null}
              </span>
            </div>
            <div
              className="relative mt-1.5 h-3 rounded-full"
              style={{ background: "rgb(var(--rmcf-ink-rgb) / .07)" }}
              role="img"
              aria-label={`${m.nombre}: ${fmt(actual)}; media ${fmt(media)}${rango ? `; antes, de ${fmt(rango[0])} a ${fmt(rango[1])}` : ""}`}
            >
              {rango ? (
                <span
                  className="absolute inset-y-0 rounded-full"
                  style={{ left: `${x(rango[0])}%`, width: `${Math.max(1, x(rango[1]) - x(rango[0]))}%`, background: "rgb(var(--rmcf-ink-rgb) / .15)" }}
                />
              ) : null}
              <span className="absolute -bottom-1 -top-1 w-[2px] rounded-full" style={{ left: `${x(media)}%`, background: "rgb(var(--rmcf-ink-rgb) / .7)" }} />
              <span
                className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                style={{ left: `${x(actual)}%`, background: juicio === "tendencia" ? "transparent" : color, borderColor: juicio === "tendencia" ? "rgb(var(--rmcf-ink-rgb) / .55)" : color }}
              />
            </div>
            {pie && !compacto ? <p className="mt-1 text-[12px] text-white/60">{pie}</p> : null}
          </li>
        );
      })}
    </ul>
    {ocultas > 0 || todas ? (
      <button
        type="button"
        onClick={() => setTodas((t) => !t)}
        aria-expanded={todas}
        className="mt-3 inline-flex min-h-9 items-center rounded-full border border-white/10 px-3 py-1 text-[12px] font-semibold text-white/75 hover:bg-white/[0.05]"
      >
        {todas ? "Menos" : `${ocultas === 1 ? "Una cifra más" : `${ocultas} cifras más`}`}
      </button>
    ) : null}
    </>
  );
}

function LeyendaComparativa({ muestraMinima, unidad }: { muestraMinima: number; unidad?: string }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/60">
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: ORO_PUNTO }} aria-hidden /> este partido
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-3 w-[2px]" style={{ background: "rgb(var(--rmcf-ink-rgb) / .7)" }} aria-hidden /> la media
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="inline-block h-2.5 w-5 rounded-full" style={{ background: "rgb(var(--rmcf-ink-rgb) / .15)" }} aria-hidden /> del partido más bajo al más alto
      </span>
      {/* 17/12/2026 (estilo visual común): la regla de la tendencia, al ⓘ. */}
      <InfoTip etiqueta="Cómo se lee: ¿Es lo de siempre?">
        Cada fila: este partido (punto) frente a la media de los anteriores (raya) y la franja del partido más bajo al más alto. Círculo hueco: tendencia, menos de {muestraMinima} {unidad ?? "acciones"} en el partido. «▲ más es mejor» / «▼ menos es mejor» dice el sentido de cada cifra.
      </InfoTip>
    </div>
  );
}

export function VisualAbp({
  filas,
  categorias,
  unidad,
  exito,
  fuente,
  mapa,
  liga,
  ligaPregunta = "¿Y frente a la categoría?",
  frente,
  comparativa,
  acciones,
  marca,
  repartoArriba = false,
  tipoFrenteAlResto = false,
  tendenciaEnUnaLinea = false,
  tendenciaEnPorcentaje = false,
  accionesConComparativa = false,
  compacto = false,
}: {
  filas: FilaVisualAbp[];
  categorias: CategoriaVisual[];
  unidad: Unidad;
  exito: ExitoVisual;
  fuente: string;
  /** El campograma de la pantalla (si lo hay) con su pregunta. */
  /** `porPeligro` (27/11/2026): el titular del campo lo manda la zona de más peligro, no la de más volumen. */
  /** `titulo` (11/12/2026): un titular ya hecho por la pantalla (p. ej. envíos cruzados con ocupación); manda sobre el calculado. */
  /** `unaBase` y `pie` (14/12/2026): una sola base en el titular y el desglose debajo, en letra pequeña. */
  /** `sinTitular` (14/12/2026, tercera vuelta, saque de banda): el campo ya lleva su título; arriba sólo la pregunta y la fuente (el titular repetía la conclusión). */
  mapa?: { pregunta: string; nodo: ReactNode; ambito?: AmbitoMapa; porPeligro?: boolean; titulo?: string; pie?: string; unaBase?: boolean; sinTitular?: boolean; pieDebajo?: boolean } | null;
  /** El bloque de la categoría (Opta). */
  liga?: ReactNode;
  ligaPregunta?: string;
  /** 22/11/2026: el Castilla frente al rival o rivales que se elijan (components/analisis/FrenteAlRival.tsx). */
  frente?: ReactNode;
  /** Este partido frente a la media de los anteriores (la tabla de «Detalle», en barras). */
  comparativa?: ComparativaVisualDatos | null;
  /** La lista de acciones con su vídeo, bajo el campo. */
  acciones?: { titulo: string; nodo: ReactNode } | null;
  /** 17/11/2026 (ronda 19): la jornada que se marca en oro sobre la temporada. */
  marca?: string | null;
  /** «¿Cómo acaban?» ya va en la conclusión de arriba: aquí no se repite. */
  repartoArriba?: boolean;
  /** 27/11/2026 (ronda 10): con un solo tipo con muestra, «¿Qué hace más daño?» lo compara con el resto. */
  tipoFrenteAlResto?: boolean;
  /** 27/11/2026 (ronda 11, ABP ofensivo): «¿Va a mejor?» sin las columnas (la pantalla ya pinta el partido a partido arriba). */
  tendenciaEnUnaLinea?: boolean;
  /** 28/11/2026 (jueces de estilo, saque de banda): las columnas de «¿Va a mejor?» en % del partido, con la raya en la media. */
  tendenciaEnPorcentaje?: boolean;
  /** 14/12/2026 (jueces, segunda vuelta, ABP ofensivo): «El último partido» y «¿Es lo de siempre?» en una sola tarjeta (repetían «2 de 6 con remate»). Opcional. */
  accionesConComparativa?: boolean;
  /**
   * 17/12/2026 (estilo visual común, 2.ª vuelta de ABP y banda; opcional, sin él
   * todo sigue igual): las fuentes y notas de cada lámina al ⓘ, «¿Va a mejor?» en
   * una línea con el verbo de `exito.corto` y los 8 últimos partidos en el móvil, y
   * en «¿Es lo de siempre?» las filas con base de menos de 5 a «N cifras más».
   */
  compacto?: boolean;
}) {
  if (!filas.length) return null;

  const total = filas.length;
  const k = filas.filter((f) => f.exito).length;
  const tituloReparto = `De ${total} ${total === 1 ? unidad.uno : unidad.varios}, ${k} (${pc(k, total)} %) ${k === 1 ? exito.uno : exito.varios}`;

  const porJornada = new Map<string, Partido>();
  for (const f of filas) {
    const p = porJornada.get(f.jornada.clave) ?? { jornada: f.jornada, filas: [] };
    p.filas.push(f);
    porJornada.set(f.jornada.clave, p);
  }
  const partidos = [...porJornada.values()].filter((p) => p.jornada.clave).sort((a, b) => comparaCronologico(a.jornada, b.jornada));
  const tendencia = tendenciaConBase(partidos, unidad, exito, compacto);
  const tituloJornadas = tendencia.titulo;
  const dondeCalculado = mapa ? tituloDondeAbpConPie(filas, unidad, exito, mapa.ambito, mapa.porPeligro, mapa.unaBase, compacto) : null;
  const tituloMapa = mapa ? mapa.titulo || dondeCalculado?.titulo || "" : "";
  const pieMapa = mapa ? (mapa.titulo ? mapa.pie : dondeCalculado?.pie) : undefined;
  const tituloTipos = tituloTipo(filas, exito, tipoFrenteAlResto);

  const filasComparadas = comparativa
    ? comparativa.metricas.map((m) => juzgaFila(m, comparativa.muestraMinima)).filter((f): f is FilaComparada => f !== null)
    : [];
  const tituloComparada = comparativa && filasComparadas.length ? tituloComparativa(filasComparadas, comparativa, compacto) : "";
  const citada = comparativa ? filaTendenciaCitada(filasComparadas, comparativa, compacto) : null;
  const comparadaTendencia = Boolean(citada);
  /* 17/12/2026 (estilo visual común): en `compacto`, la pregunta con su ⓘ (la fuente) y el titular; sin la línea de fuente a la vista. */
  const cabecera = (pregunta: string, f: string | undefined, children: ReactNode, extra?: ReactNode) =>
    compacto ? (
      <header className="mb-3 min-w-0">
        <div className="flex items-center gap-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{pregunta}</p>
          {f || extra ? (
            <InfoTip etiqueta={`Fuente: ${pregunta}`}>
              {f}
              {extra ? <span className="mt-1.5 block">{extra}</span> : null}
            </InfoTip>
          ) : null}
        </div>
        <h3 className="mt-0.5 text-base font-bold leading-snug text-white sm:text-lg">{children}</h3>
      </header>
    ) : (
      <TituloConclusion pregunta={pregunta} fuente={f}>
        {children}
      </TituloConclusion>
    );

  /*
  | 16/11/2026 (jueces, ronda 18): el campo va el primero —«dónde cae no puede
  | quedar escondido»—, con la lista de acciones y su vídeo justo debajo, y
  | luego este partido frente a la media en barras con el rango.
  */
  return (
    <div className="mt-5 min-w-0 space-y-4">
      {mapa ? (
        <Lamina>
          {mapa.sinTitular ? (
            <header className="mb-2 min-w-0">
              {compacto ? (
                /* 27/12/2026 (jueces, análisis): un solo ⓘ en la lámina: la fuente va en el del mapa (el campo la recibe por su cuenta). */
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{mapa.pregunta}</p>
              ) : (
                <>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{mapa.pregunta}</p>
                  <p className="mt-0.5 text-[11px] text-white/45">{fuente}</p>
                </>
              )}
            </header>
          ) : (
            cabecera(mapa.pregunta, fuente, tituloMapa || `${total} ${total === 1 ? unidad.uno : unidad.varios} en el campo`, compacto ? pieMapa : undefined)
          )}
          {/* 14/12/2026 (tercera vuelta): `pieDebajo`, la base en una sola línea bajo el mapa. */}
          {/* 17/12/2026 (estilo visual común, jueces): la base del titular, al ⓘ («Base y detalle»), no un párrafo a la vista. */}
          {pieMapa && !mapa.sinTitular && !compacto ? (
            <p className="-mt-2 mb-3 flex items-center gap-1 text-[12px] text-white/55">
              Base y detalle
              <InfoTip etiqueta={`Base: ${mapa.pregunta}`}>{pieMapa}</InfoTip>
            </p>
          ) : null}
          {mapa.nodo}
        </Lamina>
      ) : null}
      {acciones && accionesConComparativa && comparativa && tituloComparada ? (
        <Lamina>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{acciones.titulo}</p>
          {acciones.nodo}
          <div className="mt-5 border-t border-white/10 pt-4">
            {cabecera(
              "¿Es lo de siempre?",
              `${comparativa.partido} · frente a ${comparativa.rotuloMedia}`,
              <>
                {tituloComparada}
                {comparadaTendencia ? (
                  <span className="ml-2 inline-block align-middle">
                    <Pastilla color={ESTADO.neutro} titulo={`Con menos de ${comparativa.muestraMinima} ${comparativa.unidadMuestra ?? "acciones"} en el partido, sólo tendencia`}>
                      tendencia
                    </Pastilla>
                  </span>
                ) : null}
              </>,
            )}
            <ComparativaBarras
              filas={filasComparadas}
              destacada={comparativa.destacada}
              siempre={[...(comparativa.aLaVista ?? []), citada?.m.clave ?? ""].filter(Boolean)}
              compacto={compacto}
            />
            <LeyendaComparativa muestraMinima={comparativa.muestraMinima} unidad={comparativa.metricas.find((m) => m.unidad)?.unidad} />
          </div>
        </Lamina>
      ) : null}
      {acciones && !(accionesConComparativa && comparativa && tituloComparada) ? (
        <Lamina>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{acciones.titulo}</p>
          {acciones.nodo}
        </Lamina>
      ) : null}
      {comparativa && tituloComparada && !(accionesConComparativa && acciones) ? (
        <Lamina>
          {cabecera(
            "¿Es lo de siempre?",
            `${comparativa.partido} · frente a ${comparativa.rotuloMedia}`,
            <>
              {tituloComparada}
              {comparadaTendencia ? (
                <span className="ml-2 inline-block align-middle">
                  <Pastilla color={ESTADO.neutro} titulo={`Con menos de ${comparativa.muestraMinima} ${comparativa.unidadMuestra ?? "acciones"} en el partido, sólo tendencia`}>
                    tendencia
                  </Pastilla>
                </span>
              ) : null}
            </>,
          )}
          <ComparativaBarras
            filas={filasComparadas}
            destacada={comparativa.destacada}
            siempre={[...(comparativa.aLaVista ?? []), citada?.m.clave ?? ""].filter(Boolean)}
              compacto={compacto}
          />
          <LeyendaComparativa muestraMinima={comparativa.muestraMinima} unidad={comparativa.metricas.find((m) => m.unidad)?.unidad} />
        </Lamina>
      ) : null}
      {frente}
      <div className={`grid min-w-0 gap-4 ${repartoArriba ? "" : "xl:grid-cols-2"}`}>
        {repartoArriba ? null : (
          <Lamina>
            {cabecera("¿Cómo acaban?", fuente, tituloReparto)}
            <BarraReparto filas={filas} categorias={categorias} />
          </Lamina>
        )}
        {tituloJornadas ? (
          <Lamina>
            {cabecera("¿Va a mejor?", `${partidos.length} partidos con estos filtros`, tituloJornadas, compacto ? tendencia.base : undefined)}
            {/* 27/11/2026 (jueces, ronda 11): con el gráfico de partido a partido ya arriba, aquí sólo la tendencia en una línea. */}
            {tendenciaEnUnaLinea ? null : <ColumnasJornada partidos={partidos} categorias={categorias} exito={exito} marca={marca} enPorcentaje={tendenciaEnPorcentaje} compacto={compacto} />}
          </Lamina>
        ) : null}
      </div>
      {tituloTipos ? (
        <Lamina>
          {cabecera("¿Qué hace más daño?", `A la derecha, las que ${exito.varios} sobre el total de cada tipo`, tituloTipos)}
          <PorTipo filas={filas} categorias={categorias} />
        </Lamina>
      ) : null}
      {liga ? (
        <Lamina>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">{ligaPregunta}</p>
          {liga}
        </Lamina>
      ) : null}
    </div>
  );
}

/** Colores comunes de los desenlaces (fondos de barra: valen en los dos temas). */
export const COLOR_DESENLACE = {
  oro: "#C8A96B",
  mejor: "#1B9E77",
  peor: "#D95F02",
  peorSuave: "#D95F0299",
  remate: tinta(0.45),
  nada: tinta(0.18),
};

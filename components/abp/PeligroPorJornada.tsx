"use client";

/*
| GOL U OCASIÓN, PARTIDO A PARTIDO (28/11/2026, jueces de estilo).
| Vivía dentro de app/setpieces/page.tsx; se saca aquí para que ABP defensivo
| tenga el mismo gráfico (con «menos es mejor»). Una columna por partido con
| el % que acaba en gol u ocasión, «a» sobre «b» siempre a la vista, raya
| mínima para el 0, gris con menos de 10 acciones y el último partido en oro.
*/

import { comparaCronologico } from "@/lib/abp/analisis";
import { COLOR_DESENLACE, type FilaVisualAbp } from "@/components/abp/VisualAbp";
import { InfoTip } from "@/components/ui/kit";

/** 27/11/2026 (jueces, ronda 10): por debajo, la columna de un partido se pinta en gris, como tendencia. */
const MUESTRA_COLUMNA = 10;

export function PeligroPorJornada({
  filas,
  marca,
  todas = [],
  defensivo = false,
}: {
  filas: FilaVisualAbp[];
  marca: string | null;
  todas?: FilaVisualAbp["jornada"][];
  /** 28/11/2026 (jueces, estilo): la versión de ABP defensivo. «exito» es gol u ocasión DEL RIVAL: columnas en naranja y «menos es mejor». */
  defensivo?: boolean;
}) {
  const colorColumna = defensivo ? COLOR_DESENLACE.peor : COLOR_DESENLACE.mejor;
  const porJornada = new Map<string, { jornada: FilaVisualAbp["jornada"]; n: number; k: number }>();
  const competiciones = new Set(filas.map((f) => f.jornada.competicion));
  for (const j of todas) {
    if (j.clave && competiciones.has(j.competicion)) porJornada.set(j.clave, { jornada: j, n: 0, k: 0 });
  }
  for (const f of filas) {
    if (!f.jornada.clave) continue;
    const g = porJornada.get(f.jornada.clave) ?? { jornada: f.jornada, n: 0, k: 0 };
    g.n += 1;
    if (f.exito) g.k += 1;
    porJornada.set(f.jornada.clave, g);
  }
  const partidos = [...porJornada.values()].sort((x, y) => comparaCronologico(x.jornada, y.jornada));
  const conAcciones = partidos.filter((p) => p.n > 0);
  if (conAcciones.length < 3) return null;
  const totalN = partidos.reduce((t, p) => t + p.n, 0);
  const totalK = partidos.reduce((t, p) => t + p.k, 0);
  const media = totalN ? (totalK / totalN) * 100 : 0;
  const tope = Math.max(media, ...conAcciones.map((p) => (p.k / p.n) * 100), 1);
  const alto = (v: number) => `${(v / tope) * 100}%`;
  /* 27/11/2026 (jueces, ronda 9): un decimal, como la conclusión (26,6 %, no 27 % en la raya). */
  const pcTxt = (v: number) => `${(Math.round(v * 10) / 10).toLocaleString("es-ES", { maximumFractionDigits: 1 })} %`;
  return (
    <figure className="mt-3 min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-3 sm:px-4">
      {/* 17/12/2026 (estilo visual común, jueces): cabecera del kit (versalitas mono + ⓘ con cómo se lee), «menos es mejor» en Pastilla y la media en mono. */}
      <figcaption className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{defensivo ? "Gol u ocasión del rival, partido a partido" : "Gol u ocasión, partido a partido"}</span>
          <InfoTip etiqueta="Cómo se lee: gol u ocasión, partido a partido">
            Encima de cada columna, «a» sobre «b»: las que acaban en gol u ocasión{defensivo ? " del rival" : ""} (a) de las del partido (b); un 0 es la raya baja. Raya discontinua: la media. Con menos de {MUESTRA_COLUMNA} acciones, el % no basta para juzgar (un 4/4 o un 0/2): columna gris, tendencia. La tendencia de los 3 últimos, en «¿Va a mejor?».
            {partidos.length > 8 ? " En el móvil, a la vista los 8 últimos." : ""}
            {/* 17/12/2026 (estilo visual común, 2.ª vuelta): «menos es mejor» una sola vez en la pantalla (en «¿Cómo acaban?»); aquí, al ⓘ. */}
            {defensivo ? " Aquí, menos es mejor." : ""}
          </InfoTip>
        </span>
        <span className="text-[12px] text-white/70">
          media <span className="font-mono tabular-nums">{pcTxt(media)}</span> <span className="font-mono tabular-nums text-white/50">({totalK}/{totalN})</span>
        </span>
      </figcaption>
      <div className="min-w-0 overflow-x-auto">
        <div
          className="relative mt-2 flex h-28 items-end gap-1 px-1.5 sm:min-w-[var(--ancho-columnas)]"
          /* 27/11/2026 (jueces, ronda 10): a 390 px se cortaba en J10 y la J13 en oro no se veía; 20 px por columna caben las 13.
             01/12/2026 (S23): en el móvil, sólo los 8 últimos, a todo el ancho y con «a/b» en una línea. */
          style={{ ["--ancho-columnas" as string]: `${conAcciones.length * 20 + (partidos.length - conAcciones.length) * 8}px` }}
          role="img"
          aria-label={`Gol u ocasión por partido: ${partidos.map((p) => (p.n ? `${p.jornada.corto} ${p.k} de ${p.n}` : `${p.jornada.corto} sin acciones`)).join(", ")}; media ${pcTxt(media)} (${totalK} de ${totalN})`}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 border-t border-dashed"
            style={{ bottom: `calc(${alto(media)} * 0.8)`, borderColor: "rgb(var(--rmcf-ink-rgb) / .5)" }}
          />
          {partidos.map((p, i) => {
            const v = p.n ? (p.k / p.n) * 100 : 0;
            const marcada = marca === p.jornada.clave;
            /* 27/11/2026 (jueces, ronda 10): con menos de 10 acciones el % es tendencia: en gris, no igual que J01–J05. */
            const corta = p.n > 0 && p.n < MUESTRA_COLUMNA;
            return (
              <div
                key={p.jornada.clave}
                /* 10/12/2026 (jueces): un partido sin acciones con estos filtros ya no ocupa una columna vacía que se leía «sin datos»: queda como una muesca estrecha. */
                className={`flex h-full min-w-0 flex-col items-center justify-end ${p.n ? "flex-1" : "w-2 flex-none"} ${i < partidos.length - 8 ? "max-sm:hidden" : ""}`}
                title={p.n ? `${p.jornada.etiqueta}: ${p.k} de ${p.n} (${pcTxt(v)})${corta ? " · tendencia, pocas acciones" : ""}` : `${p.jornada.etiqueta}: sin acciones con estos filtros`}
              >
                {/* 28/11/2026 (jueces, estilo): «a/b» SIEMPRE a la vista, en dos pisos (a encima de b) para que quepa en 20 px sin pisarse; antes las columnas cortas salían sin rótulo y J06–J12 se leían como «sin datos». */}
                {/* 11/12/2026 (jueces, semana3): en el móvil la raya de la media cruzaba el «2/12» de J09 y el «1/10» de J15; el rótulo va por encima de la raya, con fondo. */}
                <span
                  className={`relative z-[1] mb-0.5 flex flex-col items-center whitespace-nowrap rounded-sm px-0.5 text-[11px] leading-[1.05] tabular-nums ${marcada ? "font-bold" : corta ? "text-white/50" : "text-white/75"}`}
                  style={{ background: p.n ? "var(--rmcf-surface)" : undefined, ...(marcada ? { color: "var(--rmcf-gold-ink)" } : {}) }}
                >
                  {!p.n ? null : (
                    <>
                      <span className="sm:hidden">{p.k}/{p.n}</span>
                      <span className="hidden flex-col items-center sm:flex">
                        <span>{p.k}</span>
                        <span className="border-t px-[1px] text-[11px]" style={{ borderColor: "currentColor" }}>{p.n}</span>
                      </span>
                    </>
                  )}
                </span>
                <div
                  className="w-full max-w-[28px] rounded-t-[3px]"
                  style={{
                    /* 28/11/2026 (jueces, estilo): el 0 % lleva una raya mínima de 3 px, visible en día y en noche. */
                    height: v > 0 ? `calc(${alto(v)} * 0.8)` : p.n ? "3px" : "2px",
                    background: v > 0 ? (marcada ? COLOR_DESENLACE.oro : corta ? "rgb(var(--rmcf-ink-rgb) / .3)" : colorColumna) : p.n ? (marcada ? COLOR_DESENLACE.oro : "rgb(var(--rmcf-ink-rgb) / .45)") : "transparent",
                    borderTop: p.n ? undefined : "1px dashed rgb(var(--rmcf-ink-rgb) / .3)",
                    outline: marcada ? "2px solid var(--rmcf-gold-ink)" : undefined,
                    outlineOffset: 1,
                  }}
                />
              </div>
            );
          })}
        </div>
        <div className="mt-1 flex gap-1 px-1.5 sm:min-w-[var(--ancho-columnas)]" style={{ ["--ancho-columnas" as string]: `${conAcciones.length * 20 + (partidos.length - conAcciones.length) * 8}px` }} aria-hidden>
          {partidos.map((p, i) => (
            <span
              key={p.jornada.clave}
              /* 30/11/2026 (jueces): en el móvil J01–J14 se pisaban; ahí sólo la primera, cada cinco, la última y la marcada (en la columna, el título dice cuál es). */
              className={`min-w-0 whitespace-nowrap text-center text-[11px] tabular-nums ${p.n ? "flex-1" : "w-2 flex-none overflow-hidden text-transparent"} ${marca === p.jornada.clave ? "font-bold" : "text-white/55"} ${
                i < partidos.length - 8 ? "max-sm:hidden" : ""
              }`}
              style={marca === p.jornada.clave ? { color: "var(--rmcf-gold-ink)" } : undefined}
            >
              {p.jornada.corto}
            </span>
          ))}
        </div>
      </div>
      {/* 10/12/2026 (jueces): la leyenda, en una fila de claves de color (cada una en su línea si no cabe), sin «·» sueltos; la explicación, debajo. */}
      <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[12px] leading-snug text-white/70">
        <li className="inline-flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-sm" style={{ background: colorColumna }} aria-hidden />{MUESTRA_COLUMNA} acciones o más</li>
        {conAcciones.some((p) => p.n < MUESTRA_COLUMNA) ? (
          <li className="inline-flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-sm" style={{ background: "rgb(var(--rmcf-ink-rgb) / .3)" }} aria-hidden />gris: menos de {MUESTRA_COLUMNA}, tendencia</li>
        ) : null}
        {marca && partidos.some((p) => p.jornada.clave === marca) ? (
          <li className="inline-flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-sm" style={{ background: COLOR_DESENLACE.oro }} aria-hidden />dorado: el último partido</li>
        ) : null}
      </ul>
    </figure>
  );
}

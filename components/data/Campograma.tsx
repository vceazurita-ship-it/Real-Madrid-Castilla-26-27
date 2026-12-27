"use client";

import { useId, useState } from "react";

import { formatea } from "@/lib/data-analisis/metricas";
import { MEJOR, ORO, PEOR, tinta } from "@/components/data/graficas";
import type { ValorFicha } from "@/lib/data-analisis/campograma";

/**
 * Un campo con las cifras puestas donde ocurren.
 *
 * El dibujo es el mismo en los dos lados de la pareja —el partido y la media—
 * para que la comparación sea **la misma ficha en el mismo sitio**: el ojo va
 * de una a otra sin buscar. Por eso las posiciones las manda el catálogo y no
 * el valor: una ficha nunca se mueve de sitio.
 *
 * El color de cada ficha sólo aparece en el lado del partido, y sólo dice una
 * cosa: si esa cifra quedó por encima o por debajo de nuestra media, con el
 * sentido de la métrica ya puesto. El lado de la media va en dorado plano,
 * porque es la referencia y no se juzga a sí misma.
 *
 * 07/12/2026 (jueces, 2.ª ronda): en el móvil (menos de 640 px) el campo se
 * pinta EN VERTICAL, atacando hacia arriba como «Posesión por zonas», y cabe
 * entero al ancho: antes había que deslizar y se quedaban fuera el xG y los
 * toques en el área. Vale en todos sus usos (Wyscout y Opta, partido y media).
 * En vertical, si dos chapas se pisan, se separan de lado lo justo.
 */

/** Medidas de un campo real, en la proporción de siempre: horizontal (escritorio) y vertical (móvil). */
const M = 14;
const LARGO = 680;
const ANCHO = 440;

type Punto = [number, number];

/** De las coordenadas de la ficha (x hacia la portería rival, y de arriba abajo del que ataca) al lienzo. */
function proyector(vertical: boolean): (x: number, y: number) => Punto {
  if (!vertical) return (x, y) => [M + (x / 100) * (LARGO - M * 2), M + (y / 100) * (ANCHO - M * 2)];
  /* Atacando hacia arriba: su izquierda (arriba en horizontal) queda a la izquierda. */
  return (x, y) => [M + (y / 100) * (ANCHO - M * 2), M + ((100 - x) / 100) * (LARGO - M * 2)];
}

/** Un rectángulo del campo (en coordenadas de ficha) en el lienzo. */
function caja(p: (x: number, y: number) => Punto, x0: number, y0: number, x1: number, y1: number) {
  const [ax, ay] = p(x0, y0);
  const [bx, by] = p(x1, y1);
  return { x: Math.min(ax, bx), y: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
}

export function Campograma({
  fichas,
  lado,
  titulo,
  subtitulo,
  conMedia = false,
}: {
  fichas: ValorFicha[];
  /** `partido` pinta el valor del partido y colorea; `media`, la referencia. */
  lado: "partido" | "media";
  titulo: string;
  subtitulo: string;
  /**
   * 07/12/2026 (jueces, 2.ª ronda): en el lado del partido, «media x» bajo
   * cada cifra (el campo de Opta, que no lleva al lado el campo de la media).
   */
  conMedia?: boolean;
}) {
  const id = useId();

  const [encima, setEncima] = useState<string | null>(null);

  return (
    <div className="min-w-0">
      {/* 07/12/2026: el título ahora es más largo («Castilla vs Real Jaén · 06/12/2026 (Wyscout)»): en el móvil, el subtítulo pasa de línea en vez de desaparecer. */}
      <div className="mb-2 flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="min-w-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">
          {titulo}
        </p>

        <p className="min-w-0 truncate text-[11px] text-white/55">{subtitulo}</p>
      </div>

      {/* Escritorio y tableta: horizontal, atacando hacia la derecha. Móvil: vertical, atacando hacia arriba. */}
      <div className="hidden sm:block">
        <Dibujo fichas={fichas} lado={lado} titulo={titulo} conMedia={conMedia} vertical={false} id={`${id}-h`} encima={encima} setEncima={setEncima} />
      </div>
      <div className="mx-auto max-w-[440px] sm:hidden">
        <Dibujo fichas={fichas} lado={lado} titulo={titulo} conMedia={conMedia} vertical id={`${id}-v`} encima={encima} setEncima={setEncima} />
      </div>

      {/* Lo que explica la ficha sobre la que está el ratón. */}
      <p className="mt-2 min-h-[32px] text-[11.5px] leading-relaxed text-white/45">
        {encima
          ? fichas.find((f) => f.ficha.rotulo === encima)?.ficha.nota
          : "Pasa el ratón por una cifra (o tócala) para ver qué mide."}
      </p>
    </div>
  );
}

function Dibujo({
  fichas,
  lado,
  titulo,
  conMedia,
  vertical,
  id,
  encima,
  setEncima,
}: {
  fichas: ValorFicha[];
  lado: "partido" | "media";
  titulo: string;
  conMedia: boolean;
  vertical: boolean;
  id: string;
  encima: string | null;
  setEncima: (rotulo: string | null) => void;
}) {
  const W = vertical ? ANCHO : LARGO;
  const H = vertical ? LARGO : ANCHO;
  const p = proyector(vertical);

  const cesped = "rgb(var(--rmcf-ink-rgb) / .05)";
  const linea = "rgb(var(--rmcf-ink-rgb) / .16)";

  const conLineaMedia = conMedia && lado === "partido";

  /* Cada chapa: dónde va, su texto y su ancho. */
  const chapas = fichas
    .map((f) => {
      const valor = lado === "partido" ? f.partido : f.media;
      if (valor === null) return null;
      const texto = formatea(valor, f.unidad);
      /* La chapa se ensancha con la cifra: un «12,4 %» no cabe en lo que cabe un «7». */
      const ancho = Math.max(52, texto.length * 9 + 22);
      const [x, y] = p(f.ficha.x, f.ficha.y);
      return { f, texto, ancho, x, y };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  /*
  | En vertical, lo que en horizontal estaba una encima de otra queda una al
  | lado de otra y las chapas, más anchas que altas, pueden pisarse: se
  | separan de lado (sólo lo justo y sin salir del campo). Es una cuenta fija,
  | la misma en cada pintada.
  */
  if (vertical) {
    const alto = conLineaMedia ? 74 : 62;
    for (let vuelta = 0; vuelta < 24; vuelta++) {
      let movido = false;
      for (let i = 0; i < chapas.length; i++)
        for (let j = i + 1; j < chapas.length; j++) {
          const a = chapas[i];
          const b = chapas[j];
          const hueco = (a.ancho + b.ancho) / 2 + 6 - Math.abs(a.x - b.x);
          if (hueco <= 0 || Math.abs(a.y - b.y) >= alto) continue;
          const signo = a.x <= b.x ? -1 : 1;
          a.x += (signo * hueco) / 2;
          b.x -= (signo * hueco) / 2;
          movido = true;
        }
      for (const c of chapas) c.x = Math.min(W - M - c.ancho / 2, Math.max(M + c.ancho / 2, c.x));
      if (!movido) break;
    }
  }

  const [cx, cy] = p(50, 50);
  const [m0x, m0y] = p(50, 0);
  const [m1x, m1y] = p(50, 100);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label={`${titulo}: ${fichas.map((f) => `${f.ficha.rotulo} ${formatea(lado === "partido" ? f.partido : f.media, f.unidad)}`).join(", ")}`}
    >
      {/* ----------------------- EL CAMPO ----------------------- */}
      <rect x={M} y={M} width={W - M * 2} height={H - M * 2} rx={8} fill={cesped} stroke={linea} strokeWidth={1.5} />

      {/* Medio campo y círculo central. */}
      <line x1={m0x} y1={m0y} x2={m1x} y2={m1y} stroke={linea} strokeWidth={1.5} />
      <circle cx={cx} cy={cy} r={(ANCHO - M * 2) * 0.13} fill="none" stroke={linea} strokeWidth={1.5} />

      {/* Las dos áreas y las dos áreas pequeñas. */}
      {[0, 1].map((fondo) => {
        const area = fondo === 0 ? caja(p, 0, 24, 16, 76) : caja(p, 84, 24, 100, 76);
        const chica = fondo === 0 ? caja(p, 0, 38, 6, 62) : caja(p, 94, 38, 100, 62);
        return (
          <g key={fondo}>
            <rect {...area} fill="none" stroke={linea} strokeWidth={1.5} />
            <rect {...chica} fill="none" stroke={linea} strokeWidth={1.5} />
          </g>
        );
      })}

      {/* Los tercios, muy tenues: son la referencia de dónde pasa todo. */}
      {[100 / 3, 200 / 3].map((t) => {
        const [ax, ay] = p(t, 0);
        const [bx, by] = p(t, 100);
        return <line key={t} x1={ax} y1={ay} x2={bx} y2={by} stroke={linea} strokeWidth={1} strokeDasharray="4 6" opacity={0.6} />;
      })}

      {/* La dirección del ataque, una vez y discreta. */}
      <g opacity={0.5}>
        {vertical ? (
          <>
            <line x1={W - M + 0.5} y1={H / 2 + 26} x2={W - M + 0.5} y2={H / 2 - 26} stroke={ORO} strokeWidth={1.5} />
            <path d={`M ${W - M + 0.5} ${H / 2 - 26} l -3 6 l 6 0 z`} fill={ORO} />
          </>
        ) : (
          <>
            <line x1={W / 2 - 26} y1={H - M + 0.5} x2={W / 2 + 26} y2={H - M + 0.5} stroke={ORO} strokeWidth={1.5} />
            <path d={`M ${W / 2 + 26} ${H - M + 0.5} l -6 -3 l 0 6 z`} fill={ORO} />
          </>
        )}
      </g>

      {/* ---------------------- LAS FICHAS ---------------------- */}
      {chapas.map(({ f, texto, ancho, x, y }) => {
        const clave = `${id}-${f.ficha.rotulo}`;

        const color =
          lado === "media" || f.diferencia === null || f.mejorAlto === null
            ? ORO
            : f.diferencia >= 0
              ? MEJOR
              : PEOR;

        /* 07/12/2026 (jueces): con poca base en el tramo, la diferencia se atenúa y dice «tendencia». */
        const tenue = lado === "partido" && Boolean(f.tendencia);

        const resaltada = encima === f.ficha.rotulo;

        return (
          <g
            key={clave}
            onMouseEnter={() => setEncima(f.ficha.rotulo)}
            onMouseLeave={() => setEncima(null)}
            /* En la tableta no hay ratón: tocar la chapa enseña su nota. */
            onClick={() => setEncima(f.ficha.rotulo)}
            style={{ cursor: "default" }}
          >
            {/* El 2 px de aire contra el césped, para que la chapa se despegue del fondo aunque caiga encima de una línea. */}
            <rect x={x - ancho / 2 - 2} y={y - 17} width={ancho + 4} height={34} rx={10} fill="var(--rmcf-surface, #11161C)" />

            <rect
              x={x - ancho / 2}
              y={y - 15}
              width={ancho}
              height={30}
              rx={8}
              /* 19/10/2026: `${color}22` sólo vale con un hex. Con el oro
                 (`var(--rmcf-gold-ink)`, el de las métricas de estilo) salía
                 «var(...)22», un color inválido, y la chapa se rellenaba de
                 negro: en modo día, cifra oscura sobre negro. */
              fill={lado === "partido" ? `color-mix(in srgb, ${color} 13%, transparent)` : "rgb(var(--rmcf-ink-rgb) / .06)"}
              stroke={color}
              strokeWidth={resaltada ? 2 : 1.2}
              strokeDasharray={tenue ? "4 3" : undefined}
              opacity={resaltada ? 1 : tenue ? 0.55 : 0.92}
            />

            <text x={x} y={y + 5} textAnchor="middle" fontSize={14} fontWeight={600} fill={color} style={{ fontVariantNumeric: "tabular-nums" }}>
              {texto}
            </text>

            {/* El rótulo, debajo y pequeño: la cifra manda. */}
            {/* 27/12/2026 (jueces, marketing): rótulo, media y cambio a 11 como mínimo (eran 9,5-10). */}
            <text x={x} y={y + 28} textAnchor="middle" fontSize={11} fill={tinta(resaltada ? 0.8 : 0.6)}>
              {f.ficha.rotulo}
            </text>

            {/* 07/12/2026 (2.ª ronda): la media con la que se compara, a la vista. */}
            {conLineaMedia && f.media !== null && (
              <text x={x} y={y + 41} textAnchor="middle" fontSize={11} fill={tinta(0.6)} style={{ fontVariantNumeric: "tabular-nums" }}>
                media {formatea(f.media, f.unidad)}
              </text>
            )}

            {/*
              En el lado del partido, cuánto cambia respecto a la referencia.

              El número va **tal cual** —13 remates en contra sobre 8,33 son un
              +56 %— y el color dice si eso es bueno o malo. Antes iba con el
              sentido de la métrica puesto y ese mismo caso salía «−56 %» justo
              al lado de las dos cifras que lo desmentían.
            */}
            {lado === "partido" && f.cambio !== null && (
              <text x={x} y={y - 21} textAnchor="middle" fontSize={11} fontWeight={600} fill={tenue ? tinta(0.5) : color} style={{ fontVariantNumeric: "tabular-nums" }}>
                {/* 27/12/2026 (jueces, análisis): una cifra que ya es un porcentaje se compara restando, en puntos (posesión 40 frente a 56: «−16 pt», no «−29 %»). */}
                {f.unidad === "porcentaje" && f.partido != null && f.media != null
                  ? `${f.partido - f.media >= 0 ? "+" : "−"}${Math.abs(f.partido - f.media).toFixed(0)} pt`
                  : `${f.cambio >= 0 ? "+" : "−"}${Math.abs(f.cambio).toFixed(0)} %`}
                {tenue ? " · tendencia" : ""}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

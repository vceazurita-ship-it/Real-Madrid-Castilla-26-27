"use client";

/*
| VISTA SENCILLA (15/12/2026): cualquier gráfico de la app, como barras o
| dispersión muy sencillas, en lámina blanca para presentar a los jugadores,
| y su PNG HD. Los datos los saca lib/export/vista-sencilla.ts de la propia
| tarjeta; lo abre el botón «Sencillo» de HerramientasGrafico.
|
| Diseño (dataviz): un solo tono para las barras y el dorado sólo para lo
| nuestro (Castilla / Real Madrid), cifra al final de cada barra, nada de
| rejilla; en la dispersión, medianas a trazos y nombres sólo de los que
| dicen algo (o de todos si son pocos).
*/

import { useEffect, useMemo, useRef, useState, type PointerEvent as EventoPuntero, type RefObject } from "react";
import { BarChart3, Download, GripVertical, Pencil, ScatterChart, Trash2, Type, X } from "lucide-react";

import { fotografia, nombreFichero } from "@/lib/export/elige-zona";
import { descarga } from "@/lib/export/lienzos";
import { aviso } from "@/lib/avisos";
import type { DatosSencillos } from "@/lib/export/vista-sencilla";

const TINTA = "#14202E";
const SUAVE = "#5B6675";
const BARRA = "#2E4A6B";
const NUESTRO = "#C8A96B";
const FUENTE = '"Barlow Condensed Club", "Barlow Condensed", "Arial Narrow", sans-serif';
const esNuestroBase = (n: string) => /castilla|real madrid|rm castilla/i.test(n);
const esNuestro = esNuestroBase;
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) < 10 ? 2 : 1).replace(".", ","));
const SEL = "rounded-md border border-white/15 px-2 py-1";
const FONDO_SEL = { background: "#0B0F14", color: "#FFFFFF" } as const;
const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/*
| HERRAMIENTAS PARA LEERLO FÁCIL (16/12/2026, el analista: «todas las que se
| te pasen por la cabeza»): cuántos se ven, al revés si menos es mejor, raya
| de la media, color por encima/debajo de la media o los tres mejores,
| destacar a quien se toque (los demás en gris), quitar filas, decimales,
| unidad y letra más grande. Todo sale tal cual en el PNG HD.
*/
export type Ajustes = {
  ordenar: boolean;
  menosEsMejor: boolean;
  top: number;
  media: boolean;
  color: "uno" | "media" | "mejores";
  cifras: boolean;
  decimales: -1 | 0 | 1 | 2;
  unidad: string;
  grande: boolean;
  destacados: string[];
  ocultos: string[];
};
const VERDE = "#2E7D4F";
const ROJO = "#C0392B";
const GRIS = "#C9CED6";
const conFormato = (v: number, aj: Ajustes) => {
  const t = aj.decimales < 0 ? fmt(v) : v.toFixed(aj.decimales).replace(".", ",");
  return aj.unidad ? `${t}${/^%/.test(aj.unidad) ? "" : " "}${aj.unidad}` : t;
};
type FilaLista = { nombre: string; v: number; color: string; negrita: boolean };
/** Las filas tal y como se dibujan: sin las quitadas, ordenadas, recortadas y con su color. */
function preparaFilas(datos: DatosSencillos, col: number, aj: Ajustes): { filas: FilaLista[]; media: number | null } {
  const base = datos.filas.map((f) => ({ nombre: f.nombre, v: f.valores[col] ?? NaN })).filter((f) => Number.isFinite(f.v) && !aj.ocultos.includes(f.nombre));
  const media = base.length ? base.reduce((a, f) => a + f.v, 0) / base.length : null;
  const mejorPrimero = [...base].sort((a, b) => (aj.menosEsMejor ? a.v - b.v : b.v - a.v));
  const tres = new Set(mejorPrimero.slice(0, 3).map((f) => f.nombre));
  let filas = aj.ordenar ? mejorPrimero : base;
  if (aj.top > 0) {
    const quedan = new Set(mejorPrimero.slice(0, aj.top).map((f) => f.nombre));
    filas = filas.filter((f) => quedan.has(f.nombre) || aj.destacados.includes(f.nombre));
  }
  const hayFoco = aj.destacados.length > 0;
  return {
    media,
    filas: filas.map((f) => {
      const foco = aj.destacados.includes(f.nombre);
      const nuestro = esNuestro(f.nombre);
      const bueno = media != null && (aj.menosEsMejor ? f.v <= media : f.v >= media);
      const color = hayFoco
        ? foco
          ? NUESTRO
          : GRIS
        : aj.color === "media"
          ? bueno
            ? VERDE
            : ROJO
          : aj.color === "mejores"
            ? tres.has(f.nombre)
              ? VERDE
              : GRIS
            : nuestro
              ? NUESTRO
              : BARRA;
      return { nombre: f.nombre, v: f.v, color, negrita: foco || nuestro };
    }),
  };
}

function Barras({ datos, col, aj, toca }: { datos: DatosSencillos; col: number; aj: Ajustes; toca: (n: string) => void }) {
  const { filas, media } = preparaFilas(datos, col, aj);
  if (!filas.length) return null;
  const k = aj.grande ? 1.25 : 1;
  const W = 1600;
  const FILA = 52 * k;
  const IZQ = 420 * k;
  const DCHA = 160 * k;
  const ARR = aj.media && media != null ? 50 : 20;
  const H = filas.length * FILA + ARR + 20;
  const min = Math.min(0, ...filas.map((f) => f.v));
  const max = Math.max(0, ...filas.map((f) => f.v), aj.media && media != null ? media : 0) || 1;
  /* Con negativos, hueco a la izquierda para su cifra (no pisa el nombre). */
  const ini = IZQ + (min < 0 ? 130 * k : 0);
  const esc = (v: number) => ini + ((v - min) / (max - min || 1)) * (W - ini - DCHA);
  const cero = esc(0);
  const letra = 28 * k;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${datos.titulo}: barras`} style={{ fontFamily: FUENTE }}>
      {filas.map((f, i) => {
        const y = ARR + i * FILA;
        const x0 = Math.min(cero, esc(f.v));
        const ancho = Math.max(3, Math.abs(esc(f.v) - cero));
        return (
          <g key={`${f.nombre}-${i}`} onClick={() => toca(f.nombre)} style={{ cursor: "pointer" }}>
            <title>Tócalo para destacarlo</title>
            <rect x={0} y={y} width={W} height={FILA} fill="transparent" />
            <text x={IZQ - 18} y={y + FILA / 2 + letra / 3} textAnchor="end" fontSize={letra} fontWeight={f.negrita ? 800 : 600} fill={TINTA}>
              {f.nombre.length > 26 ? `${f.nombre.slice(0, 25)}…` : f.nombre}
            </text>
            <rect x={x0} y={y + 8 * k} width={ancho} height={FILA - 16 * k} rx={4} fill={f.color} />
            {aj.cifras && (
              <text x={f.v >= 0 ? x0 + ancho + 12 : x0 - 12} y={y + FILA / 2 + letra / 3} textAnchor={f.v >= 0 ? "start" : "end"} fontSize={letra} fontWeight={800} fill={TINTA}>
                {conFormato(f.v, aj)}
              </text>
            )}
          </g>
        );
      })}
      {min < 0 && <line x1={cero} x2={cero} y1={10} y2={H - 10} stroke={SUAVE} strokeWidth={2} />}
      {aj.media && media != null && (
        <g pointerEvents="none">
          <line x1={esc(media)} x2={esc(media)} y1={ARR - 8} y2={H - 10} stroke={TINTA} strokeWidth={2.5} strokeDasharray="10 8" />
          <text x={esc(media)} y={ARR - 16} textAnchor="middle" fontSize={24 * k} fontWeight={800} fill={TINTA}>
            Media {conFormato(media, aj)}
          </text>
        </g>
      )}
    </svg>
  );
}

/*
| COLUMNAS (15/12/2026, el analista: «el de barras lo estás haciendo sobre el
| eje Y, creo que es más entendible sobre el X»): los nombres abajo, en el eje
| X, y cada barra sube con su cifra encima. Con muchos o con nombres largos,
| el nombre va inclinado. Las horizontales siguen a mano («Horizontales»).
*/
function Columnas({ datos, col, aj, toca }: { datos: DatosSencillos; col: number; aj: Ajustes; toca: (n: string) => void }) {
  const { filas, media } = preparaFilas(datos, col, aj);
  if (!filas.length) return null;
  const k = aj.grande ? 1.25 : 1;
  const W = 1600;
  const largo = Math.max(...filas.map((f) => f.nombre.length));
  /* Cabe recto si el nombre más largo entra en su hueco (≈13 px por letra a 26 px). */
  const inclinado = largo * 13 * k > (W - 80) / Math.max(1, filas.length) - 8;
  /* Inclinados, los nombres se van hacia la izquierda: margen para el primero; y más cortos y pequeños si son muchos. */
  const tope = filas.length > 24 ? 14 : 22;
  const cortar = (n: string) => (n.length > tope ? `${n.slice(0, tope - 1)}…` : n);
  const IZQ = inclinado ? Math.min(240, Math.min(tope, largo) * 10 * k) : 40;
  const DCHA = aj.media && media != null ? 170 * k : 40;
  const paso = (W - IZQ - DCHA) / Math.max(1, filas.length);
  const letraNombre = inclinado ? Math.max(16, Math.min(26 * k, paso * 0.62)) : 26 * k;
  const ABAJO = (inclinado ? Math.min(260, 40 + Math.min(tope, largo) * 10 * k) : 60 * k) + (Math.min(0, ...filas.map((f) => f.v)) < 0 ? 40 : 0);
  const ARRIBA = 56 * k;
  const ALTO = 560;
  const H = ARRIBA + ALTO + ABAJO;
  const min = Math.min(0, ...filas.map((f) => f.v));
  const max = Math.max(0, ...filas.map((f) => f.v), aj.media && media != null ? media : 0) || 1;
  const esc = (v: number) => ARRIBA + ALTO - ((v - min) / (max - min || 1)) * ALTO;
  const cero = esc(0);
  const anchoBarra = Math.max(8, Math.min(120, paso * 0.62));
  const letra = Math.max(18, Math.min(30 * k, paso * 0.42 * k));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${datos.titulo}: columnas`} style={{ fontFamily: FUENTE }}>
      <line x1={30} x2={W - 30} y1={cero} y2={cero} stroke={SUAVE} strokeWidth={2} />
      {filas.map((f, i) => {
        const cx = IZQ + paso * (i + 0.5);
        const y0 = Math.min(cero, esc(f.v));
        const alto = Math.max(3, Math.abs(esc(f.v) - cero));
        /* Con negativos, la cifra va bajo su barra: el nombre, más abajo. */
        const yNombre = ARRIBA + ALTO + 34 * k + (min < 0 ? 40 : 0);
        return (
          <g key={`${f.nombre}-${i}`} onClick={() => toca(f.nombre)} style={{ cursor: "pointer" }}>
            <title>Tócalo para destacarlo</title>
            <rect x={cx - paso / 2} y={0} width={paso} height={H} fill="transparent" />
            <rect x={cx - anchoBarra / 2} y={y0} width={anchoBarra} height={alto} rx={4} fill={f.color} />
            {aj.cifras && (
              <text x={cx} y={f.v >= 0 ? y0 - 12 : y0 + alto + letra + 4} textAnchor="middle" fontSize={letra} fontWeight={800} fill={TINTA}>
                {conFormato(f.v, aj)}
              </text>
            )}
            {inclinado ? (
              <text x={cx} y={yNombre - 10} textAnchor="end" fontSize={letraNombre} fontWeight={f.negrita ? 800 : 600} fill={TINTA} transform={`rotate(-40 ${cx} ${yNombre - 10})`}>
                {cortar(f.nombre)}
              </text>
            ) : (
              <text x={cx} y={yNombre} textAnchor="middle" fontSize={26 * k} fontWeight={f.negrita ? 800 : 600} fill={TINTA}>
                {cortar(f.nombre)}
              </text>
            )}
          </g>
        );
      })}
      {aj.media && media != null && (
        <g pointerEvents="none">
          <line x1={30} x2={W - DCHA + 10} y1={esc(media)} y2={esc(media)} stroke={TINTA} strokeWidth={2.5} strokeDasharray="10 8" />
          <text x={W - DCHA + 18} y={esc(media) - 4} fontSize={24 * k} fontWeight={800} fill={TINTA}>
            Media
          </text>
          <text x={W - DCHA + 18} y={esc(media) + 24 * k} fontSize={24 * k} fontWeight={800} fill={TINTA}>
            {conFormato(media, aj)}
          </text>
        </g>
      )}
    </svg>
  );
}

function Dispersion({ datos, cx, cy, todos, aj, cuadrantes, toca }: { datos: DatosSencillos; cx: number; cy: number; todos: boolean; aj: Ajustes; cuadrantes: boolean; toca: (n: string) => void }) {
  const foco = (n: string) => aj.destacados.includes(n);
  const hayFoco = aj.destacados.length > 0;
  const esNuestro = (n: string) => foco(n) || (!hayFoco && esNuestroBase(n));
  const W = 1600;
  const H = 1000;
  const M = { izq: 120, dcha: 60, arr: 40, abj: 110 };
  const ps = datos.filas.map((f) => ({ nombre: f.nombre, x: f.valores[cx] ?? NaN, y: f.valores[cy] ?? NaN })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && !aj.ocultos.includes(p.nombre));
  if (!ps.length) return null;
  const xs = ps.map((p) => p.x);
  const ys = ps.map((p) => p.y);
  const pad = (a: number, b: number) => (b - a || Math.abs(a) || 1) * 0.08;
  const [x0, x1] = [Math.min(...xs) - pad(Math.min(...xs), Math.max(...xs)), Math.max(...xs) + pad(Math.min(...xs), Math.max(...xs))];
  const [y0, y1] = [Math.min(...ys) - pad(Math.min(...ys), Math.max(...ys)), Math.max(...ys) + pad(Math.min(...ys), Math.max(...ys))];
  const sx = (v: number) => M.izq + ((v - x0) / (x1 - x0 || 1)) * (W - M.izq - M.dcha);
  const sy = (v: number) => H - M.abj - ((v - y0) / (y1 - y0 || 1)) * (H - M.arr - M.abj);
  const mx = mediana(xs);
  const my = mediana(ys);
  /* Nombres: todos si son pocos; si no, lo nuestro y los tres mejores en cada eje. */
  const conNombre = new Set<string>();
  ps.filter((p) => foco(p.nombre)).forEach((p) => conNombre.add(p.nombre));
  if (todos || ps.length <= 14) ps.forEach((p) => conNombre.add(p.nombre));
  else {
    ps.filter((p) => esNuestro(p.nombre)).forEach((p) => conNombre.add(p.nombre));
    [...ps].sort((a, b) => b.x - a.x).slice(0, 3).forEach((p) => conNombre.add(p.nombre));
    [...ps].sort((a, b) => b.y - a.y).slice(0, 3).forEach((p) => conNombre.add(p.nombre));
  }
  /* Cada nombre, donde no pise a otro (derecha, izquierda, arriba, abajo); si no cabe, sin nombre, salvo lo nuestro. */
  const cajas: { x0: number; x1: number; y0: number; y1: number }[] = ps.map((p) => ({ x0: sx(p.x) - 13, x1: sx(p.x) + 13, y0: sy(p.y) - 13, y1: sy(p.y) + 13 }));
  const rotulos = new Map<string, { x: number; y: number; ancla: "start" | "end" | "middle" }>();
  const orden = [...ps].sort((a, b) => Number(esNuestro(b.nombre)) - Number(esNuestro(a.nombre)));
  for (const p of orden) {
    if (!conNombre.has(p.nombre)) continue;
    const nuestro = esNuestro(p.nombre);
    const texto = p.nombre.length > 22 ? 22 : p.nombre.length;
    const ancho = texto * (nuestro ? 15 : 13);
    const alto = nuestro ? 32 : 28;
    const px = sx(p.x);
    const py = sy(p.y);
    const opciones: { x: number; y: number; ancla: "start" | "end" | "middle"; caja: { x0: number; x1: number; y0: number; y1: number } }[] = [
      { x: px + 20, y: py + 9, ancla: "start", caja: { x0: px + 18, x1: px + 20 + ancho, y0: py - alto / 2, y1: py + alto / 2 } },
      { x: px - 20, y: py + 9, ancla: "end", caja: { x0: px - 20 - ancho, x1: px - 18, y0: py - alto / 2, y1: py + alto / 2 } },
      { x: px, y: py - 22, ancla: "middle", caja: { x0: px - ancho / 2, x1: px + ancho / 2, y0: py - 22 - alto, y1: py - 16 } },
      { x: px, y: py + 42, ancla: "middle", caja: { x0: px - ancho / 2, x1: px + ancho / 2, y0: py + 16, y1: py + 16 + alto } },
    ];
    const cabe = opciones.find((o) => o.caja.x0 >= M.izq && o.caja.x1 <= W - 4 && o.caja.y0 >= 0 && o.caja.y1 <= H - M.abj && !cajas.some((c) => c.x0 < o.caja.x1 && o.caja.x0 < c.x1 && c.y0 < o.caja.y1 && o.caja.y0 < c.y1 && !(Math.abs((c.x0 + c.x1) / 2 - px) < 1 && Math.abs((c.y0 + c.y1) / 2 - py) < 1)));
    const elegido = cabe ?? (nuestro ? opciones[0] : null);
    if (!elegido) continue;
    cajas.push(elegido.caja);
    rotulos.set(p.nombre, { x: elegido.x, y: elegido.y, ancla: elegido.ancla });
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${datos.columnas[cy]} frente a ${datos.columnas[cx]}`} style={{ fontFamily: FUENTE }}>
      <line x1={M.izq} x2={W - M.dcha} y1={H - M.abj} y2={H - M.abj} stroke={SUAVE} strokeWidth={2} />
      <line x1={M.izq} x2={M.izq} y1={M.arr} y2={H - M.abj} stroke={SUAVE} strokeWidth={2} />
      <line x1={sx(mx)} x2={sx(mx)} y1={M.arr} y2={H - M.abj} stroke={SUAVE} strokeOpacity={0.5} strokeWidth={2} strokeDasharray="8 8" />
      <line x1={M.izq} x2={W - M.dcha} y1={sy(my)} y2={sy(my)} stroke={SUAVE} strokeOpacity={0.5} strokeWidth={2} strokeDasharray="8 8" />
      {cuadrantes &&
        (
          [
            [W - M.dcha - 12, M.arr + 30, "end", `Más ${datos.columnas[cx]} y más ${datos.columnas[cy]}`],
            [M.izq + 12, M.arr + 30, "start", `Menos ${datos.columnas[cx]}, más ${datos.columnas[cy]}`],
            [W - M.dcha - 12, H - M.abj - 16, "end", `Más ${datos.columnas[cx]}, menos ${datos.columnas[cy]}`],
            [M.izq + 12, H - M.abj - 16, "start", `Menos ${datos.columnas[cx]} y menos ${datos.columnas[cy]}`],
          ] as const
        ).map(([x, y, a, t]) => (
          <text key={t} x={x} y={y} textAnchor={a} fontSize={24} fontWeight={700} fill={SUAVE} fillOpacity={0.75} pointerEvents="none">
            {t.length > 60 ? `${t.slice(0, 59)}…` : t}
          </text>
        ))}
      <text x={M.izq} y={H - M.abj + 40} fontSize={26} fill={SUAVE}>
        {fmt(Math.round(x0 * 10) / 10)}
      </text>
      <text x={W - M.dcha} y={H - M.abj + 40} textAnchor="end" fontSize={26} fill={SUAVE}>
        {fmt(Math.round(x1 * 10) / 10)}
      </text>
      <text x={M.izq - 14} y={H - M.abj} textAnchor="end" fontSize={26} fill={SUAVE}>
        {fmt(Math.round(y0 * 10) / 10)}
      </text>
      <text x={M.izq - 14} y={M.arr + 20} textAnchor="end" fontSize={26} fill={SUAVE}>
        {fmt(Math.round(y1 * 10) / 10)}
      </text>
      <text x={(M.izq + W - M.dcha) / 2} y={H - 24} textAnchor="middle" fontSize={34} fontWeight={800} fill={TINTA}>
        {datos.columnas[cx]} →
      </text>
      <text transform={`translate(44 ${(M.arr + H - M.abj) / 2}) rotate(-90)`} textAnchor="middle" fontSize={34} fontWeight={800} fill={TINTA}>
        {datos.columnas[cy]} →
      </text>
      {ps
        .slice()
        .sort((a, b) => Number(esNuestro(a.nombre)) - Number(esNuestro(b.nombre)))
        .map((p, i) => {
          const nuestro = esNuestro(p.nombre);
          return (
            <g key={`${p.nombre}-${i}`} onClick={() => toca(p.nombre)} style={{ cursor: "pointer" }}>
              <title>{p.nombre} · tócalo para destacarlo</title>
              <circle cx={sx(p.x)} cy={sy(p.y)} r={22} fill="transparent" />
              <circle cx={sx(p.x)} cy={sy(p.y)} r={nuestro ? 16 : 11} fill={nuestro ? NUESTRO : hayFoco ? GRIS : BARRA} stroke="#FEFEFE" strokeWidth={3} />
              {rotulos.has(p.nombre) && (
                <text x={rotulos.get(p.nombre)!.x} y={rotulos.get(p.nombre)!.y} textAnchor={rotulos.get(p.nombre)!.ancla} fontSize={nuestro ? 30 : 26} fontWeight={nuestro ? 800 : 600} fill={TINTA} stroke="#FEFEFE" strokeWidth={6} paintOrder="stroke">
                  {p.nombre.length > 22 ? `${p.nombre.slice(0, 21)}…` : p.nombre}
                </text>
              )}
            </g>
          );
        })}
    </svg>
  );
}

/* Texto explicativo sobre la lámina: lo escribe el analista, lo pone donde
   quiere (arrastrando el asa) y del tamaño que quiere. Posición en % de la
   lámina, así sale igual en el PNG HD. */
type Nota = { id: number; texto: string; x: number; y: number; letra: number; ancho: number; caja: boolean };

function NotaLamina({ nota, elegida, lamina, elige, cambia }: { nota: Nota; elegida: boolean; lamina: RefObject<HTMLDivElement | null>; elige: () => void; cambia: (n: Partial<Nota>) => void }) {
  const arrastre = useRef<{ dx: number; dy: number } | null>(null);
  /* El texto no lo pinta React (es editable): se pone una vez al montarse. */
  const caja = useRef<HTMLDivElement>(null);
  const inicial = useRef(nota.texto);
  useEffect(() => {
    if (caja.current) caja.current.innerText = inicial.current;
  }, []);
  const mueve = (e: EventoPuntero) => {
    const r = lamina.current?.getBoundingClientRect();
    if (!arrastre.current || !r) return;
    const x = ((e.clientX - r.left - arrastre.current.dx) / r.width) * 100;
    const y = ((e.clientY - r.top - arrastre.current.dy) / r.height) * 100;
    /* Dentro de la lámina entera: lo que se sale, se corta en el PNG. */
    cambia({ x: Math.min(100 - nota.ancho, Math.max(0, x)), y: Math.min(96, Math.max(0, y)) });
  };
  return (
    <div
      className="absolute"
      style={{ left: `${Math.max(0, Math.min(nota.x, 100 - nota.ancho))}%`, top: `${nota.y}%`, width: `${nota.ancho}%`, zIndex: elegida ? 3 : 2 }}
      onPointerDown={elige}
    >
      <span
        data-export-hide
        title="Arrastra para moverlo"
        className="absolute -left-6 top-0 flex h-7 w-6 cursor-grab touch-none items-center justify-center rounded-l-md active:cursor-grabbing"
        style={{ background: elegida ? "#C8A96B" : "rgba(20,32,46,.25)", color: "#FFFFFF" }}
        onPointerDown={(e) => {
          const caja = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
          arrastre.current = { dx: e.clientX - caja.left, dy: e.clientY - caja.top };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={mueve}
        onPointerUp={() => (arrastre.current = null)}
        onPointerCancel={() => (arrastre.current = null)}
      >
        <GripVertical size={14} />
      </span>
      <div
        ref={caja}
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        aria-label="Texto explicativo (se puede escribir)"
        onBlur={(e) => cambia({ texto: e.currentTarget.innerText })}
        className="whitespace-pre-wrap break-words rounded-md outline-none"
        style={{
          fontSize: nota.letra,
          lineHeight: 1.25,
          color: TINTA,
          fontFamily: FUENTE,
          padding: nota.caja ? "8px 12px" : "2px 4px",
          background: nota.caja ? "rgba(200,169,107,.14)" : "transparent",
          borderLeft: nota.caja ? `4px solid ${NUESTRO}` : "none",
          boxShadow: elegida ? "0 0 0 2px rgba(200,169,107,.55)" : "none",
        }}
      />
    </div>
  );
}

export function VistaSencilla({ datos, zona, cierra }: { datos: DatosSencillos | null; zona: HTMLElement; cierra: () => void }) {
  const dos = (datos?.columnas.length ?? 0) >= 2;
  const [tipo, setTipo] = useState<"barras" | "horizontal" | "dispersion">(datos?.origen === "puntos" ? "dispersion" : "barras");
  const [col, setCol] = useState(0);
  const [cx, setCx] = useState(0);
  const [cyElegido, setCy] = useState(1);
  const n = datos?.columnas.length ?? 1;
  const cy = cyElegido === cx ? (cx + 1) % Math.max(1, n) : cyElegido;
  const [aj, setAj] = useState<Ajustes>({ ordenar: true, menosEsMejor: false, top: 0, media: false, color: "uno", cifras: true, decimales: -1, unidad: "", grande: false, destacados: [], ocultos: [] });
  const pon = (c: Partial<Ajustes>) => setAj((a) => ({ ...a, ...c }));
  const toca = (n: string) => setAj((a) => ({ ...a, destacados: a.destacados.includes(n) ? a.destacados.filter((x) => x !== n) : [...a.destacados, n] }));
  const [cuadrantes, setCuadrantes] = useState(false);
  const [todos, setTodos] = useState(false);
  const [titulo, setTitulo] = useState(datos?.titulo ?? "");
  const [vezTitulo, setVezTitulo] = useState(0);
  const [notas, setNotas] = useState<Nota[]>([]);
  const [notaElegida, setNotaElegida] = useState<number | null>(null);
  const [bajando, setBajando] = useState(false);
  const nota = notas.find((n) => n.id === notaElegida) ?? null;
  const cambiaNota = (id: number, c: Partial<Nota>) => setNotas((ns) => ns.map((n) => (n.id === id ? { ...n, ...c } : n)));
  const nuevaNota = () => {
    const id = Math.max(0, ...notas.map((n) => n.id)) + 1;
    setNotas((ns) => [...ns, { id, texto: "Escribe aquí la explicación", x: 52 + ((id - 1) % 3) * 4, y: 18 + ((id - 1) % 3) * 8, letra: 18, ancho: 36, caja: true }]);
    setNotaElegida(id);
  };
  const lamina = useRef<HTMLDivElement>(null);
  const nombre = useMemo(() => nombreFichero(zona).replace(/\.png$/i, ""), [zona]);

  useEffect(() => {
    /* Esc mientras se escribe (título, texto, unidad) sólo deja de escribir: no cierra y no se pierde lo hecho. */
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const a = document.activeElement as HTMLElement | null;
      if (a && (a.isContentEditable || a.tagName === "INPUT" || a.tagName === "SELECT" || a.tagName === "TEXTAREA")) a.blur();
      else cierra();
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [cierra]);

  const baja = async () => {
    if (!lamina.current || bajando) return;
    setBajando(true);
    setNotaElegida(null);
    (document.activeElement as HTMLElement | null)?.blur?.();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    try {
      const blob = await fotografia(lamina.current, 3200, 0);
      descarga(blob, `${nombre}-sencillo.png`);
    } catch {
      aviso.error("No se ha podido hacer la imagen");
    } finally {
      setBajando(false);
    }
  };

  const mando = (activo: boolean) => `flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${activo ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]" : "border-white/15 text-white/75 hover:bg-white/10"}`;
  const elige = (valor: number, cambia: (n: number) => void, etiqueta: string) => (
    <label className="flex items-center gap-1.5 text-sm text-white/70">
      {etiqueta}
      <select value={valor} onChange={(e) => cambia(Number(e.target.value))} className="max-w-[180px] rounded-md border border-white/15 px-2 py-1" style={{ background: "#0B0F14", color: "#FFFFFF" }}>
        {datos!.columnas.map((c, i) => (
          <option key={i} value={i}>
            {c}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div data-export-hide data-sin-herramientas className="siempre-oscuro fixed inset-0 z-[80] flex flex-col bg-black/80 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-label="Vista sencilla del gráfico" onClick={(e) => e.target === e.currentTarget && cierra()}>
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-2 pb-3">
        <button type="button" className={mando(tipo === "barras")} onClick={() => setTipo("barras")}>
          <BarChart3 size={15} /> Barras
        </button>
        <button type="button" className={mando(tipo === "horizontal")} onClick={() => setTipo("horizontal")} title="Barras tumbadas: para listas largas o nombres largos">
          <BarChart3 size={15} className="rotate-90" /> Horizontales
        </button>
        <button type="button" className={mando(tipo === "dispersion")} onClick={() => dos && setTipo("dispersion")} disabled={!dos} title={dos ? "Dos cifras de cada uno, una frente a otra" : "Para la dispersión hacen falta dos cifras por fila, y este gráfico sólo da una"} style={dos ? undefined : { opacity: 0.4, cursor: "not-allowed" }}>
          <ScatterChart size={15} /> Dispersión
        </button>
        {datos && tipo !== "dispersion" && dos && elige(col, setCol, "Cifra")}
        {datos && tipo !== "dispersion" && (
          <label className="flex items-center gap-1.5 text-sm text-white/70">
            <input type="checkbox" checked={aj.ordenar} onChange={(e) => pon({ ordenar: e.target.checked })} className="accent-[#C8A96B]" />
            Ordenar
          </label>
        )}
        {datos && tipo === "dispersion" && (
          <>
            {elige(cx, setCx, "Horizontal")}
            {elige(cy, setCy, "Vertical")}
            <label className="flex items-center gap-1.5 text-sm text-white/70">
              <input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} className="accent-[#C8A96B]" />
              Todos los nombres
            </label>
            <label className="flex items-center gap-1.5 text-sm text-white/70" title="Rotula las cuatro esquinas: quién tiene más o menos de cada cifra">
              <input type="checkbox" checked={cuadrantes} onChange={(e) => setCuadrantes(e.target.checked)} className="accent-[#C8A96B]" />
              Cuadrantes
            </label>
          </>
        )}
        <span className="ml-auto flex items-center gap-2">
          {datos && (
            <button type="button" className={mando(false)} onClick={nuevaNota} title="Añade un texto explicativo a la lámina: se escribe encima, se arrastra por el asa y se cambia de tamaño">
              <Type size={15} /> Texto
            </button>
          )}
          {datos && (
            <button type="button" onClick={() => void baja()} disabled={bajando} className="flex items-center gap-1.5 rounded-full bg-[#C8A96B] px-4 py-1.5 text-sm font-bold text-[#0B0F14] disabled:opacity-60">
              <Download size={15} /> {bajando ? "Haciendo la imagen…" : "PNG HD"}
            </button>
          )}
          <button type="button" onClick={cierra} aria-label="Cerrar la vista sencilla" className="rounded-full border border-white/20 p-2 text-white/80 hover:bg-white/10">
            <X size={16} />
          </button>
        </span>
      </div>
      {datos && (
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-2 pb-3">
          <label className="flex min-w-[240px] flex-1 items-center gap-1.5 text-sm text-white/70">
            <Pencil size={14} /> Título
            <input
              value={titulo}
              onChange={(e) => {
                setTitulo(e.target.value);
                setVezTitulo((v) => v + 1);
              }}
              placeholder="Título de la lámina"
              className="min-w-0 flex-1 rounded-md border border-white/15 px-2 py-1"
              style={{ background: "#0B0F14", color: "#FFFFFF" }}
            />
          </label>
          {nota && (
            <span className="flex flex-wrap items-center gap-2 rounded-full border border-[#C8A96B]/40 px-3 py-1 text-sm text-white/75">
              <span className="text-[#C8A96B]">Texto</span>
              <label className="flex items-center gap-1">
                Letra
                <input type="range" min={11} max={64} value={nota.letra} onChange={(e) => cambiaNota(nota.id, { letra: Number(e.target.value) })} className="w-24 accent-[#C8A96B]" />
              </label>
              <label className="flex items-center gap-1">
                Ancho
                <input type="range" min={12} max={95} value={nota.ancho} onChange={(e) => cambiaNota(nota.id, { ancho: Number(e.target.value) })} className="w-24 accent-[#C8A96B]" />
              </label>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={nota.caja} onChange={(e) => cambiaNota(nota.id, { caja: e.target.checked })} className="accent-[#C8A96B]" />
                Recuadro
              </label>
              <button
                type="button"
                onClick={() => {
                  setNotas((ns) => ns.filter((n) => n.id !== nota.id));
                  setNotaElegida(null);
                }}
                className="flex items-center gap-1 rounded-full px-2 py-0.5 hover:bg-white/10"
                title="Quitar este texto"
              >
                <Trash2 size={14} /> Quitar
              </button>
            </span>
          )}
        </div>
      )}
      {datos && (
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 pb-3 text-sm text-white/70">
          {tipo !== "dispersion" && (
            <>
              <label className="flex items-center gap-1.5" title="Sólo los primeros (los destacados se ven siempre)">
                Ver
                <select value={aj.top} onChange={(e) => pon({ top: Number(e.target.value) })} className={SEL} style={FONDO_SEL}>
                  <option value={0}>todos</option>
                  {[3, 5, 8, 10, 15, 20].map((n) => (
                    <option key={n} value={n}>
                      los {n} mejores
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1.5" title="Si menos es mejor (pérdidas, goles en contra, tiempo…), el orden, los mejores y los colores se dan la vuelta">
                <input type="checkbox" checked={aj.menosEsMejor} onChange={(e) => pon({ menosEsMejor: e.target.checked })} className="accent-[#C8A96B]" />
                Menos es mejor
              </label>
              <label className="flex items-center gap-1.5" title="Una raya a trazos con la media de los que se ven">
                <input type="checkbox" checked={aj.media} onChange={(e) => pon({ media: e.target.checked })} className="accent-[#C8A96B]" />
                Raya de la media
              </label>
              <label className="flex items-center gap-1.5">
                Color
                <select value={aj.color} onChange={(e) => pon({ color: e.target.value as Ajustes["color"] })} className={SEL} style={FONDO_SEL}>
                  <option value="uno">uno solo (lo nuestro en dorado)</option>
                  <option value="media">verde/rojo según la media</option>
                  <option value="mejores">los 3 mejores en verde</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={aj.cifras} onChange={(e) => pon({ cifras: e.target.checked })} className="accent-[#C8A96B]" />
                Cifras
              </label>
              <label className="flex items-center gap-1.5">
                Decimales
                <select value={aj.decimales} onChange={(e) => pon({ decimales: Number(e.target.value) as Ajustes["decimales"] })} className={SEL} style={FONDO_SEL}>
                  <option value={-1}>auto</option>
                  <option value={0}>0</option>
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5" title="Lo que va detrás de cada cifra: %, km/h, m, goles…">
                Unidad
                <input value={aj.unidad} onChange={(e) => pon({ unidad: e.target.value.slice(0, 12) })} placeholder="%, km/h…" className={`w-20 ${SEL}`} style={FONDO_SEL} />
              </label>
            </>
          )}
          <label className="flex items-center gap-1.5" title="Letra y barras más grandes, para verlo de lejos">
            <input type="checkbox" checked={aj.grande} onChange={(e) => pon({ grande: e.target.checked })} className="accent-[#C8A96B]" />
            Letra grande
          </label>
          <details className="relative">
            <summary className="cursor-pointer list-none rounded-full border border-white/15 px-3 py-1 hover:bg-white/10">Quitar filas{aj.ocultos.length ? ` (${aj.ocultos.length})` : ""}</summary>
            <div className="absolute left-0 z-10 mt-2 max-h-72 w-64 overflow-auto rounded-xl border border-white/15 p-2" style={{ background: "#0B0F14" }}>
              {datos.filas.map((f, i) => (
                <label key={`${f.nombre}-${i}`} className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-white/10">
                  <input type="checkbox" checked={!aj.ocultos.includes(f.nombre)} onChange={(e) => pon({ ocultos: e.target.checked ? aj.ocultos.filter((x) => x !== f.nombre) : [...aj.ocultos, f.nombre] })} className="accent-[#C8A96B]" />
                  <span className="truncate">{f.nombre}</span>
                </label>
              ))}
            </div>
          </details>
          {aj.destacados.length > 0 ? (
            <button type="button" onClick={() => pon({ destacados: [] })} className="rounded-full border border-[#C8A96B]/50 px-3 py-1 text-[#C8A96B] hover:bg-[#C8A96B]/10">
              Quitar destacados ({aj.destacados.length})
            </button>
          ) : (
            <span className="text-xs text-white/45">Toca una barra o un punto para destacarlo</span>
          )}
        </div>
      )}
      <div className="mx-auto min-h-0 w-full max-w-6xl flex-1 overflow-auto rounded-2xl">
        {!datos ? (
          <div className="grid h-full min-h-[200px] place-items-center rounded-2xl p-8 text-center" style={{ background: "#11161C", color: "rgba(255,255,255,.8)" }}>
            <p className="max-w-md">De este gráfico no se pueden leer las cifras con garantías (no lleva rótulos con números, ni tabla, ni ejes con marcas), así que no hay vista sencilla: se usa «PNG HD» del original.</p>
          </div>
        ) : (
          <div
            ref={lamina}
            className="relative px-8 pb-6 pt-7 sm:px-12"
            onPointerDown={(e) => e.target === e.currentTarget && setNotaElegida(null)}
            style={{ background: "#FFFFFF", color: TINTA, fontFamily: FUENTE }}>
            {/* El título se puede reescribir; con varias líneas si es largo. */}
            <h2
              key={vezTitulo}
              contentEditable
              suppressContentEditableWarning
              spellCheck={false}
              aria-label="Título de la lámina (se puede cambiar)"
              onBlur={(e) => {
                const t = (e.currentTarget.textContent ?? "").trim();
                setTitulo(t === "Pon aquí el título" ? "" : t);
                setVezTitulo((v) => v + 1);
              }}
              className="m-0 break-words text-[clamp(22px,3vw,40px)] font-extrabold uppercase leading-tight outline-none focus:ring-2 focus:ring-[#C8A96B]/50"
              style={{ color: TINTA, fontFamily: FUENTE }}
            >
              {titulo || (bajando ? "" : "Pon aquí el título")}
            </h2>
            <p className="mb-4 text-[clamp(14px,1.4vw,20px)]" style={{ color: SUAVE }}>
              {tipo !== "dispersion" ? (dos ? datos.columnas[col] : datos.columnas[0] === "Valor" ? "" : datos.columnas[0]) : `${datos.columnas[cy]} frente a ${datos.columnas[cx]} · a trazos, la mediana`}
            </p>
            {tipo === "dispersion" && dos ? (
              <Dispersion datos={datos} cx={cx} cy={cy} todos={todos} aj={aj} cuadrantes={cuadrantes} toca={toca} />
            ) : tipo === "horizontal" ? (
              <Barras datos={datos} col={dos ? col : 0} aj={aj} toca={toca} />
            ) : (
              <Columnas datos={datos} col={dos ? col : 0} aj={aj} toca={toca} />
            )}
            {tipo !== "dispersion" && (aj.color !== "uno" || aj.destacados.length > 0) && (
              <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[clamp(13px,1.2vw,18px)]" style={{ color: SUAVE }}>
                {aj.destacados.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: NUESTRO }} /> Destacados</span>
                ) : aj.color === "media" ? (
                  <>
                    <span className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: VERDE }} /> {aj.menosEsMejor ? "Por debajo de la media (mejor)" : "Por encima de la media"}</span>
                    <span className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: ROJO }} /> {aj.menosEsMejor ? "Por encima de la media" : "Por debajo de la media"}</span>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: VERDE }} /> Los 3 mejores{aj.menosEsMejor ? " (menos es mejor)" : ""}</span>
                )}
              </p>
            )}
            <p className="mt-3 text-right text-xs" style={{ color: SUAVE }}>
              Real Madrid Castilla · {datos.origen === "puntos" ? "cifras leídas de los ejes del gráfico original" : datos.origen === "componente" ? "las cifras con las que se dibuja el gráfico original" : "datos del gráfico original"}
            </p>
            {notas.map((n) => (
              <NotaLamina key={n.id} nota={n} elegida={n.id === notaElegida} lamina={lamina} elige={() => setNotaElegida(n.id)} cambia={(c) => cambiaNota(n.id, c)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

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

import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Download, ScatterChart, X } from "lucide-react";

import { fotografia, nombreFichero } from "@/lib/export/elige-zona";
import { descarga } from "@/lib/export/lienzos";
import { aviso } from "@/lib/avisos";
import type { DatosSencillos } from "@/lib/export/vista-sencilla";

const TINTA = "#14202E";
const SUAVE = "#5B6675";
const BARRA = "#2E4A6B";
const NUESTRO = "#C8A96B";
const FUENTE = '"Barlow Condensed Club", "Barlow Condensed", "Arial Narrow", sans-serif';
const esNuestro = (n: string) => /castilla|real madrid|rm castilla/i.test(n);
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) < 10 ? 2 : 1).replace(".", ","));
const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function Barras({ datos, col, ordenar }: { datos: DatosSencillos; col: number; ordenar: boolean }) {
  const filas = datos.filas.map((f) => ({ nombre: f.nombre, v: f.valores[col] ?? NaN })).filter((f) => Number.isFinite(f.v));
  if (ordenar) filas.sort((a, b) => b.v - a.v);
  const W = 1600;
  const FILA = 52;
  const IZQ = 420;
  const DCHA = 140;
  const H = filas.length * FILA + 40;
  const min = Math.min(0, ...filas.map((f) => f.v));
  const max = Math.max(0, ...filas.map((f) => f.v)) || 1;
  /* Con negativos, hueco a la izquierda para su cifra (no pisa el nombre). */
  const ini = IZQ + (min < 0 ? 130 : 0);
  const esc = (v: number) => ini + ((v - min) / (max - min || 1)) * (W - ini - DCHA);
  const cero = esc(0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${datos.titulo}: barras`} style={{ fontFamily: FUENTE }}>
      {filas.map((f, i) => {
        const y = 20 + i * FILA;
        const x0 = Math.min(cero, esc(f.v));
        const ancho = Math.max(3, Math.abs(esc(f.v) - cero));
        const nuestro = esNuestro(f.nombre);
        return (
          <g key={`${f.nombre}-${i}`}>
            <text x={IZQ - 18} y={y + FILA / 2 + 9} textAnchor="end" fontSize={28} fontWeight={nuestro ? 800 : 600} fill={TINTA}>
              {f.nombre.length > 26 ? `${f.nombre.slice(0, 25)}…` : f.nombre}
            </text>
            <rect x={x0} y={y + 8} width={ancho} height={FILA - 16} rx={4} fill={nuestro ? NUESTRO : BARRA} />
            <text x={f.v >= 0 ? x0 + ancho + 12 : x0 - 12} y={y + FILA / 2 + 9} textAnchor={f.v >= 0 ? "start" : "end"} fontSize={28} fontWeight={800} fill={TINTA}>
              {fmt(f.v)}
            </text>
          </g>
        );
      })}
      {min < 0 && <line x1={cero} x2={cero} y1={10} y2={H - 10} stroke={SUAVE} strokeWidth={2} />}
    </svg>
  );
}

/*
| COLUMNAS (15/12/2026, el analista: «el de barras lo estás haciendo sobre el
| eje Y, creo que es más entendible sobre el X»): los nombres abajo, en el eje
| X, y cada barra sube con su cifra encima. Con muchos o con nombres largos,
| el nombre va inclinado. Las horizontales siguen a mano («Horizontales»).
*/
function Columnas({ datos, col, ordenar }: { datos: DatosSencillos; col: number; ordenar: boolean }) {
  const filas = datos.filas.map((f) => ({ nombre: f.nombre, v: f.valores[col] ?? NaN })).filter((f) => Number.isFinite(f.v));
  if (ordenar) filas.sort((a, b) => b.v - a.v);
  if (!filas.length) return null;
  const W = 1600;
  const largo = Math.max(...filas.map((f) => f.nombre.length));
  /* Cabe recto si el nombre más largo entra en su hueco (≈13 px por letra a 26 px). */
  const inclinado = largo * 13 > (W - 80) / Math.max(1, filas.length) - 8;
  /* Inclinados, los nombres se van hacia la izquierda: margen para el primero; y más cortos y pequeños si son muchos. */
  const tope = filas.length > 24 ? 14 : 22;
  const cortar = (n: string) => (n.length > tope ? `${n.slice(0, tope - 1)}…` : n);
  const IZQ = inclinado ? Math.min(240, Math.min(tope, largo) * 10) : 40;
  const paso = (W - IZQ - 40) / Math.max(1, filas.length);
  const letraNombre = inclinado ? Math.max(16, Math.min(26, paso * 0.62)) : 26;
  const ABAJO = (inclinado ? Math.min(240, 40 + Math.min(tope, largo) * 10) : 60) + (Math.min(0, ...filas.map((f) => f.v)) < 0 ? 40 : 0);
  const ARRIBA = 56;
  const ALTO = 560;
  const H = ARRIBA + ALTO + ABAJO;
  const min = Math.min(0, ...filas.map((f) => f.v));
  const max = Math.max(0, ...filas.map((f) => f.v)) || 1;
  const esc = (v: number) => ARRIBA + ALTO - ((v - min) / (max - min || 1)) * ALTO;
  const cero = esc(0);
  const anchoBarra = Math.max(8, Math.min(120, paso * 0.62));
  const letra = Math.max(18, Math.min(30, paso * 0.42));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${datos.titulo}: columnas`} style={{ fontFamily: FUENTE }}>
      <line x1={30} x2={W - 30} y1={cero} y2={cero} stroke={SUAVE} strokeWidth={2} />
      {filas.map((f, i) => {
        const cx = IZQ + paso * (i + 0.5);
        const y0 = Math.min(cero, esc(f.v));
        const alto = Math.max(3, Math.abs(esc(f.v) - cero));
        const nuestro = esNuestro(f.nombre);
        /* Con negativos, la cifra va bajo su barra: el nombre, más abajo. */
        const yNombre = ARRIBA + ALTO + 34 + (min < 0 ? 40 : 0);
        return (
          <g key={`${f.nombre}-${i}`}>
            <rect x={cx - anchoBarra / 2} y={y0} width={anchoBarra} height={alto} rx={4} fill={nuestro ? NUESTRO : BARRA} />
            <text x={cx} y={f.v >= 0 ? y0 - 12 : y0 + alto + letra + 4} textAnchor="middle" fontSize={letra} fontWeight={800} fill={TINTA}>
              {fmt(f.v)}
            </text>
            {inclinado ? (
              <text x={cx} y={yNombre - 10} textAnchor="end" fontSize={letraNombre} fontWeight={nuestro ? 800 : 600} fill={TINTA} transform={`rotate(-40 ${cx} ${yNombre - 10})`}>
                {cortar(f.nombre)}
              </text>
            ) : (
              <text x={cx} y={yNombre} textAnchor="middle" fontSize={26} fontWeight={nuestro ? 800 : 600} fill={TINTA}>
                {cortar(f.nombre)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Dispersion({ datos, cx, cy, todos }: { datos: DatosSencillos; cx: number; cy: number; todos: boolean }) {
  const W = 1600;
  const H = 1000;
  const M = { izq: 120, dcha: 60, arr: 40, abj: 110 };
  const ps = datos.filas.map((f) => ({ nombre: f.nombre, x: f.valores[cx] ?? NaN, y: f.valores[cy] ?? NaN })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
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
            <g key={`${p.nombre}-${i}`}>
              <circle cx={sx(p.x)} cy={sy(p.y)} r={nuestro ? 16 : 11} fill={nuestro ? NUESTRO : BARRA} stroke="#FEFEFE" strokeWidth={3} />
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

export function VistaSencilla({ datos, zona, cierra }: { datos: DatosSencillos | null; zona: HTMLElement; cierra: () => void }) {
  const dos = (datos?.columnas.length ?? 0) >= 2;
  const [tipo, setTipo] = useState<"barras" | "horizontal" | "dispersion">(datos?.origen === "puntos" ? "dispersion" : "barras");
  const [col, setCol] = useState(0);
  const [cx, setCx] = useState(0);
  const [cyElegido, setCy] = useState(1);
  const n = datos?.columnas.length ?? 1;
  const cy = cyElegido === cx ? (cx + 1) % Math.max(1, n) : cyElegido;
  const [ordenar, setOrdenar] = useState(true);
  const [todos, setTodos] = useState(false);
  const [titulo, setTitulo] = useState(datos?.titulo ?? "");
  const [bajando, setBajando] = useState(false);
  const lamina = useRef<HTMLDivElement>(null);
  const nombre = useMemo(() => nombreFichero(zona).replace(/\.png$/i, ""), [zona]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && cierra();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [cierra]);

  const baja = async () => {
    if (!lamina.current || bajando) return;
    setBajando(true);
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
            <input type="checkbox" checked={ordenar} onChange={(e) => setOrdenar(e.target.checked)} className="accent-[#C8A96B]" />
            De mayor a menor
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
          </>
        )}
        <span className="ml-auto flex items-center gap-2">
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
      <div className="mx-auto min-h-0 w-full max-w-6xl flex-1 overflow-auto rounded-2xl">
        {!datos ? (
          <div className="grid h-full min-h-[200px] place-items-center rounded-2xl p-8 text-center" style={{ background: "#11161C", color: "rgba(255,255,255,.8)" }}>
            <p className="max-w-md">De este gráfico no se pueden leer las cifras con garantías (no lleva rótulos con números, ni tabla, ni ejes con marcas), así que no hay vista sencilla: se usa «PNG HD» del original.</p>
          </div>
        ) : (
          <div ref={lamina} className="px-8 pb-6 pt-7 sm:px-12" style={{ background: "#FFFFFF", color: TINTA, fontFamily: FUENTE }}>
            {/* El título se puede reescribir; con varias líneas si es largo. */}
            <h2
              contentEditable
              suppressContentEditableWarning
              spellCheck={false}
              aria-label="Título de la lámina (se puede cambiar)"
              onBlur={(e) => setTitulo(e.currentTarget.textContent ?? "")}
              className="m-0 break-words text-[clamp(22px,3vw,40px)] font-extrabold uppercase leading-tight outline-none focus:ring-2 focus:ring-[#C8A96B]/50"
              style={{ color: TINTA, fontFamily: FUENTE }}
            >
              {titulo}
            </h2>
            <p className="mb-4 text-[clamp(14px,1.4vw,20px)]" style={{ color: SUAVE }}>
              {tipo !== "dispersion" ? (dos ? datos.columnas[col] : datos.columnas[0] === "Valor" ? "" : datos.columnas[0]) : `${datos.columnas[cy]} frente a ${datos.columnas[cx]} · a trazos, la mediana`}
            </p>
            {tipo === "dispersion" && dos ? (
              <Dispersion datos={datos} cx={cx} cy={cy} todos={todos} />
            ) : tipo === "horizontal" ? (
              <Barras datos={datos} col={dos ? col : 0} ordenar={ordenar} />
            ) : (
              <Columnas datos={datos} col={dos ? col : 0} ordenar={ordenar} />
            )}
            <p className="mt-3 text-right text-xs" style={{ color: SUAVE }}>
              Real Madrid Castilla · {datos.origen === "puntos" ? "cifras leídas de los ejes del gráfico original" : datos.origen === "componente" ? "las cifras con las que se dibuja el gráfico original" : "datos del gráfico original"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

/*
|--------------------------------------------------------------------------
| DESCANSO (28/12/2026) — la sala en la tele del vestuario
|--------------------------------------------------------------------------
|
| Juez de fútbol de la sala: «a pantalla completa, tres láminas que se pasan
| con las flechas o un toque: 1) qué pasa y tres órdenes; 2) por dónde llegan y
| por dónde llegamos; 3) balón parado y duelo que corregir. Titulares de 40 px
| o más, cifras de 28 px o más y nada por debajo de 22 px». Se abre solo al
| llegar el descanso (useVistaSala, en Banquillo.tsx), con la tecla T o con el
| botón del banquillo. Una lámina sin datos no sale.
|
| 2.ª ronda (28/12/2026, los tres jueces): el mismo minuto que el banquillo; las
| órdenes cortas con una referencia; la lámina 3 nunca repite lo de la 1 (sin
| duelo con muestra, «Otra cosa que corregir»); el rótulo dice «Final» o el
| minuto cuando no es el descanso; los tamaños van por ancho y por alto
| (min(vw, vh)) para caber en 1366×768; «tendencia» en carriles y córners con
| menos de 15 acciones; y si se abrió a mano y empieza la 2.ª parte, el aviso
| «Ha empezado la 2.ª parte · Volver» (si se abrió solo, se cierra solo).
*/

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Radio, X } from "lucide-react";

import type { Conclusion } from "@/components/sala/Contexto";
import { minutoSala, ordenesBanquillo, temaDe } from "@/components/sala/Banquillo";
import { NombreEquipo, S } from "@/components/sala/piezas";
import { carriles, cifrasEntre, detalleAbp, enDescanso, nombreEquipoCorto, parteEn, relojEn, type Alerta, type Cifras, type Consigna, type Lado, type Partido } from "@/lib/sala/modelo";

const dos = (v: number) => v.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/* Por ancho y por alto (marketing): en 1366×768 la lámina 1 cabe sin desplazar. */
const H1 = "text-[clamp(30px,min(3.2vw,5vh),72px)] font-black leading-[1.05]";
const CIFRA = "text-[clamp(36px,min(4vw,7vh),96px)] font-black leading-none tabular-nums";
const TEXTO = "text-[clamp(20px,min(1.6vw,2.9vh),36px)] leading-snug";
const ETIQUETA = "text-[clamp(20px,min(1.25vw,2.6vh),30px)] font-bold uppercase tracking-[0.08em]";
/** Menos acciones que esto: tendencia (la misma regla que la sala). */
const POCAS = 15;

function Tarjeta({ children, borde = S.borde }: { children: ReactNode; borde?: string }) {
  return (
    <div className="min-w-0 rounded-3xl p-[2vh]" style={{ background: S.panel, border: `2px solid ${borde}` }}>
      {children}
    </div>
  );
}

export function Descanso({
  p,
  t,
  c,
  titular,
  alertas,
  tocar,
  mirada,
  onCierra,
  segundaEmpezada = false,
  onVolver,
}: {
  p: Partido;
  t: number;
  c: { L: Cifras; V: Cifras };
  titular: string;
  alertas: Alerta[];
  tocar: Consigna[];
  mirada: Conclusion[];
  onCierra: () => void;
  /** Abierto a mano en el descanso y ya en juego la 2.ª parte (useVistaSala). */
  segundaEmpezada?: boolean;
  /** «Volver»: cierra y deja el banquillo. */
  onVolver?: () => void;
}) {
  /* El mismo minuto que el marcador del banquillo. */
  const tm = minutoSala(p, t);
  const final = p.acabado && t >= p.ultimo - 0.01;
  const esDescanso = enDescanso(p, tm);
  const primera = parteEn(p, tm) === 1;
  const v = useMemo(() => (primera ? { desde: 0, hasta: tm, parte: 1 as number | undefined, nombre: "1.ª parte" } : { desde: 0, hasta: tm, parte: undefined, nombre: final ? "todo el partido" : `hasta el ${relojEn(p, tm)}` }), [primera, p, tm, final]);
  const ordenes = useMemo(() => ordenesBanquillo(p, alertas, tocar, mirada, primera || esDescanso ? "1.ª parte" : `hasta el ${relojEn(p, tm)}`, final), [p, alertas, tocar, mirada, primera, esDescanso, tm, final]);
  const yo: Lado = p.nuestro ?? "L";
  const el: Lado = yo === "L" ? "V" : "L";
  const nombre = (l: Lado) => nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre);
  const datos = useMemo(() => {
    const cv = cifrasEntre(p, v.desde, v.hasta, v.parte);
    return {
      c: cv,
      carril: { [yo]: carriles(p, yo, v.desde, v.hasta, v.parte), [el]: carriles(p, el, v.desde, v.hasta, v.parte) } as Record<Lado, ReturnType<typeof carriles>>,
      abp: { [yo]: detalleAbp(p, yo, v.desde, v.hasta, v.parte), [el]: detalleAbp(p, el, v.desde, v.hasta, v.parte) } as Record<Lado, ReturnType<typeof detalleAbp>>,
    };
  }, [p, v, yo, el]);
  /*
   * La lámina 3 (fútbol): el duelo que corregir con muestra; si no lo hay, otra cosa que corregir. Nunca lo que
   * ya dice la lámina 1 (ni la misma conclusión ni el mismo tema).
   */
  const duelo = useMemo(() => {
    const dichas = new Set(ordenes.map((o) => o.conclusion));
    const temas = new Set(ordenes.map((o) => o.tema));
    const libre = (x: Conclusion) => x.tono === "mal" && !x.poca && !dichas.has(x.texto) && !temas.has(temaDe(x.texto));
    return mirada.find((x) => x.de === "Duelo" && libre(x)) ?? mirada.find((x) => libre(x) && !!x.orden) ?? null;
  }, [mirada, ordenes]);
  const tituloDuelo = duelo?.de === "Duelo" ? "Duelo que corregir" : "Otra cosa que corregir";

  /* LAS LÁMINAS: la que no tiene datos no sale. */
  const laminas: { clave: string; titulo: string; cuerpo: ReactNode }[] = [];
  laminas.push({
    clave: "pasa",
    titulo: "Qué pasa",
    cuerpo: (
      <div className="grid min-h-0 gap-[2.4vh]">
        <div className="flex flex-wrap items-center gap-[2vw]">
          <span className="inline-flex items-center gap-4 text-[clamp(26px,min(2.4vw,4.2vh),56px)] font-bold">
            <NombreEquipo p={p} l="L" lado={48} className="flex-row-reverse" />
            <span className="font-mono text-[clamp(44px,min(5vw,8.5vh),120px)] font-black tabular-nums">
              {c.L.goles}-{c.V.goles}
            </span>
            <NombreEquipo p={p} l="V" lado={48} />
          </span>
          <span className={TEXTO} style={{ color: S.suave }}>
            xG <b className="tabular-nums" style={{ color: S.texto }}>{dos(c.L.xg)} – {dos(c.V.xg)}</b> · remates <b className="tabular-nums" style={{ color: S.texto }}>{c.L.tiros} – {c.V.tiros}</b>
          </span>
        </div>
        <p className={H1}>{titular}</p>
        {ordenes.length > 0 && (
          <ol className="grid gap-[1.4vh]" aria-label={final ? "Para la semana" : "Órdenes"}>
            {ordenes.map((o, i) => (
              <li key={o.clave} className="min-w-0 rounded-3xl px-[1.6vw] py-[1.2vh]" style={{ background: "rgba(255,138,61,0.08)", borderLeft: `6px solid ${o.tendencia ? S.tenue : S.aviso}` }}>
                <p className="text-[clamp(24px,min(2vw,3.8vh),46px)] font-bold leading-tight">
                  <span className="mr-3 tabular-nums" style={{ color: S.oro }}>{i + 1}</span>
                  <span style={{ color: S.texto }}>{o.corta}</span>
                </p>
                {o.ref && (
                  <p className={`mt-1 md:line-clamp-2 ${TEXTO}`} style={{ color: S.tenue }}>
                    {o.ref}
                    {o.tendencia ? " · tendencia" : ""}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    ),
  });

  const carrilLamina = (l: Lado, titulo: string, vista: (x: { clave: string; suyo: string; nuestro: string }) => string) => {
    const ca = datos.carril[l];
    if (!ca.total) return null;
    const m = ca.lista.reduce((a, b) => (b.n > a.n ? b : a));
    const cif = l === "L" ? datos.c.L : datos.c.V;
    return (
      <Tarjeta borde={l === el && p.nuestro ? "rgba(255,138,61,0.55)" : "rgba(43,227,160,0.45)"}>
        <p className={ETIQUETA} style={{ color: S.suave }}>{titulo}</p>
        <p className={`mt-1 ${TEXTO}`} style={{ color: S.tenue }}>
          {ca.total} entradas al último tercio · <b style={{ color: S.texto }}>{cif.tiros}</b> remates · <b style={{ color: S.texto }}>{dos(cif.xg)}</b> xG
          {ca.total < POCAS ? " · tendencia" : ""}
        </p>
        <div className="mt-[2vh] grid grid-cols-3 gap-[1vw]">
          {ca.lista.map((x) => {
            const pct = Math.round((x.n / ca.total) * 100);
            const fuerte = x === m;
            return (
              <div key={x.clave} className="min-w-0 rounded-2xl p-[1.4vh] text-center" style={{ background: fuerte ? "rgba(233,196,106,0.14)" : "rgba(255,255,255,0.04)", border: `2px solid ${fuerte ? "rgba(233,196,106,0.7)" : "transparent"}` }}>
                <p className={CIFRA} style={{ color: fuerte ? S.oro : S.texto }}>{pct} %</p>
                <p className={`mt-1 ${TEXTO} font-semibold`}>{vista(x)}</p>
                <p className={TEXTO} style={{ color: S.tenue }}>{x.n} de {ca.total}</p>
              </div>
            );
          })}
        </div>
      </Tarjeta>
    );
  };
  const llegan = carrilLamina(el, p.nuestro ? `Por dónde nos llega ${nombre(el)}` : `Por dónde llega ${nombre(el)}`, (x) => (p.nuestro ? (x.clave === "cen" ? "por dentro" : `nuestra ${x.nuestro}`) : x.suyo));
  const llegamos = carrilLamina(yo, p.nuestro ? "Por dónde llegamos" : `Por dónde llega ${nombre(yo)}`, (x) => (x.clave === "cen" ? "por dentro" : x.suyo.replace("su ", p.nuestro ? "nuestra " : "su ")));
  if (llegan || llegamos)
    laminas.push({
      clave: "llegan",
      titulo: `Por dónde llegan y por dónde llegamos · ${v.nombre}`,
      cuerpo: <div className="grid min-h-0 gap-[2vh] xl:grid-cols-2">{llegan}{llegamos}</div>,
    });

  const abpTarjeta = (l: Lado) => {
    const d = datos.abp[l];
    const remates = d.cornerRemate1 + d.cornerRemate2;
    if (!d.corners && !d.faltasLaterales && !d.faltasDirectas) return null;
    const cifra = (n: ReactNode, que: string) => (
      <div className="min-w-0">
        <p className={CIFRA}>{n}</p>
        <p className={`mt-1 ${TEXTO}`} style={{ color: S.suave }}>{que}</p>
      </div>
    );
    return (
      <Tarjeta borde={l === el && p.nuestro ? "rgba(255,138,61,0.55)" : "rgba(43,227,160,0.45)"}>
        <p className={ETIQUETA} style={{ color: S.suave }}>
          Balón parado de {nombre(l)}
          {d.corners > 0 && d.corners < POCAS && <span className="ml-2 normal-case tracking-normal" style={{ color: S.tenue }}>· tendencia</span>}
        </p>
        <div className="mt-[1.6vh] grid grid-cols-2 gap-[2vh] sm:grid-cols-4">
          {cifra(d.corners, d.corners === 1 ? "córner" : "córners")}
          {d.corners > 0 && cifra(`${d.cornerContacto}/${d.corners}`, "primer contacto ganado")}
          {d.corners > 0 && cifra(remates, "remates tras córner")}
          {d.faltasLaterales + d.faltasDirectas > 0 && cifra(d.faltasLaterales + d.faltasDirectas, "faltas al área o a puerta")}
        </div>
      </Tarjeta>
    );
  };
  const abpEl = abpTarjeta(el);
  const abpYo = abpTarjeta(yo);
  if (abpEl || abpYo || duelo)
    laminas.push({
      clave: "abp",
      titulo: duelo ? (abpEl || abpYo ? `Balón parado y ${tituloDuelo.replace(/^./, (x) => x.toLowerCase())}` : tituloDuelo) : `Balón parado · ${v.nombre}`,
      cuerpo: (
        <div className="grid min-h-0 gap-[2vh]">
          <div className="grid gap-[2vh] xl:grid-cols-2">{abpEl}{abpYo}</div>
          {duelo && (
            <Tarjeta borde="rgba(255,138,61,0.65)">
              <p className={ETIQUETA} style={{ color: S.aviso }}>{tituloDuelo}</p>
              <p className="mt-1 text-[clamp(26px,min(2.2vw,4vh),50px)] font-bold leading-tight">
                {duelo.texto}
                {duelo.orden && <span style={{ color: S.texto }}> → {duelo.orden}</span>}
              </p>
              {duelo.detalle && <p className={`mt-1 ${TEXTO}`} style={{ color: S.tenue }}>{duelo.detalle}</p>}
            </Tarjeta>
          )}
        </div>
      ),
    });

  const n = laminas.length;
  const [i, setI] = useState(0);
  const actual = Math.min(i, n - 1);
  const pasa = useCallback((d: number) => setI((x) => Math.max(0, Math.min(n - 1, Math.min(x, n - 1) + d))), [n]);

  /* Las flechas son del descanso mientras está abierto (en la sala mueven el minuto): se atienden antes y no siguen. */
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.code === "Space") pasa(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") pasa(-1);
      else if (e.key === "Escape") onCierra();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [pasa, onCierra]);
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, []);

  const lamina = laminas[actual];
  return (
    <div
      className="siempre-oscuro fixed inset-0 z-[80] flex cursor-pointer select-none flex-col overflow-y-auto p-[2.4vh] sm:px-[3vw] md:overflow-hidden"
      style={{ background: `radial-gradient(1400px 700px at 50% -10%, rgba(30,70,150,0.4), transparent), ${S.fondo}`, color: S.texto }}
      role="dialog"
      aria-modal="true"
      aria-label={esDescanso ? "Descanso" : final ? "Resumen del partido" : "Modo descanso"}
      /* Un toque: a la derecha, la siguiente; en el tercio izquierdo, la anterior. */
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button, a")) return;
        const r = e.currentTarget.getBoundingClientRect();
        pasa(e.clientX - r.left < r.width / 3 ? -1 : 1);
      }}
    >
      <header className="flex shrink-0 flex-wrap items-center gap-x-[2vw] gap-y-2">
        <p className={ETIQUETA} style={{ color: S.oro }}>
          {esDescanso ? "Descanso" : final ? "Final" : relojEn(p, tm)} · {actual + 1}/{n}
        </p>
        <h1 className={`${H1} min-w-0 flex-1`}>{lamina.titulo}</h1>
        <button type="button" onClick={onCierra} className="inline-flex min-h-[56px] items-center gap-2 rounded-full px-5 text-[22px] font-bold" style={{ border: `2px solid ${S.borde}`, background: "rgba(255,255,255,0.06)" }} title="Cerrar (Esc)">
          <X size={26} aria-hidden /> Cerrar
        </button>
      </header>
      {/* Abierto a mano y ya en juego la 2.ª parte: que no se quede la tele tapada sin saberlo. */}
      {segundaEmpezada && (
        <div className="mt-[1.4vh] flex shrink-0 flex-wrap items-center gap-3 rounded-2xl px-4 py-[1vh]" role="status" style={{ background: "rgba(255,60,90,0.16)", border: "2px solid rgba(255,80,110,0.6)" }}>
          <Radio size={24} className="sala-latido" aria-hidden style={{ color: "#FF6B86" }} />
          <span className={`${TEXTO} font-bold`}>Ha empezado la 2.ª parte</span>
          <button type="button" onClick={onVolver ?? onCierra} className="ml-auto inline-flex min-h-[56px] items-center gap-2 rounded-full px-5 text-[22px] font-bold" style={{ background: "rgba(255,60,90,0.25)", border: "2px solid rgba(255,80,110,0.7)", color: S.texto }}>
            Volver
          </button>
        </div>
      )}
      <div className="mt-[2.4vh] min-h-0 flex-1 md:overflow-y-auto">{lamina.cuerpo}</div>
      <footer className="mt-[1.6vh] flex shrink-0 items-center justify-center gap-4">
        <button type="button" onClick={() => pasa(-1)} disabled={actual === 0} aria-label="Lámina anterior" className="grid h-14 w-14 place-items-center rounded-full disabled:opacity-30" style={{ border: `2px solid ${S.borde}` }}>
          <ChevronLeft size={30} aria-hidden />
        </button>
        {laminas.map((l, k) => (
          <button key={l.clave} type="button" onClick={() => setI(k)} aria-label={`Lámina ${k + 1}: ${l.titulo}`} aria-current={k === actual ? "true" : undefined} className="h-5 rounded-full transition-all" style={{ width: k === actual ? 56 : 20, background: k === actual ? S.oro : "rgba(255,255,255,0.25)" }} />
        ))}
        <button type="button" onClick={() => pasa(1)} disabled={actual === n - 1} aria-label="Lámina siguiente" className="grid h-14 w-14 place-items-center rounded-full disabled:opacity-30" style={{ border: `2px solid ${S.borde}` }}>
          <ChevronRight size={30} aria-hidden />
        </button>
        <span className="hidden text-[22px] lg:inline" style={{ color: S.tenue }}>← → o un toque · Esc cierra · F pantalla completa</span>
      </footer>
    </div>
  );
}

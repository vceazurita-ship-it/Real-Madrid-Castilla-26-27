"use client";

/*
| Piezas pequeñas del estilo visual común (17/12/2026) para robos, pérdidas y
| faltas. No están en components/ui/kit.tsx porque sólo las usan estas tres
| pantallas (y otros agentes editaban el kit a la vez).
|
| · DeltaCuenta: ▲/▼ de una CUENTA frente a su media («▲ +3,9 · media 5,1»). El
|   Delta del kit pinta «pt» o «%», que en un recuento de robos no vale.
| · BarraConMedia (27/12/2026): la cifra en una barra con la raya de nuestra
|   media, para el bloque «Frente a nuestra media» (los jueces: un titular y una
|   barra, sin el párrafo que repetía las cifras).
| · ConclusionesCortas: la caja «Conclusiones» con las 3 primeras a la vista y el
|   resto en un plegable (los jueces: 6 a 8 viñetas eran un muro de texto).
*/

import { ESTADO } from "@/components/ui/kit";
import { Conclusiones } from "@/components/ui/textos-analisis";
import { tinta } from "@/components/data/graficas";

const fmt = (n: number) => (Math.round(Math.abs(n) * 10) / 10).toLocaleString("es-ES", { maximumFractionDigits: 1 });

export function DeltaCuenta({ dif, sentido = null, texto }: { dif: number; sentido?: "mas" | "menos" | null; texto?: string }) {
  if (!Number.isFinite(dif)) return null;
  const r = Math.round(dif * 10) / 10;
  const bueno = sentido && r !== 0 ? (sentido === "mas" ? r > 0 : r < 0) : null;
  const color = bueno == null ? tinta(0.7) : bueno ? ESTADO.bien : ESTADO.alto;
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-white/85">
      <span style={{ color }} aria-hidden>
        {r > 0 ? "▲" : r < 0 ? "▼" : "="}
      </span>
      {r > 0 ? "+" : r < 0 ? "−" : ""}
      {fmt(r)}
      {texto ? <span className="font-sans font-normal text-white/60">· {texto}</span> : null}
    </span>
  );
}

export function ConclusionesCortas({ items, aLaVista = 3, className = "" }: { items: (string | null | undefined | false)[]; aLaVista?: number; className?: string }) {
  const frases = items.filter((x): x is string => Boolean(x && x.trim()));
  if (frases.length <= aLaVista + 1) return <Conclusiones items={frases} className={className} />;
  const resto = frases.slice(aLaVista);
  return (
    <div className={`min-w-0 ${className}`}>
      <Conclusiones items={frases.slice(0, aLaVista)} />
      <details className="group mt-2 rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2">
        <summary className="dedo-44 cursor-pointer list-none text-[13px] font-semibold text-white/75 hover:text-white">
          <span className="font-mono tabular-nums">{resto.length}</span> conclusiones más <span className="text-white/45 group-open:hidden">▾ ver</span>
          <span className="hidden text-white/45 group-open:inline">▴ plegar</span>
        </summary>
        <Conclusiones items={resto} titulo="Más conclusiones" className="mt-2" />
      </details>
    </div>
  );
}

/** La cifra del partido en una barra y nuestra media como raya. `tope`: el final de la escala (100 en un %). */
export function BarraConMedia({ valor, media, tope, color, etiqueta }: { valor: number; media: number; tope: number; color: string; etiqueta: string }) {
  if (!Number.isFinite(valor) || !Number.isFinite(media) || tope <= 0) return null;
  const x = (v: number) => `${Math.max(0, Math.min(100, (v / tope) * 100))}%`;
  return (
    <div className="relative mt-2 h-3 w-full max-w-md rounded-full bg-white/[0.08]" role="img" aria-label={etiqueta} title={etiqueta}>
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: x(valor), background: color }} />
      <div className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full" style={{ left: x(media), background: tinta(0.75) }} />
    </div>
  );
}

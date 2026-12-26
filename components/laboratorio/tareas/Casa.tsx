"use client";

/**
 * LO QUE EL CREADOR SABE DE LA CASA, EN PANTALLA (26/12/2026).
 *
 * - `PanelHoy`: el día que toca según el microciclo (no sólo el calendario),
 *   lo ya planeado hoy y el objetivo del MD con la duración típica de una
 *   tarea en la casa.
 * - `DelRegistro`: al escribir el pedido, lo que ya habéis hecho para eso, al
 *   momento y sin IA, con enlace a su microciclo.
 * - `PastillasEncaje`: si la propuesta cuadra con el día y con lo de hoy.
 * - `ComoLaDel`: «como la del 23/11», con enlace al registro.
 */

import Link from "next/link";
import { CalendarCheck2, History } from "lucide-react";

import { ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";
import { OBJETIVO_MD, fechaCortaCasa, nivelDeEncaje, type Encaje, type Parecida } from "@/lib/laboratorio/tareas-casa";
import type { HoyCasa, PerfilMdCasa } from "@/lib/laboratorio/tareas-pro";

const COLOR_NIVEL: Record<Encaje["nivel"], string> = { bien: ESTADO.bien, ojo: ESTADO.medio, choca: ESTADO.mal };

/** El día: de dónde sale el MD, lo planeado hoy y el objetivo del MD. */
export function PanelHoy({ md, hoy, perfil, fuenteMd }: { md: string; hoy: HoyCasa | null; perfil: PerfilMdCasa | null | undefined; fuenteMd: string }) {
  const obj = OBJETIVO_MD[md];
  const hoyEsEste = hoy && hoy.md === md;
  return (
    <div className="mt-3 grid min-w-0 gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-3 lg:grid-cols-2">
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <CalendarCheck2 size={14} className="shrink-0 text-[#C8A96B]" aria-hidden />
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">Hoy</span>
          <span className="min-w-0 text-[13px] text-white/85">
            {md} · {fuenteMd}
          </span>
        </div>
        {hoyEsEste && hoy.tareas.length > 0 ? (
          <ul className="mt-1.5 flex min-w-0 flex-wrap gap-1.5" aria-label="Ya planeado hoy">
            {hoy.tareas.map((t, i) => (
              <li key={i} className="max-w-full truncate rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[12px] text-white/75" title={[t.tipo, t.contenido, t.formato, t.tiempo ? `${t.tiempo}′` : ""].filter(Boolean).join(" · ")}>
                {t.deCreador ? "✦ " : ""}
                {t.tipo || "Tarea"}
                {t.contenido ? ` · ${t.contenido}` : ""}
                {t.tiempo ? ` · ${t.tiempo}′` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-[12px] text-white/50">{hoyEsEste ? "Aún no hay tareas planeadas hoy." : hoy ? `Hoy es ${hoy.md}: las tareas de ${md} no se cruzan con lo de hoy.` : "Sin microciclo de hoy en este aparato ni en la hoja."}</p>
        )}
      </div>
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">Objetivo {md}</span>
          <InfoTip etiqueta="De dónde sale">
            Espacio e intensidad, del perfil del día de la casa (periodización táctica: MD-4 tensión en espacio reducido, MD-3 duración en espacio amplio, MD-2 velocidad, MD-1 activación). Duración y tareas por sesión, del registro de tareas: mediana de las tareas de entreno de ese MD con tiempo escrito (sin el partido). Claude y Gemini reciben estas cifras y la lista de lo ya planeado hoy.
          </InfoTip>
        </div>
        <p className="mt-1 font-mono text-[12.5px] tabular-nums text-white/80">
          {obj ? `${obj.m2[0]}-${obj.m2[1]} m²/j · int. ${obj.intensidad[0]}-${obj.intensidad[1]}` : ""}
          {perfil ? `${obj ? " · " : ""}tarea ~${perfil.minutosTarea}′ (${perfil.rango[0]}-${perfil.rango[1]}′) · ${String(perfil.tareasSesion).replace(".", ",")} tareas, ${perfil.minutosSesion}′ por sesión` : ""}
        </p>
        {perfil && perfil.tipos.length > 0 && (
          <p className="mt-0.5 truncate text-[12px] text-white/55" title={perfil.tipos.map((t) => `${t.tipo} (${t.n})`).join(" · ")}>
            Lo más vuestro en {md}: {perfil.tipos.slice(0, 4).map((t) => t.tipo).join(" · ")} · base {perfil.tareas} tareas
          </p>
        )}
      </div>
    </div>
  );
}

/** «Ya lo habéis trabajado»: tareas del registro para lo pedido (al momento). */
export function DelRegistro({ lista, onUsar }: { lista: Parecida[]; onUsar?: (p: Parecida) => void }) {
  if (!lista.length) return null;
  return (
    <div className="mt-3 min-w-0">
      <div className="flex items-center gap-2">
        <History size={14} className="text-[#C8A96B]" aria-hidden />
        <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-white/55">Ya lo habéis trabajado · {lista.length}</span>
        <InfoTip etiqueta="Qué es">Tareas del registro de tareas cuyo contenido casa con lo que escribes (sin IA, al momento), primero las del mismo MD y las mejor valoradas. Claude las recibe como ejemplo de cómo lo hacéis. El enlace abre su microciclo en Microciclos; «Partir de ésta» la añade al pedido.</InfoTip>
      </div>
      <ul className="mt-1.5 grid min-w-0 gap-2 md:grid-cols-3">
        {lista.map((p, i) => (
          <li key={i} className="flex min-w-0 flex-col gap-1 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
            <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] tabular-nums text-white/55">
              <span className="font-bold text-[#E9C46A]">{fechaCortaCasa(p.fecha)}</span>· {p.md} {p.rival ? `· ${p.rival}` : ""}
            </span>
            <span className="truncate text-[13px] font-semibold text-white" title={p.tipo}>
              {p.tipo}
              {p.formato ? ` · ${p.formato}` : ""}
              {p.tiempo ? ` · ${p.tiempo}′` : ""}
            </span>
            <span className="line-clamp-2 text-[12px] leading-snug text-white/70">{[p.contenido, p.secundario].filter(Boolean).join(" · ")}</span>
            <span className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[12px]">
              <Link href={p.href} className="text-white/65 underline-offset-2 hover:text-white hover:underline">
                Ver micro {p.micro}
              </Link>
              {onUsar && (
                <button type="button" onClick={() => onUsar(p)} className="text-[#E9C46A] underline-offset-2 hover:underline">
                  Partir de ésta
                </button>
              )}
              {p.valoracion > 0 && <span className="font-mono text-white/45">valorada {p.valoracion}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Las pastillas del encaje (en la tarjeta, sólo lo que no cuadra; en la tarea, todo). */
export function PastillasEncaje({ items, compacto = false }: { items: Encaje[]; compacto?: boolean }) {
  if (!items.length) return null;
  const nivel = nivelDeEncaje(items);
  const ver = compacto ? items.filter((x) => x.nivel !== "bien").slice(0, 2) : items;
  return (
    <span className="flex min-w-0 flex-wrap gap-1">
      {compacto && nivel === "bien" ? (
        <Pastilla color={ESTADO.bien} titulo={items.map((x) => x.texto).join(" · ")}>
          Encaja en el día
        </Pastilla>
      ) : (
        ver.map((x, i) => (
          <Pastilla key={i} color={COLOR_NIVEL[x.nivel]} titulo={x.texto}>
            {x.texto}
          </Pastilla>
        ))
      )}
    </span>
  );
}

/** «Como la del 23/11 · MD-3 · 10v10», con enlace a su microciclo. */
export function ComoLaDel({ p }: { p: Parecida }) {
  return (
    <Link href={p.href} className="block min-w-0 truncate text-[12px] text-white/65 underline-offset-2 hover:text-white hover:underline" title={`${p.tipo} · ${p.formato} · ${[p.contenido, p.secundario].filter(Boolean).join(" · ")}${p.tiempo ? ` · ${p.tiempo}′` : ""}${p.rival ? ` · micro ${p.micro} (${p.rival})` : ""}`}>
      <span className="text-[#C8A96B]">↺</span> Como la del {fechaCortaCasa(p.fecha)} · {p.md}
      {p.formato ? ` · ${p.formato}` : ""}
      {p.contenido ? ` · ${p.contenido}` : ""}
    </Link>
  );
}

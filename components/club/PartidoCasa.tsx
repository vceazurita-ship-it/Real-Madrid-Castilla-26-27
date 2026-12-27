"use client";

/**
 * Un partido de la casa (primer equipo, Real Madrid C, Juvenil A) en una
 * línea: el punto del equipo, la hora (o «hora por confirmar»), el rival y la
 * competición. El color va sólo en el punto; el texto, en tinta (modo día).
 */

import { EQUIPOS_CASA, rivalDe, type EquipoCasa, type PartidoCasa } from "@/lib/club/partidos-casa";

/*
| Un color por equipo (sólo el punto). 27/12/2026 (jueces de fútbol): el azul,
| el verde y el naranja ya eran fases en la barra de cada entreno del
| calendario (transición ofensiva, ofensiva, transición defensiva); ahora la
| casa va en rosa, gris pizarra y marrón, que no repite ninguna fase.
*/
export const COLOR_CASA: Record<EquipoCasa, string> = {
  primer: "#EC4899",
  rmc: "#64748B",
  juvenil: "#92400E",
};

/** Lo mismo como clase (leyendas que piden clase): escrito entero para que Tailwind lo encuentre. */
export const CLASE_CASA: Record<EquipoCasa, string> = {
  primer: "bg-[#EC4899]",
  rmc: "bg-[#64748B]",
  juvenil: "bg-[#92400E]",
};

/** El marcador con el nuestro primero («4-0» ganado fuera), como el del Castilla en el calendario. */
export function marcadorNuestro(p: PartidoCasa) {
  const m = /^(\d+)-(\d+)(.*)$/.exec(p.marcador);
  if (!m) return p.marcador;
  return p.enCasa ? p.marcador : `${m[2]}-${m[1]}${m[3].replace(/\((\d+)-(\d+) pen\.\)/, "($2-$1 pen.)")}`;
}

export const cortoCasa = (k: EquipoCasa) => EQUIPOS_CASA.find((e) => e.k === k)?.corto ?? k;

const titulo = (p: PartidoCasa) =>
  [
    `${EQUIPOS_CASA.find((e) => e.k === p.equipo)?.nombre}: ${p.local} - ${p.visitante}`,
    [p.competicion, p.ronda].filter(Boolean).join(" · "),
    p.jugado ? `resultado ${p.marcador} (local primero)` : p.hora ? `${p.hora} (hora oficial${p.horaRfef ? ", RFEF" : ""})` : "hora por confirmar",
    p.campo,
  ]
    .filter(Boolean)
    .join(" · ");

/** En la casilla del calendario: compacto. 27/12/2026 (jueces de fútbol): en dos líneas (equipo y resultado arriba; el rival entero debajo, hasta dos líneas); antes se cortaba «4-0 en Re…». */
export function PartidoCasaChip({ p }: { p: PartidoCasa }) {
  return (
    <p title={titulo(p)} className="min-w-0 rounded-md border border-white/10 bg-white/[0.03] px-1 py-0.5 text-[11px] leading-tight text-white/80">
      <span className="flex min-w-0 items-center gap-1">
        <span aria-hidden className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: COLOR_CASA[p.equipo] }} />
        <span className="shrink-0 font-semibold">{cortoCasa(p.equipo)}</span>
        {p.jugado ? <span className="font-mono tabular-nums">{marcadorNuestro(p).split(" ")[0]}</span> : p.hora ? <span className="font-mono tabular-nums">{p.hora}</span> : <span className="text-white/50">¿hora?</span>}
      </span>
      <span className="line-clamp-2 block break-words">
        {p.enCasa ? "vs" : "en"} {rivalDe(p)}
      </span>
    </p>
  );
}

/** En una lista (portada, pop-up del día): una fila con todo. */
export function PartidoCasaFila({ p, conFecha = false }: { p: PartidoCasa; conFecha?: boolean }) {
  const dia = conFecha ? new Date(`${p.fecha}T12:00:00`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" }) : "";
  return (
    <li className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 py-1.5" title={titulo(p)}>
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/80">
        <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR_CASA[p.equipo] }} />
        <span className="w-[4.6rem] truncate">{cortoCasa(p.equipo)}</span>
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm text-white">
          {p.enCasa ? "vs " : "en "}
          {rivalDe(p)}
        </span>
        <span className="block truncate text-[11px] text-white/55">{[p.competicion, p.ronda].filter(Boolean).join(" · ")}</span>
      </span>
      <span className="text-right font-mono text-xs tabular-nums text-white/85">
        {dia && <span className="mr-1.5 font-sans text-white/55">{dia}</span>}
        {p.jugado ? marcadorNuestro(p) : p.hora || <span className="font-sans text-white/50">hora por confirmar</span>}
      </span>
    </li>
  );
}

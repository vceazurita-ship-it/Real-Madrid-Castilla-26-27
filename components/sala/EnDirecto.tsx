"use client";

/**
 * LOS PARTIDOS EN DIRECTO AHORA (29/11/2026). El analista: «si se entra en la
 * sala, lo primero que ofrezca sea el partido en directo del Castilla y, si
 * no, los partidos en directo que se estén jugando para elegir cuál ver».
 *
 * - `grande`: al entrar sin Castilla en juego y con otros partidos en
 *   directo, tarjetas grandes para elegir (y «el último del Castilla»).
 * - si no, una tira fina bajo la cabecera para saltar de uno a otro.
 *
 * Sale de los índices del día (opta:directo y, para el administrador,
 * opta:rm): unos pocos KB, que se releen cada 2 minutos.
 */

import { Radio } from "lucide-react";

import { S } from "@/components/sala/piezas";
import { CASTILLA_EN_OPTA, nombreLista } from "@/lib/sala/liga";

export type Fuente = "castilla" | "rm" | "elite";
export type Vivo = { fuente: Fuente; partido: string; equipos: string[]; goles: (number | null)[]; estado: string; grupo: number | null };

const nombre = (e: string) => (e === CASTILLA_EN_OPTA ? "Castilla" : nombreLista(e));
const marcador = (g: (number | null)[]) => (g.length === 2 && g.every((x) => x != null) ? `${g[0]}-${g[1]}` : "–");
const etiqueta = (v: Vivo) => (v.fuente === "rm" ? "Primer equipo" : v.fuente === "elite" ? "Como · PSG · Arsenal" : v.grupo === 0 ? "Grupo del Castilla" : v.grupo === 1 ? "El otro grupo" : "Primera RFEF");

export function EnDirecto({ lista, actual, grande, onElige, onCastilla }: { lista: Vivo[]; actual: string; grande: boolean; onElige: (v: Vivo) => void; onCastilla?: () => void }) {
  if (!lista.length) return null;
  /* El primer equipo y el grupo del Castilla, primero. */
  const orden = [...lista].sort((a, b) => Number(b.fuente === "rm") - Number(a.fuente === "rm") || (a.grupo ?? 9) - (b.grupo ?? 9));
  if (grande) {
    return (
      <section aria-label="Partidos en directo" className="mt-4 rounded-2xl p-4 sm:p-5" style={{ background: S.panel, border: `1px solid ${S.borde}` }}>
        <h2 className="flex items-center gap-2 text-[15px] font-bold uppercase tracking-[0.16em]" style={{ color: S.texto }}>
          <Radio size={16} className="sala-latido" style={{ color: "#FF4D6D" }} aria-hidden /> En directo ahora · elige cuál ver
        </h2>
        <p className="mt-1 text-[13px]" style={{ color: S.tenue }}>
          El Castilla no está jugando. Estos son los partidos que Opta da en juego en este momento.
        </p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {orden.map((v) => (
            <li key={v.fuente + v.partido}>
              <button
                type="button"
                onClick={() => onElige(v)}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition hover:brightness-125"
                style={{ background: "rgba(255,77,109,0.08)", border: "1px solid rgba(255,90,120,0.45)" }}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: S.tenue }}>{etiqueta(v)}</span>
                  <span className="block truncate text-[16px] font-bold" style={{ color: S.texto }}>
                    {nombre(v.equipos[0] ?? "")} – {nombre(v.equipos[1] ?? "")}
                  </span>
                </span>
                <span className="font-mono text-[22px] font-bold tabular-nums" style={{ color: S.texto }}>{marcador(v.goles)}</span>
              </button>
            </li>
          ))}
        </ul>
        {onCastilla && (
          <button type="button" onClick={onCastilla} className="mt-3 text-[13px] font-semibold underline decoration-dotted underline-offset-2" style={{ color: S.suave }}>
            O ver el último partido del Castilla
          </button>
        )}
      </section>
    );
  }
  return (
    <nav aria-label="Partidos en directo" className="sala-desliza -mx-3 mt-2 flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
      <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: "#FF6B86" }}>
        <Radio size={13} className="sala-latido" aria-hidden /> En directo
      </span>
      {orden.map((v) => {
        const es = v.partido === actual;
        return (
          <button
            key={v.fuente + v.partido}
            type="button"
            onClick={() => onElige(v)}
            aria-pressed={es}
            className="inline-flex min-h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-semibold"
            style={{ background: es ? "rgba(255,77,109,0.22)" : "rgba(255,255,255,0.03)", color: es ? S.texto : S.suave, border: `1px solid ${es ? "rgba(255,90,120,0.7)" : S.borde}` }}
            title={etiqueta(v)}
          >
            {nombre(v.equipos[0] ?? "")} <b className="font-mono tabular-nums">{marcador(v.goles)}</b> {nombre(v.equipos[1] ?? "")}
          </button>
        );
      })}
    </nav>
  );
}

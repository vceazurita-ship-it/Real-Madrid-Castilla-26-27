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
 *
 * 30/11/2026: cada equipo con su escudo y/o nombre, según la preferencia de
 * toda la web. El escudo, sólo en Primera RFEF (`escudoDe`, el buscador de la
 * categoría); en el primer equipo y Como/PSG/Arsenal, el nombre.
 *
 * 05/12/2026 (los tres expertos): las tarjetas grandes ya no salen al entrar
 * si el Castilla no juega (se abre su último partido y esto va en la tira);
 * sólo cuando no hay ningún partido del Castilla con acciones. Los nombres,
 * enteros a dos líneas (antes «Juventud Torrem…»), y el estado de Opta
 * («En juego», «Descanso»…) junto al marcador; el minuto, sólo del partido
 * que está abierto (el índice del día no lo trae).
 */

import { Radio } from "lucide-react";

import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { S } from "@/components/sala/piezas";
import { CASTILLA_EN_OPTA, nombreLista } from "@/lib/sala/liga";
import { nombreEquipoCorto } from "@/lib/sala/modelo";

export type Fuente = "castilla" | "rm" | "elite";
export type Vivo = { fuente: Fuente; partido: string; equipos: string[]; goles: (number | null)[]; estado: string; grupo: number | null };

const nombre = (e: string) => (e === CASTILLA_EN_OPTA ? "Castilla" : nombreLista(e));
const marcador = (g: (number | null)[]) => (g.length === 2 && g.every((x) => x != null) ? `${g[0]}-${g[1]}` : "–");
/** El estado de Opta en castellano; lo que no se reconoce no se nombra. */
export function estadoVivo(estado: string): string {
  if (/half.?time|descanso/i.test(estado)) return "Descanso";
  if (/second|2nd/i.test(estado)) return "2.ª parte";
  if (/first|1st/i.test(estado)) return "1.ª parte";
  if (/playing|live|in.?play/i.test(estado)) return "En juego";
  if (/postpon/i.test(estado)) return "Aplazado";
  if (/suspend|abandon/i.test(estado)) return "Suspendido";
  if (/fixture|pre.?match|scheduled/i.test(estado)) return "Por empezar";
  return "";
}
const etiqueta = (v: Vivo) => (v.fuente === "rm" ? "Primer equipo" : v.fuente === "elite" ? "Como · PSG · Arsenal" : v.grupo === 0 ? "Grupo del Castilla" : v.grupo === 1 ? "El otro grupo" : "Primera RFEF");

export function EnDirecto({ lista, actual, grande, onElige, onCastilla, escudoDe, relojActual }: { lista: Vivo[]; actual: string; grande: boolean; onElige: (v: Vivo) => void; onCastilla?: () => void; escudoDe?: (nombre: string) => string | null; /** El minuto del partido abierto («34′»), si es uno de estos. */ relojActual?: string }) {
  if (!lista.length) return null;
  /* El primer equipo y el grupo del Castilla, primero. */
  const orden = [...lista].sort((a, b) => Number(b.fuente === "rm") - Number(a.fuente === "rm") || (a.grupo ?? 9) - (b.grupo ?? 9));
  /* En la tarjeta, el nombre entero a dos líneas; en la tira, el corto («Torremolinos», «Athletic»). */
  const equipo = (v: Vivo, i: 0 | 1, lado: number, entero = false) => {
    const e = v.equipos[i] ?? "";
    const escudo = v.fuente === "castilla" && escudoDe ? escudoDe(e === CASTILLA_EN_OPTA ? "Real Madrid Castilla" : e) : null;
    return entero ? (
      <EtiquetaEquipo nombre={nombre(e)} escudo={escudo} lado={lado} className={i === 0 ? "flex-row-reverse text-right" : ""} textoClassName="whitespace-normal! overflow-visible! leading-tight [overflow-wrap:anywhere]" />
    ) : (
      <EtiquetaEquipo nombre={e === CASTILLA_EN_OPTA ? "Castilla" : nombreEquipoCorto(e)} escudo={escudo} lado={lado} className={i === 0 ? "flex-row-reverse" : ""} />
    );
  };
  /* El minuto si es el partido abierto; si no, el estado de Opta (si se reconoce). */
  const cuando = (v: Vivo) => (v.partido === actual && relojActual ? relojActual : estadoVivo(v.estado));
  if (grande) {
    return (
      <section aria-label="Partidos en directo" className="mt-4 rounded-2xl p-4 sm:p-5" style={{ background: S.panel, border: `1px solid ${S.borde}` }}>
        <h2 className="flex items-center gap-2 text-[15px] font-bold uppercase tracking-[0.16em]" style={{ color: S.texto }}>
          <Radio size={16} className="sala-latido" style={{ color: "#FF4D6D" }} aria-hidden /> En directo ahora · elige cuál ver
        </h2>
        <p className="mt-1 text-[13px]" style={{ color: S.tenue }}>
          El Castilla no está jugando y su archivo no tiene todavía un partido con acciones. Estos son los partidos que Opta da en juego en este momento.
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
                  {/* 30/11/2026: local y visitante con el marcador en medio, como en la tira (antes el marcador iba aparte, a la derecha). */}
                  <span className="mt-0.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-[16px] font-bold" style={{ color: S.texto }}>
                    <span className="flex min-w-0 justify-end">{equipo(v, 0, 22, true)}</span>
                    <span className="grid justify-items-center">
                      <span className="font-mono text-[22px] tabular-nums">{marcador(v.goles)}</span>
                      {cuando(v) && <span className="whitespace-nowrap text-[11px] font-bold uppercase tracking-[0.08em]" style={{ color: "#FF6B86" }}>{cuando(v)}</span>}
                    </span>
                    <span className="flex min-w-0">{equipo(v, 1, 22, true)}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {onCastilla && (
          <button type="button" onClick={onCastilla} className="mt-3 min-h-[32px] pointer-coarse:min-h-[44px] text-[13px] font-semibold underline decoration-dotted underline-offset-2" style={{ color: S.suave }}>
            O ver el último partido del Castilla
          </button>
        )}
      </section>
    );
  }
  /*
   * 11/12/2026 (marketing: «pone EN DIRECTO junto a un partido que no ha
   * empezado»): «En directo» y el punto rojo, sólo si alguno está en juego; si
   * todos están por empezar, «Próximos». La fila se parte en líneas en el móvil
   * (antes se cortaba en «Por emp…»).
   */
  const porEmpezar = (v: Vivo) => estadoVivo(v.estado) === "Por empezar";
  const algunoEnJuego = orden.some((v) => !porEmpezar(v));
  return (
    <nav aria-label={algunoEnJuego ? "Partidos en directo" : "Próximos partidos"} className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5 pb-1">
      <span className="flex shrink-0 items-center gap-1 text-[11px] font-bold uppercase tracking-[0.12em]" style={{ color: algunoEnJuego ? "#FF6B86" : S.suave }}>
        {algunoEnJuego ? <Radio size={13} className="sala-latido" aria-hidden /> : null} {algunoEnJuego ? "En directo" : "Próximos"}
      </span>
      {orden.map((v) => {
        const es = v.partido === actual;
        const previo = porEmpezar(v);
        return (
          <button
            key={v.fuente + v.partido}
            type="button"
            onClick={() => onElige(v)}
            aria-pressed={es}
            className="inline-flex min-h-[32px] pointer-coarse:min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-[12px] font-semibold"
            style={{ background: es ? "rgba(255,77,109,0.22)" : "rgba(255,255,255,0.03)", color: es ? S.texto : S.suave, border: `1px solid ${es ? "rgba(255,90,120,0.7)" : S.borde}` }}
            title={`${etiqueta(v)} · ${nombre(v.equipos[0] ?? "")} – ${nombre(v.equipos[1] ?? "")}${cuando(v) ? ` · ${cuando(v)}` : ""}`}
          >
            {equipo(v, 0, 16)} <b className="font-mono tabular-nums">{marcador(v.goles)}</b> {equipo(v, 1, 16)}
            {cuando(v) && <span className="text-[11px] font-bold" style={{ color: previo ? S.tenue : "#FF6B86" }}>· {cuando(v)}</span>}
          </button>
        );
      })}
    </nav>
  );
}

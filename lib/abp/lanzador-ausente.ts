/**
 * ¿JUEGA EL QUE SACA LOS CÓRNERS? (ABP del rival, 28/12/2026, los tres jueces)
 *
 * «Quién lo lanza» mandaba vigilar los ≈44 córners de Gori Gracia (CE Europa)
 * cuando la Ficha del rival ya decía que no había jugado ninguna de sus tres
 * últimas jornadas. Aquí se mira, con Opta:
 *
 * - El lanzador principal: el de más córners sacados en la temporada
 *   (`opta:jugadores`, columna `Corners`).
 * - Cuántos de los últimos partidos del equipo lleva SIN JUGAR, seguidos y
 *   desde el último (`opta:partidos` por fecha y los minutos de
 *   `opta:jugadores-partidos`). Un partido cuyos minutos aún no han llegado
 *   corta la cuenta: sin dato no se afirma que no jugó.
 * - Quién sacó los córners del equipo en esos partidos (`opta:abp-eventos`,
 *   que trae cada saque dos veces —una por equipo— y sin equipo: el saque es
 *   del equipo si el lanzador jugó ese partido con él).
 */

import { normalizePlayerName } from "@/lib/playerImages";
import { num, type Celda, type TablaOpta } from "@/lib/opta";
import { partidosDelEquipo } from "@/lib/rivals/ultimos-partidos-opta";

type Fila = Record<string, Celda>;

/** Desde cuántos partidos seguidos sin jugar se avisa. */
export const SIN_JUGAR_AVISO = 2;

export type LanzadorAusente = {
  /** El nombre de Opta del lanzador principal. */
  lanzador: string;
  /** Córners que ha sacado en la temporada (Opta). */
  corners: number;
  /** Partidos seguidos, desde el último del equipo, en los que no ha jugado. */
  sinJugar: number;
  /** Quién sacó los córners del equipo en esos partidos, el que más. */
  sustituto: { lanzador: string; corners: number; de: number } | null;
};

const llano = (t: unknown) => normalizePlayerName(String(t ?? "")).trim();

export function lanzadorAusente({
  teamId,
  partidos,
  jugadores,
  jugPartidos,
  abp,
}: {
  teamId: string;
  partidos: Fila[];
  jugadores: Fila[];
  jugPartidos: Fila[];
  abp: TablaOpta | null;
}): LanzadorAusente | null {
  if (!teamId) return null;

  const principal = jugadores
    .filter((f) => String(f.teamId ?? "") === teamId && (num(f.Corners) ?? 0) > 0)
    .sort((a, b) => (num(b.Corners) ?? 0) - (num(a.Corners) ?? 0))[0];
  if (!principal) return null;

  const idPrincipal = String(principal.playerId ?? "");
  const suyos = jugPartidos.filter((f) => String(f.teamId ?? "") === teamId);
  /* Por partido: quién jugó (con minutos) y si hay dato de ese partido. */
  const jugaron = new Map<string, Set<string>>();
  const nombres = new Map<string, Set<string>>();
  for (const f of suyos) {
    const p = String(f.partido ?? "");
    if (!jugaron.has(p)) {
      jugaron.set(p, new Set());
      nombres.set(p, new Set());
    }
    if ((num(f.Min) ?? 0) > 0) {
      jugaron.get(p)!.add(String(f.playerId ?? ""));
      nombres.get(p)!.add(llano(f.jugador));
    }
  }

  const ausentes: string[] = [];
  for (const { partido } of partidosDelEquipo(teamId, partidos)) {
    const quien = jugaron.get(partido);
    if (!quien || quien.size === 0) break;
    if (quien.has(idPrincipal)) break;
    ausentes.push(partido);
  }

  if (ausentes.length < SIN_JUGAR_AVISO) return { lanzador: String(principal.jugador ?? ""), corners: Math.round(num(principal.Corners) ?? 0), sinJugar: ausentes.length, sustituto: null };

  /* Los córners del equipo en esos partidos, de uno en uno. */
  const cuenta = new Map<string, { lanzador: string; n: number }>();
  let total = 0;
  if (abp) {
    const c = (col: string) => abp.cols.indexOf(col);
    const [iP, iA, iParte, iSeg, iL] = [c("partido"), c("abp"), c("parte"), c("segundo"), c("lanzador")];
    const dentro = new Set(ausentes);
    const vistos = new Set<string>();
    for (const f of abp.filas) {
      const partido = String(f[iP] ?? "");
      if (!dentro.has(partido) || f[iA] !== "corner") continue;
      const lanzador = String(f[iL] ?? "").trim();
      if (!lanzador || !nombres.get(partido)?.has(llano(lanzador))) continue;
      const k = `${partido}|${f[iParte]}|${f[iSeg]}|${llano(lanzador)}`;
      if (vistos.has(k)) continue;
      vistos.add(k);
      total += 1;
      const a = cuenta.get(llano(lanzador)) ?? { lanzador, n: 0 };
      a.n += 1;
      cuenta.set(llano(lanzador), a);
    }
  }
  const primero = [...cuenta.values()].sort((a, b) => b.n - a.n)[0];

  return {
    lanzador: String(principal.jugador ?? ""),
    corners: Math.round(num(principal.Corners) ?? 0),
    sinJugar: ausentes.length,
    sustituto: primero ? { lanzador: primero.lanzador, corners: primero.n, de: total } : null,
  };
}

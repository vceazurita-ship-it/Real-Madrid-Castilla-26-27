/**
 * NUESTRO CALENDARIO, DE LA WEB DEL CLUB (30/12/2026).
 *
 * El analista: «si necesitas reemplazar BeSoccer por otras aplicaciones igual de
 * fiables, hazlo; dejemos de tener errores porque no esté habilitado». BeSoccer
 * sirve una página antirrobots desde el 02/12 (y SofaScore contesta 403 a todo lo
 * que no sea su web: no se intenta saltar ninguna de las dos). La fuente nueva
 * es la oficial: el calendario de realmadrid.com (lib/club/partidos-casa.ts), que
 * trae al Castilla con su jornada, la hora oficial (`isScheduled`), el marcador y
 * hasta el id de Opta de cada partido.
 *
 * El documento `castilla:calendario` no cambia de forma (PartidoBeSoccer): los
 * nombres de los rivales se conservan como estaban (los de antes) para que nada
 * que los case deje de casarlos; sólo un partido nuevo entra con el nombre del club.
 */
import type { Crudo } from "@/lib/club/partidos-casa";
import type { PartidoCastilla } from "@/lib/castilla/calendario";

export const TAG_CASTILLA = "realmadrid-com:sports/futbol/cantera-masculina/castilla";

const madrid = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const AMISTOSO = /^(amistoso|club friendlies|friendl)/i;
/** Como lo guardaba BeSoccer (y lo escribe scripts/rfef-horarios.mjs). */
const NOSOTROS = "RM Castilla";

/** «2026-12-20T16:00» (hora de Madrid) → «2026-12-20T16:00:00+01:00», el formato del documento. */
export function conDesfase(local: string) {
  const [f, h] = local.split("T");
  const nombre = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Madrid", timeZoneName: "shortOffset" }).formatToParts(new Date(`${f}T12:00:00Z`)).find((x) => x.type === "timeZoneName")?.value ?? "GMT+1";
  const horas = Number(nombre.replace("GMT", "") || 0);
  return `${f}T${h}:00${horas >= 0 ? "+" : "-"}${String(Math.abs(horas)).padStart(2, "0")}:00`;
}
const sinHora = (cuando: string) => /T00:00/.test(cuando);
const NOSOTROS_CLUB = /castilla|real madrid ii/i;

/** Los partidos de liga del Castilla en el calendario del club, como los daba BeSoccer (nombres del club). */
export function delClub(crudos: Crudo[]): PartidoCastilla[] {
  const out: PartidoCastilla[] = [];
  for (const c of crudos) {
    const tags = ([] as (string | null | undefined)[]).concat(c.squad?.tag ?? []);
    if (!tags.includes(TAG_CASTILLA)) continue;
    if (AMISTOSO.test(c.competition?.name ?? "")) continue;
    const jornada = Number(String(c.week ?? "").trim());
    if (!Number.isInteger(jornada) || jornada < 1) continue;
    const t = Date.parse(c.dateTime ?? "");
    if (!Number.isFinite(t)) continue;
    const [fecha, hora] = madrid.format(new Date(t)).split(" ");
    const jugado = c.status === "finished" && c.homeTeamScoreTotal != null && c.awayTeamScoreTotal != null;
    const local = (c.homeTeam?.name ?? "").trim();
    const visitante = (c.awayTeam?.name ?? "").trim();
    out.push({
      jornada,
      cuando: conDesfase(`${fecha}T${c.isScheduled ? hora : "00:00"}`),
      local: NOSOTROS_CLUB.test(local) ? NOSOTROS : local,
      visitante: NOSOTROS_CLUB.test(visitante) ? NOSOTROS : visitante,
      golesLocal: jugado ? Number(c.homeTeamScoreTotal) : null,
      golesVisitante: jugado ? Number(c.awayTeamScoreTotal) : null,
    });
  }
  return out;
}

const esNuestro = (n: string) => /castilla/i.test(n);
const rivalDe = (p: PartidoCastilla) => (esNuestro(p.local) ? p.visitante : p.local);

/**
 * Junta lo del club con lo que ya había. Por jornada: manda el club en fecha,
 * hora (si la tiene oficial; si no, se queda la hora que hubiera para ese día),
 * campo y marcador; el nombre del rival, el de antes si lo había.
 */
export function juntaConPrevio(club: PartidoCastilla[], previos: PartidoCastilla[]): { partidos: PartidoCastilla[]; nuevos: number; cambiados: number } {
  const porJornada = new Map(previos.map((p) => [p.jornada, p]));
  let nuevos = 0, cambiados = 0;
  const usados = new Set<number>();
  const partidos = club.map((c) => {
    const p = porJornada.get(c.jornada);
    if (!p) {
      nuevos++;
      return c;
    }
    usados.add(c.jornada);
    const rival = rivalDe(p) || rivalDe(c);
    const nuestro = esNuestro(p.local) ? p.local : esNuestro(p.visitante) ? p.visitante : NOSOTROS;
    const enCasa = esNuestro(c.local);
    /*
     * La hora: @Primera_RFEF manda («donde primero salen y son 100 % fiables», el
     * analista, 30/12/2026). Una hora que puso rfef-horarios.mjs (horaDe «@…») no
     * se toca nunca; tampoco una hora que ya había ese mismo día (las de la RFEF
     * de antes de la marca). La del club entra sólo donde no había hora o la
     * fecha ha cambiado.
     */
    const horaDe = (p as { horaDe?: string }).horaDe;
    const mismoDia = p.cuando.slice(0, 10) === c.cuando.slice(0, 10);
    const cuando = horaDe?.startsWith("@") || (mismoDia && (!sinHora(p.cuando) || sinHora(c.cuando))) ? p.cuando : c.cuando;
    const golesLocal = c.golesLocal ?? p.golesLocal;
    const golesVisitante = c.golesVisitante ?? p.golesVisitante;
    const r: PartidoCastilla = { jornada: c.jornada, cuando, local: enCasa ? nuestro : rival, visitante: enCasa ? rival : nuestro, golesLocal, golesVisitante, ...(horaDe ? { horaDe } : {}) } as PartidoCastilla;
    if (r.cuando !== p.cuando || r.local !== p.local || r.golesLocal !== p.golesLocal || r.golesVisitante !== p.golesVisitante) cambiados++;
    return r;
  });
  /* Lo de antes que el club no trae (no debería pasar), se queda. */
  for (const p of previos) if (!usados.has(p.jornada) && !partidos.some((x) => x.jornada === p.jornada)) partidos.push(p);
  partidos.sort((a, b) => a.cuando.localeCompare(b.cuando));
  return { partidos, nuevos, cambiados };
}

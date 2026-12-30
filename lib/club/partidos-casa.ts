/**
 * LOS PARTIDOS DE LA CASA (19/12/2026).
 *
 * Petición del analista: «en el calendario del club hay que añadir los horarios
 * de los partidos del primer equipo, del Real Madrid C y del Juvenil A —liga,
 * Champions y Copa del Rey del primer equipo; Youth League y Copa del Juvenil
 * A; liga del Real Madrid C— según sean oficiales, y que se vean en la portada
 * los de la semana además del nuestro».
 *
 * La fuente es la oficial del club: el calendario de realmadrid.com, que su
 * propia web pide sin clave ni sesión a publish.realmadrid.com (consulta
 * GraphQL guardada «diaryV2», un GET; el robots.txt de ese dominio permite
 * `*.json*`). Trae todas las secciones; se filtra por `squad.tag`. Una hora
 * sólo es oficial con `isScheduled: true`: sin ella el club pone la medianoche
 * UTC del domingo de la jornada, y aquí sale «hora por confirmar».
 *
 * La Copa del Rey Juvenil sale cuando el club la publica (se juega en
 * primavera). El Real Madrid C toma día y hora de la RFEF cuando el club aún no
 * los tiene (lib/club/horarios-rfef.ts, PDF semanal de rfef.es);
 * marcadores.rfef.es cierra su robots.txt a todo: no se usa.
 */

export type EquipoCasa = "primer" | "rmc" | "juvenil";

export const EQUIPOS_CASA: { k: EquipoCasa; nombre: string; corto: string; tag: string }[] = [
  { k: "primer", nombre: "Primer equipo", corto: "1.er equipo", tag: "realmadrid-com:sports/futbol/primer-equipo-masculino" },
  { k: "rmc", nombre: "Real Madrid C", corto: "RM C", tag: "realmadrid-com:sports/futbol/cantera-masculina/realmadrid-c" },
  { k: "juvenil", nombre: "Juvenil A", corto: "Juvenil A", tag: "realmadrid-com:sports/futbol/cantera-masculina/juvenil-a" },
];

export type PartidoCasa = {
  id: string;
  equipo: EquipoCasa;
  competicion: string;
  /** «J17», «Octavos de final»… o vacío. */
  ronda: string;
  /** AAAA-MM-DD en Madrid. */
  fecha: string;
  /** HH:MM en Madrid; vacío = hora por confirmar. */
  hora: string;
  local: string;
  visitante: string;
  enCasa: boolean;
  campo: string;
  jugado: boolean;
  /** «2-1», local primero; vacío si no se ha jugado. */
  marcador: string;
  escudoLocal?: string;
  escudoVisitante?: string;
  /** Día y hora tomados del PDF de horarios de la RFEF (el club aún no los tenía o no cuadraban). */
  horaRfef?: boolean;
};

/** Pone a los partidos del RM C de Segunda Federación el día y la hora oficiales de la RFEF. */
export function conHorariosRfef(partidos: PartidoCasa[], rfef: { jornada: number; fecha: string; hora: string }[]): PartidoCasa[] {
  return partidos.map((p) => {
    if (p.equipo !== "rmc" || p.jugado || p.competicion !== "Segunda Federación") return p;
    const h = rfef.find((r) => `J${r.jornada}` === p.ronda);
    if (!h || !h.hora || (h.fecha === p.fecha && h.hora === p.hora)) return p;
    return { ...p, fecha: h.fecha, hora: h.hora, horaRfef: true };
  });
}

/** Los nombres del club, en los de la app. */
const COMPETICION: Record<string, string> = {
  "La Liga": "LaLiga",
  "Champions League": "Champions",
  "Segunda División RFEF": "Segunda Federación",
  "UEFA Youth League": "Youth League",
  "U20 Intercontinental Cup": "Intercontinental Sub-20",
};

/** Los amistosos no son competición oficial: no entran (el club los llama de dos maneras). */
const AMISTOSO = /^(amistoso|club friendlies|friendl)/i;

/** ¿Es nuestro el local? `playAsHome` del club no es fiable (el Juvenil A en su campo salía «fuera»). */
const NUESTRO = /^(real madrid( c| castilla)?|juvenil a)$/i;

const madrid = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

export type Crudo = {
  id?: string;
  slug?: string;
  week?: string | null;
  dateTime?: string | null;
  isScheduled?: boolean;
  status?: string;
  playAsHome?: boolean;
  competition?: { name?: string } | null;
  venue?: { name?: string | null } | null;
  homeTeam?: { name?: string; logo?: { _publishUrl?: string } | null } | null;
  awayTeam?: { name?: string; logo?: { _publishUrl?: string } | null } | null;
  homeTeamScoreTotal?: string | null;
  awayTeamScoreTotal?: string | null;
  homeTeamPenaltiesScoreTotal?: string | null;
  awayTeamPenaltiesScoreTotal?: string | null;
  /** El club lo da como lista («["realmadrid-com:sports/…"]»). */
  squad?: { tag?: string | string[] | null } | null;
};

export function leePartido(c: Crudo): PartidoCasa | null {
  const tags = ([] as (string | null | undefined)[]).concat(c.squad?.tag ?? []);
  const equipo = EQUIPOS_CASA.find((e) => tags.includes(e.tag))?.k;
  const t = Date.parse(c.dateTime ?? "");
  if (!equipo || !Number.isFinite(t) || AMISTOSO.test(c.competition?.name ?? "")) return null;
  const [fecha, hora] = madrid.format(new Date(t)).split(" ");
  const ronda = String(c.week ?? "").trim();
  const jugado = c.status === "finished" && c.homeTeamScoreTotal != null && c.awayTeamScoreTotal != null;
  const pen = c.homeTeamPenaltiesScoreTotal != null && c.awayTeamPenaltiesScoreTotal != null ? ` (${c.homeTeamPenaltiesScoreTotal}-${c.awayTeamPenaltiesScoreTotal} pen.)` : "";
  const nombre = c.competition?.name ?? "";
  return {
    id: String(c.id ?? c.slug ?? `${equipo}-${t}`),
    equipo,
    competicion: COMPETICION[nombre] ?? nombre,
    ronda: /^\d+$/.test(ronda) ? `J${ronda}` : ronda.replace(/^Jornada\s+/i, "J"),
    fecha,
    hora: c.isScheduled ? hora : "",
    local: c.homeTeam?.name ?? "",
    visitante: c.awayTeam?.name ?? "",
    enCasa: NUESTRO.test((c.homeTeam?.name ?? "").trim()) || (!NUESTRO.test((c.awayTeam?.name ?? "").trim()) && Boolean(c.playAsHome)),
    campo: c.venue?.name ?? "",
    jugado,
    marcador: jugado ? `${c.homeTeamScoreTotal}-${c.awayTeamScoreTotal}${pen}` : "",
    ...(c.homeTeam?.logo?._publishUrl ? { escudoLocal: c.homeTeam.logo._publishUrl } : {}),
    ...(c.awayTeam?.logo?._publishUrl ? { escudoVisitante: c.awayTeam.logo._publishUrl } : {}),
  };
}

const URL_DIARIO = (desde: string, hasta: string) =>
  `https://publish.realmadrid.com/graphql/execute.json/realmadridmastersite/diaryV2%3BfromDate=${desde}T00:00:00.000Z%3BtoDate=${hasta}T23:59:00.000Z%3Balang=/content/dam/portals/realmadrid-com/es-es/sports/`;

/** Un tramo del calendario del club (fechas AAAA-MM-DD, en UTC). Sólo en el servidor. */
export async function traeTramo(desde: string, hasta: string): Promise<PartidoCasa[]> {
  return (await traeCrudos(desde, hasta)).map(leePartido).filter((p): p is PartidoCasa => p != null);
}

/** Los partidos tal cual los da el club, de todas las secciones (30/12/2026: también lo usa el calendario del Castilla). */
export async function traeCrudos(desde: string, hasta: string): Promise<Crudo[]> {
  const r = await fetch(URL_DIARIO(desde, hasta), {
    headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (RMCF Castilla, calendario del club)" },
    signal: AbortSignal.timeout(40_000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`realmadrid.com ${r.status}`);
  const j = (await r.json()) as { data?: { matchList?: { items?: Crudo[] } } };
  return j.data?.matchList?.items ?? [];
}

/** La temporada en curso (julio a junio) en tramos de tres meses, para que cada consulta sea corta. */
export function tramosDeTemporada(hoy = new Date()): [string, string][] {
  const y = hoy.getUTCMonth() >= 6 ? hoy.getUTCFullYear() : hoy.getUTCFullYear() - 1;
  return [
    [`${y}-07-01`, `${y}-09-30`],
    [`${y}-10-01`, `${y}-12-31`],
    [`${y + 1}-01-01`, `${y + 1}-03-31`],
    [`${y + 1}-04-01`, `${y + 1}-06-30`],
  ];
}

/** Lunes a domingo de la semana de `hoy` (AAAA-MM-DD). */
export function semanaDe(hoy: Date): { desde: string; hasta: string } {
  const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const lunes = new Date(d);
  lunes.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const domingo = new Date(lunes);
  domingo.setDate(lunes.getDate() + 6);
  const k = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  return { desde: k(lunes), hasta: k(domingo) };
}

/** El rival visto desde nuestro equipo. */
export const rivalDe = (p: PartidoCasa) => (p.enCasa ? p.visitante : p.local);

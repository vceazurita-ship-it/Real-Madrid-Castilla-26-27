/*
| EL MISMO JUGADOR EN WYSCOUT Y EN OPTA (01/12/2026)
|
| Para el cara a cara con la élite de la ficha individual con «Opta + Wyscout»:
| cada elegido tiene que estar en las dos fuentes. Wyscout escribe «K. Mbappé»
| y «Real Madrid»; Opta, «Kylian Mbappé Lottin» y «Real Madrid CF». Se casa
| dentro de la misma competición: primero el equipo (alguna palabra de verdad
| en común) y, entre los de ese equipo, el nombre con `casaNombre` (apellido
| sin duda). Si el equipo no casa, sólo vale el nombre idéntico. Lo que no se
| resuelve sin duda se deja sin pareja: mejor una cuña vacía que otro jugador.
*/

import { casaNombre } from "@/lib/data-analisis/once";
import { normalizePlayerName } from "@/lib/playerImages";

/** Liga de Wyscout (como la sirve /api/data-elite) → clave de `opta:elite-jugadores:<clave>`. */
export const LIGA_W_A_OPTA: Record<string, string> = {
  Primera: "laliga",
  Premier: "premier",
  "Serie A": "serie-a",
  "Ligue 1": "ligue-1",
  Champions: "champions",
};
export const LIGA_OPTA_A_W: Record<string, string> = Object.fromEntries(Object.entries(LIGA_W_A_OPTA).map(([w, o]) => [o, w]));

const RUIDO = new Set(["fc", "cf", "ac", "as", "ssc", "sc", "afc", "ud", "cd", "rc", "rcd", "sd", "ca", "club", "de", "del", "la", "le", "calcio", "football", "futbol", "sad", "1907", "1909", "1913", "1899", "1900", "1901", "1904", "1905", "1906"]);

/** «Atlético de Madrid» → ["atletico", "madrid"]. */
export function palabrasEquipo(equipo: string) {
  return normalizePlayerName(equipo)
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((p) => p.length >= 3 && !RUIDO.has(p));
}

/* Los que no comparten ninguna palabra con su otro nombre. */
const ALIAS_EQUIPO: Record<string, string> = {
  internazionale: "inter",
  psg: "paris",
  wolves: "wolverhampton",
  spurs: "tottenham",
};

const DEBILES = new Set(["manchester", "madrid", "milan", "sevilla", "bilbao", "london", "paris", "lyon", "roma", "genova", "verona", "real", "deportivo", "city", "united", "town", "county", "sporting", "racing", "olympique", "stade", "athletic", "atletico", "hotspur", "albion", "rovers", "wanderers"]);

export function mismoEquipo(a: string, b: string) {
  const pa = palabrasEquipo(a).map((p) => ALIAS_EQUIPO[p] ?? p);
  const pb = palabrasEquipo(b).map((p) => ALIAS_EQUIPO[p] ?? p);
  if (!pa.length || !pb.length) return false;
  /* Todas las palabras de uno están en el otro: «Atlético Madrid» y «Atlético de Madrid», «Real Madrid» y «Real Madrid CF». */
  if (pa.every((p) => pb.includes(p)) || pb.every((p) => pa.includes(p))) return true;
  /* «Manchester City» y «Manchester United» comparten «manchester»: si los dos tienen más de una palabra, tiene que coincidir también otra. */
  const comunes = pa.filter((p) => pb.some((q) => q === p || (p.length >= 5 && q.length >= 5 && (q.startsWith(p) || p.startsWith(q)))));
  if (!comunes.length) return false;
  /* Palabras que comparten equipos distintos: la ciudad («Manchester») o el apellido del club («Real», «City», «United»). */
  const distintivas = comunes.filter((p) => !DEBILES.has(p));
  if (distintivas.length) return true;
  /* Sólo una palabra débil en común: vale si a uno de los dos no le queda otra palabra («Milan» con «AC Milan»), no «Inter» con «Milan». */
  return pa.length === 1 || pb.length === 1;
}

/**
 * Para cada uno de `deAqui`, su pareja en `deAlli` (o undefined), dentro de su
 * competición. `ligaDe`/`equipoDe`/`nombreDe` dicen cómo leer cada lado.
 */
export function cruza<A, B>(
  deAqui: A[],
  deAlli: B[],
  lee: {
    ligaA: (a: A) => string;
    equipoA: (a: A) => string;
    nombreA: (a: A) => string;
    ligaB: (b: B) => string;
    equipoB: (b: B) => string;
    nombreB: (b: B) => string;
  },
): Map<A, B> {
  /* La «ı» turca sin punto no la quita el normalizador: «Kadıoğlu» y «Kadioglu». */
  const nA = (a: A) => lee.nombreA(a).replace(/ı/g, "i");
  const nB = (b: B) => lee.nombreB(b).replace(/ı/g, "i");
  const porLiga = new Map<string, B[]>();
  for (const b of deAlli) porLiga.set(lee.ligaB(b), [...(porLiga.get(lee.ligaB(b)) ?? []), b]);
  const sale = new Map<A, B>();
  /* Equipos por liga hay unos veinte: la comparación de equipos se guarda por pareja. */
  const equipos = new Map<string, boolean>();
  const igual = (x: string, y: string) => {
    const k = `${x}|${y}`;
    let v = equipos.get(k);
    if (v === undefined) equipos.set(k, (v = mismoEquipo(x, y)));
    return v;
  };
  for (const a of deAqui) {
    const deSuLiga = porLiga.get(lee.ligaA(a)) ?? [];
    if (!deSuLiga.length) continue;
    const deSuEquipo = deSuLiga.filter((b) => igual(lee.equipoA(a), lee.equipoB(b)));
    const pareja =
      (deSuEquipo.length ? casaNombre(nA(a), deSuEquipo, nB) : null) ??
      deSuLiga.find((b) => normalizePlayerName(nB(b)) === normalizePlayerName(nA(a))) ??
      null;
    if (pareja) sale.set(a, pareja);
  }
  return sale;
}

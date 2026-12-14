/**
 * UN SOLO NOMBRE PARA CADA EQUIPO (24/10/2026).
 *
 * Cada fuente escribe el club a su manera: «Atlético Madrid B» (Wyscout),
 * «Atlético Madrileño» (BeSoccer), «ATL MADRID B» (la hoja de registro),
 * «Teruel» / «C.D. Teruel» / «CD TERUEL», «Juventud Torremolinos» /
 * «Juventud de Torremolinos CF». En pantalla tiene que salir siempre igual:
 * el del calendario de la liga (`lib/quiniela/calendario.ts`), que es el que
 * usa el resto de la plataforma.
 *
 * Esto es sólo para MOSTRAR. Para cruzar datos entre fuentes sigue valiendo
 * `mismoClub` (`lib/rivals/mismoClub.ts`).
 */

import { claveClub } from "@/lib/rivals/mismoClub";

/** [nombre en pantalla, ...variantes que se ven por ahí]. */
const EQUIPOS: string[][] = [
  ["Atlético Madrileño", "Atlético Madrid B", "ATL MADRID B", "At. Madrid B", "Atlético de Madrid B", "Atl. Madrileño"],
  ["CD Teruel", "Teruel", "C.D. Teruel", "CD TERUEL"],
  ["Algeciras CF", "Algeciras"],
  ["Juventud de Torremolinos CF", "Juventud Torremolinos", "Torremolinos", "Juventud de Torremolinos"],
  /* 17/11/2026 (ronda 20): Opta lo escribe «Sant Andreu» y el etiquetado «UE Sant Andreu». */
  ["UE Sant Andreu", "Sant Andreu", "U.E. Sant Andreu"],
  /* 30/11/2026 (jueces): Opta escribe «Villarreal II» y el mapa de la liga, «Villarreal B». */
  ["Villarreal B", "Villarreal II", "Villarreal CF B", "Villarreal CF II"],
];

const POR_CLAVE = new Map<string, string>(
  EQUIPOS.flatMap(([bueno, ...variantes]) => [bueno, ...variantes].map((v) => [claveClub(v), bueno] as const)),
);

/*
| NOMBRE CORTO (14/12/2026, jueces): en selectores, listas y etiquetas de
| gráficos salían «Algeciras CF», «UE Sant Andreu», «Juventud de Torremolinos
| CF» o «Andreu» a secas. `nombreEquipo(n, "corto")` da el nombre con el que se
| les conoce: sin las siglas de sociedad (CF, UD, CD, UE, CE…) y con los
| casos que no salen por regla, a mano. Por defecto («largo»), lo de siempre.
*/
const CORTOS: Record<string, string> = {
  "Juventud de Torremolinos CF": "Torremolinos",
  "Atlético Madrileño": "At. Madrileño",
  "Real Madrid Castilla": "Castilla",
  "Rayo Majadahonda": "Majadahonda",
  "CF Talavera de la Reina": "Talavera",
  "Talavera de la Reina": "Talavera",
  "Deportivo Fabril": "Fabril",
};
const SIGLAS = /^(?:CD|UD|UE|CE|SD|CF|FC|AD|RC|RCD|CP|SCR|AE|CDA|Club)\s+|\s+(?:CF|FC|SAD|UD|CD|AD|CP|CFF)$/g;

/** El nombre de pantalla de un equipo; el que no está en la tabla se queda como viene. Con «corto», sin siglas («Algeciras», «Sant Andreu»). */
export function nombreEquipo(nombre: string, forma: "largo" | "corto" = "largo"): string {
  const largo = POR_CLAVE.get(claveClub(nombre)) ?? nombre;
  if (forma === "largo") return largo;
  if (CORTOS[largo]) return CORTOS[largo];
  const sin = largo.replace(SIGLAS, "").replace(SIGLAS, "").trim();
  return sin || largo;
}

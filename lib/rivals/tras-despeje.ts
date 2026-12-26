/**
 * CUANDO EL RIVAL DESPEJA, ¿RESPIRA O LE VUELVEN A ATACAR?
 * (Cómo juega, 26/12/2026, idea de X). Con el evento a evento de Opta
 * (`opta:directo:<partido>`), lo que pasa después de cada despeje de un equipo:
 *
 * - Despeje: `Clearance` dentro de su área o a 8,5 m o menos de ella.
 * - Juego abierto: fuera los que llegan en los 10 s siguientes a un córner, a
 *   una falta sacada en campo contrario o a una banda puesta directa al área.
 * - Quién se la queda: el primero que juega el balón en los 15 s siguientes,
 *   de la misma parte. Un duelo, un mal control u otro despeje suyo no deciden:
 *   se sigue mirando. Si lo siguiente es un córner o un saque de banda o de
 *   puerta, salió fuera (Opta no guarda el «fuera», se ve por el saque). Una
 *   falta es de quien la recibe.
 * - Nuevo remate: el contrario remata en la misma parte y en los 15 s
 *   siguientes, pase lo que pase entre medias. Es por despeje: si despeja dos
 *   veces antes del mismo remate, cuentan los dos.
 *
 * Las zonas van en las coordenadas de quien recoge (x 0-100 hacia la portería
 * del que despeja), así que se leen como las veríamos nosotros al atacarle.
 *
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */

import type { EventoDirecto } from "@/lib/opta-directo-mapas";

export const VENTANA_S = 15;
export const ABP_S = 10;
/** Metros alrededor del área que aún son «cerca». */
export const MARGEN_M = 8.5;
/** Partidos más recientes de cada equipo. */
export const MAX_PARTIDOS = 8;
/** Con menos despejes, el equipo no entra en la media; el rival sale como tendencia. */
export const MIN_DESPEJES = 30;
/** Para decir que respira o que sólo aplaza: remates de más o de menos frente a los que le tocarían con la media. */
export const MIN_DIF_REMATES = 1.5;
/** Y además, esta diferencia relativa. */
export const UMBRAL = 0.2;

const FONDO = ((16.5 + MARGEN_M) / 105) * 100;
const LADO = ((20.16 + MARGEN_M) / 68) * 100;
/** Espera máxima a que se saque el balón que salió fuera. */
const SAQUE_S = 90;

const TIROS = new Set(["Goal", "Miss", "AttemptSaved", "Post"]);
/** Quien hace esto tiene (o acaba de tener) el balón. */
const JUEGA = new Set(["Pass", "OffsidePass", "BallRecovery", "Interception", "TakeOn", "GoodSkill", "Dispossessed", "Claim", "Pickup", "KeeperPickup", "KeeperPickUp", "Smother", ...TIROS]);

/** Dentro de su área o a `MARGEN_M` de ella, desde quien defiende. */
const cercaDeSuArea = (x: number, y: number) => x <= FONDO && Math.abs(y - 50) <= LADO;

export type Destino = "suyo" | "contrario" | "fuera" | "nadie";
export type Zona = "area" | "frontal" | "izquierda" | "derecha" | "atras" | "lejos";

/** Las del dibujo, en el marco del que ataca. `lejos` (su propio campo) no se dibuja. */
export const ZONAS: { zona: Exclude<Zona, "lejos">; x0: number; x1: number; y0: number; y1: number }[] = [
  { zona: "area", x0: 84.3, x1: 100, y0: 20.4, y1: 79.6 },
  { zona: "frontal", x0: 66.7, x1: 84.3, y0: 20.4, y1: 79.6 },
  { zona: "izquierda", x0: 66.7, x1: 100, y0: 79.6, y1: 100 },
  { zona: "derecha", x0: 66.7, x1: 100, y0: 0, y1: 20.4 },
  { zona: "atras", x0: 50, x1: 66.7, y0: 0, y1: 100 },
];

/** El costado izquierdo es el del que ataca (y alta en Opta). */
export function zonaDe(x: number, y: number): Zona {
  if (x < 50) return "lejos";
  if (x < 66.7) return "atras";
  if (y > 79.6) return "izquierda";
  if (y < 20.4) return "derecha";
  return x >= 84.3 ? "area" : "frontal";
}

export type Despeje = {
  partido: string;
  minuto: number;
  destino: Destino;
  /** Dónde la recoge el contrario, en su marco de ataque (sólo con destino «contrario»). */
  recoge: { x: number; y: number; zona: Zona } | null;
  remate: boolean;
};

export type PartidoDespejes = { partido: string; eventos: EventoDirecto[] };

const esPaseDeCorner = (e: EventoDirecto) => e.tipo === "Pass" && !e.saque && e.x >= 98.5 && (e.y <= 1.5 || e.y >= 98.5);

/** Quién se queda el balón tras el despeje `ev[i]`. */
function destinoDe(ev: EventoDirecto[], i: number): Pick<Despeje, "destino" | "recoge"> {
  const d = ev[i];
  const nadie = { destino: "nadie", recoge: null } as const;
  for (let k = i + 1; k < ev.length; k++) {
    const o = ev[k];
    const pasan = o.segundo - d.segundo;
    if (o.parte !== d.parte || pasan > SAQUE_S) return nadie;
    if (o.saque || o.tipo === "Corner" || esPaseDeCorner(o)) return { destino: "fuera", recoge: null };
    if (pasan > VENTANA_S || !o.teamId) continue;
    /* Opta da un «FreeKick» a cada equipo; con ok, el que la recibe. */
    const juega = o.tipo === "FreeKick" || o.tipo === "Tackle" ? o.ok : JUEGA.has(o.tipo) || (o.tipo === "Clearance" && o.teamId !== d.teamId);
    if (!juega) continue;
    return o.teamId === d.teamId ? { destino: "suyo", recoge: null } : { destino: "contrario", recoge: { x: o.x, y: o.y, zona: zonaDe(o.x, o.y) } };
  }
  return nadie;
}

/** Los despejes de `teamId` cerca de su área en juego abierto. `partidos` = los que tienen eventos suyos. */
export function despejesDe(lista: PartidoDespejes[], teamId: string): { despejes: Despeje[]; partidos: number } {
  const despejes: Despeje[] = [];
  let partidos = 0;
  for (const { partido, eventos: ev } of lista) {
    if (!ev.some((e) => e.teamId === teamId)) continue;
    partidos += 1;
    /** El último balón parado del contrario que mete el balón en su área. */
    let parado: { parte: number; segundo: number } | null = null;
    let faltaPara = "";
    ev.forEach((e, i) => {
      if (e.tipo === "FreeKick") {
        if (e.ok) faltaPara = e.teamId;
        return;
      }
      if (e.tipo === "Pass" || TIROS.has(e.tipo)) {
        const deFalta = faltaPara !== "" && faltaPara === e.teamId;
        faltaPara = "";
        const bandaAlArea = e.saque === "banda" && e.finX != null && e.finY != null && cercaDeSuArea(100 - e.finX, 100 - e.finY);
        if (e.teamId !== teamId && (esPaseDeCorner(e) || (deFalta && e.x >= 50) || bandaAlArea)) parado = { parte: e.parte, segundo: e.segundo };
      }
      if (e.teamId !== teamId || e.tipo !== "Clearance" || !cercaDeSuArea(e.x, e.y)) return;
      if (parado && parado.parte === e.parte && e.segundo - parado.segundo <= ABP_S) return;
      let remate = false;
      for (let k = i + 1; k < ev.length && !remate; k++) {
        const o = ev[k];
        if (o.parte !== e.parte || o.segundo - e.segundo > VENTANA_S) break;
        remate = !!o.teamId && o.teamId !== teamId && TIROS.has(o.tipo);
      }
      despejes.push({ partido, minuto: e.minuto, ...destinoDe(ev, i), remate });
    });
  }
  return { despejes, partidos };
}

export type ResumenDespejes = {
  n: number;
  partidos: number;
  porPartido: number;
  cuenta: Record<Destino, number>;
  remates: number;
  /** Tantos por uno, sobre todos sus despejes. */
  contrario: number;
  remate: number;
};

export function resume(despejes: Despeje[], partidos: number): ResumenDespejes | null {
  const n = despejes.length;
  if (!n || !partidos) return null;
  const cuenta: Record<Destino, number> = { suyo: 0, contrario: 0, fuera: 0, nadie: 0 };
  for (const d of despejes) cuenta[d.destino] += 1;
  const remates = despejes.filter((d) => d.remate).length;
  return { n, partidos, porPartido: n / partidos, cuenta, remates, contrario: cuenta.contrario / n, remate: remates / n };
}

export type Lectura = "respira" | "aplaza" | "media" | "tendencia";

/** Manda el nuevo remate: es lo que distingue aguantar de aplazar. */
export function lectura(r: ResumenDespejes, mediaRemate: number): Lectura {
  if (r.n < MIN_DESPEJES) return "tendencia";
  const esperados = r.n * mediaRemate;
  const dif = r.remates - esperados;
  if (Math.abs(dif) < MIN_DIF_REMATES || Math.abs(dif) < esperados * UMBRAL) return "media";
  return dif > 0 ? "aplaza" : "respira";
}

export type ResumenZona = { zona: Zona; n: number; remates: number };

/** Lo que recoge el contrario, por zonas (todas, aunque estén a cero). */
export function porZonas(despejes: Despeje[]): ResumenZona[] {
  const todas: Zona[] = [...ZONAS.map((z) => z.zona), "lejos"];
  return todas.map((zona) => {
    const suyos = despejes.filter((d) => d.recoge?.zona === zona);
    return { zona, n: suyos.length, remates: suyos.filter((d) => d.remate).length };
  });
}

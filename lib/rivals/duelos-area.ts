/**
 * DESDE QUÉ BANDA CENTRAR: LOS DUELOS AÉREOS EN EL ÁREA DEL RIVAL
 * (Sus centros, 02/01/2027, idea de X).
 *
 * Con el evento a evento de Opta (`opta:directo:<partido>`):
 *
 * - Duelo: cada `Aerial` de un equipo dentro del área (uno por jugador y salto;
 *   se lee sólo el del equipo que se mira). Ganado: `ok`.
 * - Envío: el último pase del que ataca en los 6 s de antes, si sale de fuera
 *   del ancho del área, a menos de 42 m de la línea de gol, y el que defiende no
 *   se ha quedado el balón entre medias. Sin saques de banda. Los córners van
 *   marcados aparte. Opta no separa aquí las faltas colgadas: cuentan en juego.
 * - Lado, visto por quien ataca: izquierda, y > 50; derecha, y < 50.
 * - Zona, según el lado del envío: centro, entre los dos postes; primer palo,
 *   del poste más cercano hacia fuera; segundo palo, del más lejano hacia fuera.
 *
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */

import { esCorner, type EventoDirecto } from "@/lib/opta-directo-mapas";
import { enArea, PALO_DCHO, PALO_IZDO } from "@/lib/opta-eventos";

export const VENTANA_ENVIO_S = 6;
/** Con menos duelos en una zona no se da su %. */
export const MIN_DUELOS = 5;
/** Con menos, el % es sólo tendencia. */
export const DUELOS_FIRME = 10;
/** Duelos de uno de los nuestros en la zona para elegirle por ella. */
export const MIN_NUESTRO_ZONA = 4;
/** Si nadie llega, por todos sus duelos aéreos, con este mínimo. */
export const MIN_NUESTRO_TOTAL = 10;

export type LadoEnvio = "izquierda" | "derecha";
export const LADOS: LadoEnvio[] = ["izquierda", "derecha"];
export type ZonaPalo = "primero" | "centro" | "segundo";
export const ZONAS_PALO: ZonaPalo[] = ["primero", "centro", "segundo"];

export type DueloArea = { jugadorId: string; gana: boolean; lado: LadoEnvio; zona: ZonaPalo; corner: boolean };

const ENVIO_X = 60;
/** Lo que corta la jugada: el que defiende se queda el balón o lo saca. */
const CORTA = new Set(["Clearance", "Interception", "BallRecovery", "Claim", "KeeperPickup", "Punch", "Pass"]);

const esEnvio = (e: EventoDirecto) => e.tipo === "Pass" && !e.saque && (esCorner(e) || (e.x >= ENVIO_X && !(e.y >= 21.1 && e.y <= 78.9)));

function zonaPalo(y: number, lado: LadoEnvio): ZonaPalo {
  if (y >= PALO_DCHO && y <= PALO_IZDO) return "centro";
  return (y > PALO_IZDO) === (lado === "izquierda") ? "primero" : "segundo";
}

/** El envío del que nace el duelo `i`, o null si no viene de un costado. */
function envioDe(ev: EventoDirecto[], i: number, ataca: (e: EventoDirecto) => boolean): EventoDirecto | null {
  const d = ev[i];
  let envio: EventoDirecto | null = null;
  /* Opta puede ordenar de cualquier modo lo del mismo segundo: se mira también lo que viene justo detrás. */
  let k = i + 1;
  while (k < ev.length && ev[k].parte === d.parte && ev[k].segundo === d.segundo) k++;
  for (k -= 1; k >= 0; k--) {
    const e = ev[k];
    if (e.parte !== d.parte || d.segundo - e.segundo > VENTANA_ENVIO_S) break;
    if (!e.teamId || !ataca(e) || e.tipo !== "Pass") continue;
    if (esEnvio(e)) {
      envio = e;
      break;
    }
    /* En el mismo segundo, es la prolongación o la dejada del propio duelo. */
    if (e.segundo < d.segundo) return null;
  }
  if (!envio) return null;
  const desde = envio.segundo;
  const cortado = ev.some((e) => e.parte === d.parte && e.segundo > desde && e.segundo < d.segundo && !!e.teamId && !ataca(e) && CORTA.has(e.tipo));
  return cortado ? null : envio;
}

/** Los duelos aéreos de `teamId` en el área que defiende o en la que ataca, tras un envío desde un costado. */
export function duelosTrasEnvio(eventos: EventoDirecto[], teamId: string, papel: "defiende" | "ataca"): DueloArea[] {
  const defiende = papel === "defiende";
  const ataca = (e: EventoDirecto) => (e.teamId === teamId) !== defiende;
  const salida: DueloArea[] = [];
  eventos.forEach((e, i) => {
    if (e.tipo !== "Aerial" || e.teamId !== teamId || !e.jugadorId) return;
    /* Siempre desde quien ataca. */
    const [x, y] = defiende ? [100 - e.x, 100 - e.y] : [e.x, e.y];
    if (!enArea(x, y)) return;
    const envio = envioDe(eventos, i, ataca);
    if (!envio) return;
    const lado: LadoEnvio = envio.y > 50 ? "izquierda" : "derecha";
    salida.push({ jugadorId: e.jugadorId, gana: e.ok, lado, zona: zonaPalo(y, lado), corner: esCorner(envio) });
  });
  return salida;
}

export type Cuenta = { n: number; gana: number };
export type DeJugador = Cuenta & { jugadorId: string };

export function porJugador(ds: { jugadorId: string; gana: boolean }[]): DeJugador[] {
  const m = new Map<string, DeJugador>();
  for (const d of ds) {
    const a = m.get(d.jugadorId) ?? { jugadorId: d.jugadorId, n: 0, gana: 0 };
    a.n += 1;
    if (d.gana) a.gana += 1;
    m.set(d.jugadorId, a);
  }
  return [...m.values()];
}

export type CifrasZona = Cuenta & {
  lado: LadoEnvio;
  zona: ZonaPalo;
  /** Tanto por uno que gana el rival; null con pocos duelos. */
  pct: number | null;
  /** Su defensor con más duelos perdidos en la zona. */
  pierde: DeJugador | null;
};

/** Las seis zonas (dos lados por tres). `vale`: qué defensores se pueden nombrar. */
export function zonasDe(ds: DueloArea[], vale: (jugadorId: string) => boolean): CifrasZona[] {
  return LADOS.flatMap((lado) =>
    ZONAS_PALO.map((zona) => {
      const suyos = ds.filter((d) => d.lado === lado && d.zona === zona);
      const gana = suyos.filter((d) => d.gana).length;
      const perdidos = (j: Cuenta) => j.n - j.gana;
      const pierde = porJugador(suyos)
        .filter((j) => perdidos(j) > 0 && vale(j.jugadorId))
        .sort((a, b) => perdidos(b) - perdidos(a) || a.gana / a.n - b.gana / b.n)[0];
      return { lado, zona, n: suyos.length, gana, pct: suyos.length >= MIN_DUELOS ? gana / suyos.length : null, pierde: pierde ?? null };
    }),
  );
}

/** La zona donde menos gana el rival, entre las que tienen duelos bastantes. */
export const masFloja = (zs: CifrasZona[]): CifrasZona | null =>
  zs.filter((z) => z.pct != null).sort((a, b) => a.pct! - b.pct! || b.n - a.n)[0] ?? null;

export type Nuestro = DeJugador & { porZona: boolean };

/** El nuestro con mejor %: en esa zona si alguno llega al mínimo; si no, en todos sus duelos aéreos. */
export function nuestroMejor(enArea: DueloArea[], total: DeJugador[], zona: ZonaPalo, vale: (jugadorId: string) => boolean): Nuestro | null {
  const mejor = (js: DeJugador[], min: number) => js.filter((j) => j.n >= min && vale(j.jugadorId)).sort((a, b) => b.gana / b.n - a.gana / a.n || b.n - a.n)[0];
  const aqui = mejor(porJugador(enArea.filter((d) => d.zona === zona)), MIN_NUESTRO_ZONA);
  if (aqui) return { ...aqui, porZona: true };
  const todo = mejor(total, MIN_NUESTRO_TOTAL);
  return todo ? { ...todo, porZona: false } : null;
}

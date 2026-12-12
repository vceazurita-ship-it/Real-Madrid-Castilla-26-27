/**
 * SU PORTERO CON EL BALÓN: LARGO, CORTO O SALIDA RÁPIDA TRAS PARAR
 * (Scout colectivo, 12/12/2026, idea de X).
 *
 * Con el evento a evento de Opta (`opta:directo:<partido>`), los pases del
 * portero de un equipo (puesto «Goalkeeper» de Opta, o quien saca de puerta),
 * sin saques de banda, separados en tres:
 *
 * - saque de puerta: el pase que Opta marca como saque de puerta;
 * - tras blocar: el pase del portero cuyo anterior toque suyo, en la misma
 *   parte y en los 30 s de antes, fue quedarse el balón (blocaje, recogida o
 *   parada) sin que ningún compañero lo tocara entre medias. Rápida, si sale
 *   en 6 s o menos desde que lo bloca;
 * - en juego: el resto (cesiones, faltas que saca él…).
 *
 * De cada envío: dónde acaba (x/y final), si es largo (más de 40 m), si acaba
 * en su campo (x final < 50) y, del largo, quién gana la siguiente acción en
 * los 10 s siguientes (duelo aéreo, falta, balón fuera o el primero que juega,
 * recupera, despeja o intercepta).
 *
 * Coordenadas de Opta, desde quien saca: x 0-100 hacia la portería rival
 * (105 m), y 0-100 (68 m). Funciones puras: ni una cifra de Opta aquí (el
 * repositorio es público).
 */

import type { EventoDirecto, JugadorDirecto } from "@/lib/opta-directo-mapas";

export type TipoEnvio = "puerta" | "blocaje" | "juego";
export const TIPOS_ENVIO: TipoEnvio[] = ["puerta", "blocaje", "juego"];

/** Más de esto, en metros, es envío largo. */
export const LARGO_M = 40;
/** Salida rápida: el balón sale en estos segundos o menos desde que lo bloca. */
export const RAPIDA_S = 6;
/** Hasta cuántos segundos atrás se busca el blocaje. */
const BLOCAJE_VENTANA_S = 30;
/** Ventana para la siguiente acción tras el envío largo. */
export const SIGUIENTE_S = 10;
/** Partidos más recientes de cada equipo. */
export const MAX_PARTIDOS = 8;
/** Con menos envíos de un tipo no se cuenta al equipo en la media de ese tipo. */
export const MIN_ENVIOS = 8;

/** Opta escribe la recogida de varias formas según el feed. */
const BLOCA = new Set(["Claim", "Pickup", "KeeperPickup", "KeeperPickUp", "Save", "Smother"]);
/** Lo que no dice quién tiene el balón. */
const NEUTRO = new Set(["Card", "SubstitutionOn", "SubstitutionOff", "PlayerOn", "PlayerOff", "FormationChange", "Start", "End", "DeletedEvent", "Challenge", "AttemptedTackle", "BallTouch", "Error"]);
/** El primero que hace esto con el balón, se lo queda. */
const SE_LA_QUEDA = new Set(["Pass", "OffsidePass", "BallRecovery", "Interception", "Clearance", "TakeOn", "Claim", "Pickup", "KeeperPickup", "KeeperPickUp", "Save", "Smother", "Punch", "Goal", "Miss", "AttemptSaved", "Post", "BlockedPass"]);

export type Envio = {
  partido: string;
  minuto: number;
  x: number;
  y: number;
  finX: number;
  finY: number;
  ok: boolean;
  tipo: TipoEnvio;
  /** Segundos desde que lo bloca (sólo «tras blocar»). */
  segundos: number | null;
  rapida: boolean;
  metros: number;
  largo: boolean;
  /** Acaba en su propio campo. */
  propio: boolean;
  /** Del envío largo: quién gana la siguiente acción (null si no se sabe o no es largo). */
  gana: "suyo" | "rival" | null;
};

export type PartidoPortero = { partido: string; eventos: EventoDirecto[]; jugadores: JugadorDirecto[] };

const metrosDe = (e: EventoDirecto) => Math.hypot(((e.finX! - e.x) * 105) / 100, ((e.finY! - e.y) * 68) / 100);

/** Quién se queda la siguiente acción tras el pase `ev[i]` de `teamId`. */
function siguienteAccion(ev: EventoDirecto[], i: number, teamId: string): "suyo" | "rival" | null {
  const p = ev[i];
  for (let k = i + 1; k < ev.length; k++) {
    const o = ev[k];
    if (o.parte !== p.parte || o.segundo - p.segundo > SIGUIENTE_S) break;
    if (!o.teamId || NEUTRO.has(o.tipo)) continue;
    const mio = o.teamId === teamId;
    /* Duelo aéreo, falta o balón fuera: Opta marca con ok al que sale ganando. */
    if (o.tipo === "Aerial" || o.tipo === "Foul" || o.tipo === "Out") return mio === o.ok ? "suyo" : "rival";
    if (o.tipo === "Dispossessed") return mio ? "rival" : "suyo";
    if (o.tipo === "Tackle") {
      if (o.ok) return mio ? "suyo" : "rival";
      continue;
    }
    if (SE_LA_QUEDA.has(o.tipo)) return mio ? "suyo" : "rival";
  }
  return null;
}

/** Si el pase `ev[i]` del portero sale de un blocaje suyo: los segundos desde que lo bloca. */
function trasBlocaje(ev: EventoDirecto[], i: number): number | null {
  const p = ev[i];
  for (let k = i - 1; k >= 0; k--) {
    const o = ev[k];
    if (o.parte !== p.parte || p.segundo - o.segundo > BLOCAJE_VENTANA_S) return null;
    if (o.jugadorId === p.jugadorId) return BLOCA.has(o.tipo) ? Math.max(0, p.segundo - o.segundo) : null;
    if (o.teamId === p.teamId && !NEUTRO.has(o.tipo)) return null;
  }
  return null;
}

/** Los envíos del portero de `teamId` en esos partidos y cuántos partidos se han leído. */
export function enviosDelPortero(partidos: PartidoPortero[], teamId: string): { envios: Envio[]; partidos: number } {
  const envios: Envio[] = [];
  let leidos = 0;
  for (const p of partidos) {
    if (!p.eventos.some((e) => e.teamId === teamId)) continue;
    leidos += 1;
    const porteros = new Set(p.jugadores.filter((j) => j.teamId === teamId && j.puesto === "Goalkeeper").map((j) => j.id));
    for (const e of p.eventos) if (e.teamId === teamId && e.tipo === "Pass" && e.saque === "puerta" && e.jugadorId) porteros.add(e.jugadorId);
    p.eventos.forEach((e, i) => {
      if (e.teamId !== teamId || e.tipo !== "Pass" || e.saque === "banda" || !porteros.has(e.jugadorId)) return;
      if (e.finX == null || e.finY == null) return;
      const segundos = e.saque === "puerta" ? null : trasBlocaje(p.eventos, i);
      const tipo: TipoEnvio = e.saque === "puerta" ? "puerta" : segundos != null ? "blocaje" : "juego";
      const metros = metrosDe(e);
      const largo = metros > LARGO_M;
      envios.push({
        partido: p.partido,
        minuto: e.minuto,
        x: e.x,
        y: e.y,
        finX: e.finX,
        finY: e.finY,
        ok: e.ok,
        tipo,
        segundos,
        rapida: segundos != null && segundos <= RAPIDA_S,
        metros,
        largo,
        propio: e.finX < 50,
        gana: largo ? siguienteAccion(p.eventos, i, teamId) : null,
      });
    });
  }
  return { envios, partidos: leidos };
}

export type Cifras = {
  n: number;
  porPartido: number;
  /** Tanto por uno: largos, acaban en su campo, completados. */
  largo: number;
  propio: number;
  /** De los largos con siguiente acción clara, la parte que gana su equipo (null si no hay). */
  gana: number | null;
  decididos: number;
  /** De los «tras blocar», la parte que sale en 6 s o menos. */
  rapida: number;
  rapidasPorPartido: number;
};

export type ResumenPortero = { partidos: number; porTipo: Record<TipoEnvio, Cifras | null> };

function cifras(es: Envio[], partidos: number): Cifras | null {
  const n = es.length;
  if (!n || !partidos) return null;
  const largos = es.filter((e) => e.largo);
  const decididos = largos.filter((e) => e.gana != null);
  const rapidas = es.filter((e) => e.rapida).length;
  return {
    n,
    porPartido: n / partidos,
    largo: largos.length / n,
    propio: es.filter((e) => e.propio).length / n,
    gana: decididos.length ? decididos.filter((e) => e.gana === "suyo").length / decididos.length : null,
    decididos: decididos.length,
    rapida: rapidas / n,
    rapidasPorPartido: rapidas / partidos,
  };
}

export function resumePortero(envios: Envio[], partidos: number): ResumenPortero | null {
  if (!envios.length || !partidos) return null;
  const porTipo = Object.fromEntries(TIPOS_ENVIO.map((t) => [t, cifras(envios.filter((e) => e.tipo === t), partidos)])) as Record<TipoEnvio, Cifras | null>;
  return { partidos, porTipo };
}

export const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

export type MediaTipo = { equipos: number; largo: number; propio: number; gana: number | null; rapida: number; porPartido: number };

/** La media de cada tipo con los equipos que tienen `MIN_ENVIOS` o más de ese tipo. */
export function mediaGrupo(otros: ResumenPortero[]): Record<TipoEnvio, MediaTipo | null> {
  return Object.fromEntries(
    TIPOS_ENVIO.map((t) => {
      const cs = otros.map((r) => r.porTipo[t]).filter((c): c is Cifras => c != null && c.n >= MIN_ENVIOS);
      if (cs.length < 3) return [t, null];
      const ganas = cs.map((c) => c.gana).filter((g): g is number => g != null);
      return [
        t,
        {
          equipos: cs.length,
          largo: media(cs.map((c) => c.largo)),
          propio: media(cs.map((c) => c.propio)),
          gana: ganas.length ? media(ganas) : null,
          rapida: media(cs.map((c) => c.rapida)),
          porPartido: media(cs.map((c) => c.porPartido)),
        },
      ];
    }),
  ) as Record<TipoEnvio, MediaTipo | null>;
}

export type Lectura = "largo" | "corto" | "mezcla";

/** Su saque de puerta: largo si el 60 % o más pasa de 40 m; corto si es el 35 % o menos. */
export const lecturaSaque = (c: Cifras): Lectura => (c.largo >= 0.6 ? "largo" : c.largo <= 0.35 ? "corto" : "mezcla");

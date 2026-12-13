/**
 * ¿CORRIGE EL ENTRENADOR RIVAL EN JUEGO? CAMBIO DE DIBUJO Y QUÉ CAMBIA
 * (Scout colectivo, 13/12/2026, idea de X).
 *
 * El evento «FormationChange» de Opta no llega a la app (el evento a evento
 * guardado lo descarta y no trae la formación), así que el cambio se arma con
 * dos fuentes que sí hay:
 *
 * - Wyscout («Seleccionar esquema» de sus Team Stats): QUÉ dibujos usó en el
 *   partido y cuánto tiempo cada uno («4-4-2 (62.1%) 5-3-2 (37.9%)»). Con dos
 *   dibujos de 5 % o más, hubo cambio. Si trae tres, van los dos de más tiempo.
 * - Opta (evento a evento de `opta:directo:<partido>`): CUÁNDO y en qué ORDEN.
 *   El orden, por cuál de los dos dibujos encaja mejor con la colocación
 *   media de sus jugadores de campo en los primeros y en los últimos 20′ (la
 *   suma de la dispersión de la altura dentro de cada línea). El minuto, el
 *   reparto de tiempo de Wyscout sobre la duración del partido; si cae a 5′
 *   o menos de un cambio suyo, se toma el minuto del cambio (y se marca «con
 *   sustitución»); si cae entre el 43′ y el 48′ sin cambio, «en el descanso».
 *
 * De cada corrección, en los 20′ antes y los 20′ después (recortados al
 * partido, y el xG llevado a 20′): xG a favor y en contra, % de toques en
 * campo contrario y pases por posesión (posesión = racha seguida de toques
 * suyos hasta que toca el contrario; aproximado, Opta no da el id aquí).
 *
 * Funciones puras: ni una cifra de Opta ni de Wyscout aquí (repositorio
 * público).
 */

import { esToque, type EventoDirecto, type JugadorDirecto } from "@/lib/opta-directo-mapas";

export const MAX_PARTIDOS = 8;
export const VENTANA_MIN = 20;
/** % de tiempo mínimo para que un dibujo cuente como usado. */
export const MIN_TIEMPO = 5;
export const AJUSTE_CAMBIO_MIN = 5;
/** Diferencia de xG neto (por 20′) que ya se lee como mejora o empeora. */
export const UMBRAL_XG = 0.1;

export type Dibujo = { sistema: string; tiempo: number };

/** «4-4-2 (62.1%) 5-3-2 (37.9%)» → los dibujos con su % de tiempo, de más a menos. */
export function dibujosDe(esquema: string): Dibujo[] {
  return [...(esquema || "").matchAll(/(\d(?:-\d)+)\s*\(([\d.,]+)\s*%?\)/g)]
    .map((m) => ({ sistema: m[1], tiempo: Number(m[2].replace(",", ".")) || 0 }))
    .sort((a, b) => b.tiempo - a.tiempo);
}

/** Segundo en un eje continuo: el descuento de la 1.ª parte se queda en el 45′; la 2.ª empieza en el 45′. */
export const enEje = (e: Pick<EventoDirecto, "parte" | "segundo">) => (e.parte <= 1 ? Math.min(e.segundo, 2700) : Math.max(e.segundo, 2700));

export type PartidoOpta = {
  partido: string;
  fecha: string;
  rival: string;
  eventos: EventoDirecto[];
  jugadores: JugadorDirecto[];
  /** Minutos (en el eje) de los cambios del rival. */
  cambios: number[];
};

export type Cifras = { xgFavor: number; xgContra: number; campoContrario: number | null; pasesPosesion: number | null; minutos: number };

export type Correccion = {
  partido: string;
  fecha: string;
  rival: string;
  minuto: number;
  antes: string;
  despues: string;
  /** Marcador en ese momento, el suyo primero («0-1»). */
  marcador: string;
  estado: "ganando" | "empatando" | "perdiendo";
  conCambio: boolean;
  descanso: boolean;
  /** El orden se ha podido leer de la colocación (si no, el dibujo de más tiempo va primero). */
  ordenLeido: boolean;
  previo: Cifras;
  posterior: Cifras;
};

export type ResumenCorrecciones = {
  partidos: number;
  conCorreccion: number;
  antesDescanso: number;
  enDescanso: number;
  minutoMedio: number | null;
  /** Media del xG neto (a favor − en contra, por 20′) después menos antes. */
  mejoraXg: number | null;
  veredicto: "mejora" | "empeora" | "igual" | null;
};

const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const varianza = (v: number[]) => {
  const m = media(v);
  return v.reduce((a, b) => a + (b - m) ** 2, 0);
};

/** Altura media de cada jugador de campo con 4 toques o más en el tramo. */
function alturas(p: PartidoOpta, teamId: string, desde: number, hasta: number): number[] {
  const porteros = new Set(p.jugadores.filter((j) => j.teamId === teamId && j.puesto === "Goalkeeper").map((j) => j.id));
  const por = new Map<string, number[]>();
  for (const e of p.eventos) {
    if (e.teamId !== teamId || !e.jugadorId || porteros.has(e.jugadorId) || !esToque(e)) continue;
    const t = enEje(e);
    if (t < desde || t >= hasta) continue;
    const l = por.get(e.jugadorId) ?? [];
    l.push(e.x);
    por.set(e.jugadorId, l);
  }
  return [...por.values()].filter((l) => l.length >= 4).map(media).sort((a, b) => a - b);
}

/** Lo mal que encaja un dibujo con esas alturas: dispersión dentro de cada línea (sólo con 10 de campo). */
function encaje(sistema: string, xs: number[]): number | null {
  const lineas = sistema.split("-").map(Number);
  if (xs.length !== 10 || lineas.reduce((a, b) => a + b, 0) !== 10) return null;
  let i = 0;
  let coste = 0;
  for (const n of lineas) {
    coste += varianza(xs.slice(i, i + n));
    i += n;
  }
  return coste;
}

/** Cifras del rival en [desde, hasta) segundos del eje. */
function cifras(p: PartidoOpta, teamId: string, desde: number, hasta: number): Cifras {
  const ev = p.eventos.filter((e) => {
    const t = enEje(e);
    return t >= desde && t < hasta;
  });
  const minutos = Math.max(1, (hasta - desde) / 60);
  const escala = VENTANA_MIN / minutos;
  let xgFavor = 0;
  let xgContra = 0;
  let toques = 0;
  let arriba = 0;
  let pases = 0;
  let posesiones = 0;
  let ultimo = "";
  for (const e of ev) {
    if (e.xG != null && e.tipo !== "OwnGoal") {
      if (e.teamId === teamId) xgFavor += e.xG;
      else xgContra += e.xG;
    }
    if (!esToque(e) || !e.teamId) continue;
    if (e.teamId === teamId) {
      toques++;
      if (e.x > 50) arriba++;
      if (e.tipo === "Pass" && !e.saque) pases++;
      if (ultimo !== teamId) posesiones++;
    }
    ultimo = e.teamId;
  }
  return {
    xgFavor: xgFavor * escala,
    xgContra: xgContra * escala,
    campoContrario: toques >= 15 ? arriba / toques : null,
    pasesPosesion: posesiones >= 5 ? pases / posesiones : null,
    minutos,
  };
}

/** Marcador (suyo primero) justo antes del segundo `t` del eje. */
function marcadorEn(p: PartidoOpta, teamId: string, t: number): { texto: string; estado: Correccion["estado"] } {
  let suyos = 0;
  let otros = 0;
  for (const e of p.eventos) {
    if (enEje(e) >= t) continue;
    if (e.tipo === "Goal") {
      if (e.teamId === teamId) suyos++;
      else otros++;
    } else if (e.tipo === "OwnGoal") {
      if (e.teamId === teamId) otros++;
      else suyos++;
    }
  }
  return { texto: `${suyos}-${otros}`, estado: suyos > otros ? "ganando" : suyos < otros ? "perdiendo" : "empatando" };
}

/** La corrección de dibujo de un partido, o null si jugó con uno solo (o no se puede leer). */
export function correccionDe(p: PartidoOpta, teamId: string, esquema: string): Correccion | null {
  const usados = dibujosDe(esquema).filter((d) => d.tiempo >= MIN_TIEMPO);
  if (usados.length < 2 || !p.eventos.length) return null;
  const [a, b] = usados;
  const fin = p.eventos.reduce((m, e) => Math.max(m, enEje(e)), 0);
  /* Partido entero (revisión 12/12/2026: uno en directo sin estado podía colarse con 60′). */
  if (fin < 85 * 60) return null;
  const ventana = VENTANA_MIN * 60;

  /* Orden: el que mejor encaja al principio y el otro al final. */
  const xsIni = alturas(p, teamId, 0, ventana);
  const xsFin = alturas(p, teamId, fin - ventana, fin + 1);
  const ab = [encaje(a.sistema, xsIni), encaje(b.sistema, xsFin)];
  const ba = [encaje(b.sistema, xsIni), encaje(a.sistema, xsFin)];
  let primero = a;
  let segundo = b;
  let ordenLeido = false;
  if (ab.every((c) => c != null) && ba.every((c) => c != null)) {
    ordenLeido = true;
    if (ba[0]! + ba[1]! < ab[0]! + ab[1]!) {
      primero = b;
      segundo = a;
    }
  }

  /* Minuto: el reparto de tiempo de Wyscout; se ajusta a un cambio suyo cercano. */
  const parte = primero.tiempo / (a.tiempo + b.tiempo);
  let t = parte * fin;
  const cercano = p.cambios.map((m) => m * 60).sort((x, y) => Math.abs(x - t) - Math.abs(y - t))[0];
  const conCambio = cercano != null && Math.abs(cercano - t) <= AJUSTE_CAMBIO_MIN * 60;
  if (conCambio) t = cercano;
  const descanso = !conCambio && t >= 43 * 60 && t <= 48 * 60;
  if (descanso) t = 2700;
  t = Math.min(Math.max(t, 60), fin - 60);

  const m = marcadorEn(p, teamId, t);
  return {
    partido: p.partido,
    fecha: p.fecha,
    rival: p.rival,
    minuto: Math.round(t / 60),
    antes: primero.sistema,
    despues: segundo.sistema,
    marcador: m.texto,
    estado: m.estado,
    conCambio,
    descanso,
    ordenLeido,
    previo: cifras(p, teamId, Math.max(0, t - ventana), t),
    posterior: cifras(p, teamId, t, Math.min(fin + 1, t + ventana)),
  };
}

export const xgNeto = (c: Cifras) => c.xgFavor - c.xgContra;

export function resumeCorrecciones(partidos: number, lista: Correccion[]): ResumenCorrecciones {
  const mejoras = lista.map((c) => xgNeto(c.posterior) - xgNeto(c.previo));
  const mejoraXg = mejoras.length ? media(mejoras) : null;
  return {
    partidos,
    conCorreccion: lista.length,
    antesDescanso: lista.filter((c) => !c.descanso && c.minuto < 45).length,
    enDescanso: lista.filter((c) => c.descanso).length,
    minutoMedio: lista.length ? Math.round(media(lista.map((c) => c.minuto))) : null,
    mejoraXg,
    veredicto: mejoraXg == null ? null : mejoraXg >= UMBRAL_XG ? "mejora" : mejoraXg <= -UMBRAL_XG ? "empeora" : "igual",
  };
}

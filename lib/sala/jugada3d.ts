/*
|--------------------------------------------------------------------------
| LA JUGADA EN 3D (24/12/2026)
|--------------------------------------------------------------------------
|
| Idea de X (@eugene_aistats: una IA reconstruye en 3D la jugada de un clip de
| la tele, con cada jugador, eventos, velocidad y distancia). Seguir a los
| jugadores desde el vídeo de la tele no se puede hacer gratis; lo que sí hay
| es el evento a evento de Opta de la sala de partido y, en los partidos del
| Castilla con GPS, la posición real de los nuestros cada 0,2 s
| (`condicional:goles:<partido>`, el que arma scripts/condicional/gps-partido.mjs).
|
| Con eso se rehace la jugada que acaba en un remate o un gol:
|   · La jugada empieza donde la empieza la ficha del gol de la sala
|     (`fichasDeGol`): la pérdida del rival, el robo, el saque de banda o el
|     balón parado, como mucho 40 s atrás.
|   · El balón va de acción en acción. Un pase vuela hasta su final (finX/finY)
|     a ~17 m/s y el receptor lo lleva después hasta su siguiente acción. El
|     remate acaba en la portería (gol, al palo) o junto a ella (fuera, parada).
|   · Opta da el SEGUNDO ENTERO: dos acciones en el mismo segundo se separan
|     0,4 s para que se vean. Las distancias salen de las coordenadas (105 × 68)
|     y el ritmo del balón entre dos acciones es distancia / tiempo entre ellas:
|     una ESTIMACIÓN, y así se dice en el ⓘ. La altura del balón también es
|     estimada (Opta no la da): los pases de más de 25 m van por el aire.
|   · Jugadores: sin GPS, los que tocan el balón, en el sitio de cada acción y
|     en línea recta entre una y otra. Con GPS (sólo los nuestros y sólo en los
|     20 s antes del gol), su posición real y su velocidad.
|
| Marco: el equipo que remata ataca hacia la derecha; el campo es el de la
| pizarra (100 × 68, x por 1,05 = metros; y ya en metros, arriba su banda
| izquierda). Opta da x, y de 0 a 100 hacia la portería del que hace la acción,
| con y = 0 en su banda derecha.
*/

import type { Ev, Lado, Partido } from "./modelo";

export type Punto = { x: number; y: number };

export type Paso3D = {
  /** Segundos desde el arranque de la jugada. */
  t: number;
  x: number;
  y: number;
  tipo: string;
  /** «Pase de Pérez a Gómez», «Gol de Gómez». */
  texto: string;
  lado: Lado;
  jugador: string;
  nombre: string;
  dorsal: string;
  fin: Punto | null;
  xG: number | null;
};

export type Actor3D = {
  id: string;
  lado: Lado;
  nombre: string;
  dorsal: string;
  /** Sitios conocidos por las acciones de Opta (en orden de tiempo). */
  claves: { t: number; x: number; y: number }[];
};

export type Tramo3D = {
  desde: number;
  hasta: number;
  /** Qué hace el balón: «pase», «conducción», «remate», «despeje». */
  que: string;
  /** Metros que recorre el balón entre las dos acciones. */
  metros: number;
  /** Metros / segundos entre las dos acciones, en km/h (estimación); null si el tiempo no da. */
  kmh: number | null;
  de: string;
};

/** Un punto del balón: en el suelo o en el aire (altura en metros, estimada). */
type ClaveBalon = { t: number; x: number; y: number; arco: number };

export type GpsJugada = {
  /** Segundo de la jugada (t) de la primera muestra. */
  t0: number;
  hz: number;
  jugadores: { id: string; nombre: string; dorsal: string; pos: (Punto | null)[]; vel: (number | null)[] }[];
};

export type Jugada3D = {
  titulo: string;
  /** El equipo que remata: ataca hacia la derecha. */
  lado: Lado;
  duracion: number;
  pasos: Paso3D[];
  actores: Actor3D[];
  balon: ClaveBalon[];
  tramos: Tramo3D[];
  resumen: { metros: number; segundos: number; pases: number; maxKmh: number | null; acciones: number };
  /** Segundo de Opta (reloj de la parte) del arranque y parte, para cruzar con el GPS. */
  inicioOpta: number;
  parte: number;
};

const TIROS = new Set(["Goal", "AttemptSaved", "Miss", "Post"]);
const SIN_BALON = new Set(["Foul", "Card", "Start", "End", "SubstitutionOn", "SubstitutionOff", "FormationChange", "DeletedEvent", "PenaltyFaced", "Error", "Challenge", "AttemptedTackle", "Aerial", "Shield", "OffsideProvoked"]);
const RECUPERA = new Set(["BallRecovery", "Interception", "Tackle"]);
const esPerdida = (e: Ev) => (e.tipo === "Pass" && !e.saque && !e.ok) || e.tipo === "Dispossessed";

const TIPO_ES: Record<string, string> = {
  Pass: "Pase",
  TakeOn: "Regate",
  Goal: "Gol",
  AttemptSaved: "Remate parado",
  Miss: "Remate fuera",
  Post: "Al palo",
  Tackle: "Entrada",
  Interception: "Intercepción",
  BallRecovery: "Recuperación",
  Clearance: "Despeje",
  Dispossessed: "Le roban",
  BallTouch: "Toque",
  Corner: "Córner",
  FreeKick: "Falta",
  Save: "Parada",
  BlockedPass: "Pase bloqueado",
  OffsidePass: "Pase en fuera de juego",
  Pickup: "Recoge el portero",
  Punch: "Despeje de puños",
  Sweeper: "Sale el portero",
  KeeperPickup: "Recoge el portero",
  Claim: "Atrapa el portero",
};

/** Del marco de Opta del que hace la acción al del campo de la pizarra, con `ataca` hacia la derecha. */
export function alCampo(x: number, y: number, deQuien: Lado, ataca: Lado): Punto {
  const [ox, oy] = deQuien === ataca ? [x, y] : [100 - x, 100 - y];
  return { x: ox, y: ((100 - oy) / 100) * 68 };
}

/** Metros entre dos puntos del campo de la pizarra. */
export const metrosEntre = (a: Punto, b: Punto) => Math.hypot((b.x - a.x) * 1.05, b.y - a.y);

/** Dónde empieza la jugada que acaba en el evento `i` (misma regla que la ficha del gol de la sala). */
export function inicioDeJugada(ev: Ev[], i: number): number {
  const g = ev[i];
  let atras = i;
  for (let j = i - 1; j >= 0 && g.min - ev[j].min <= 40 / 60; j--) {
    atras = j;
    const e = ev[j];
    if (e.tipo === "Corner" && e.lado === g.lado && e.x >= 50) return j;
    if (e.tipo === "FreeKick" && e.lado === g.lado && e.x >= 50) return j;
    if (e.lado !== g.lado) {
      if (esPerdida(e)) return j;
      if ((e.tipo === "Pass" && e.ok) || e.tipo === "TakeOn" || e.tipo === "BallRecovery") return j + 1;
      continue;
    }
    if (RECUPERA.has(e.tipo)) return j;
    if (e.saque === "banda" && j < i) return j;
  }
  let inicio = atras;
  /* Sin nada que corte en 40 s: los últimos 25 s, que una posesión larga entera no se lee. */
  while (inicio < i && g.min - ev[inicio].min > 25 / 60) inicio++;
  return inicio;
}

/** El índice del evento final (gol o remate) por su minuto continuo y su lado. */
export function indiceDeRemate(p: Partido, min: number, lado: Lado): number {
  let mejor = -1;
  let dif = Infinity;
  p.eventos.forEach((e, i) => {
    if (e.lado !== lado || !(TIROS.has(e.tipo))) return;
    const d = Math.abs(e.min - min);
    if (d < dif) {
      dif = d;
      mejor = i;
    }
  });
  return dif <= 2 / 60 ? mejor : -1;
}

/** Arma la jugada que acaba en el evento `fin` (un remate o un gol). */
export function jugada3d(p: Partido, fin: number): Jugada3D | null {
  const ev = p.eventos;
  const g = ev[fin];
  if (!g) return null;
  const ataca = g.lado;
  const desde = inicioDeJugada(ev, fin);
  /*
  | «Corner» y «FreeKick» son la CONCESIÓN (el balón ya está parado; Opta la da a
  | los dos equipos): no se pintan. El saque de verdad es el pase siguiente del
  | que lo saca, que se rotula como «Córner de…» o «Falta de…».
  */
  const crudos: Ev[] = [];
  const rotuloSaque = new Map<Ev, string>();
  let pendiente = "";
  for (const e of ev.slice(desde, fin + 1)) {
    if (e.tipo === "Corner" || e.tipo === "FreeKick") {
      if (e.lado === ataca) pendiente = e.tipo === "Corner" ? "Córner" : "Falta";
      continue;
    }
    if (SIN_BALON.has(e.tipo) || !Number.isFinite(e.x) || !Number.isFinite(e.y)) continue;
    if (pendiente && e.lado === ataca && e.tipo === "Pass") {
      rotuloSaque.set(e, pendiente);
      pendiente = "";
    }
    crudos.push(e);
  }
  if (!crudos.length) return null;

  const jugador = (id: string) => p.jugadores.get(id);
  const nombre = (id: string) => jugador(id)?.corto ?? "";

  /* Tiempos: segundos desde la primera acción; las del mismo segundo, separadas 0,4 s. */
  const t0 = crudos[0].min;
  const tiempos: number[] = [];
  for (const e of crudos) {
    const t = (e.min - t0) * 60;
    const prev = tiempos[tiempos.length - 1];
    tiempos.push(prev == null ? 0 : Math.max(t, prev + 0.4));
  }

  const pasos: Paso3D[] = crudos.map((e, k) => {
    const pos = alCampo(e.x, e.y, e.lado, ataca);
    const fin = e.fx != null && e.fy != null && Number.isFinite(e.fx) && Number.isFinite(e.fy) ? alCampo(e.fx, e.fy, e.lado, ataca) : null;
    const quien = nombre(e.jugador);
    const a = e.receptor ? nombre(e.receptor) : "";
    const base = TIPO_ES[e.tipo] ?? e.tipo;
    const texto =
      e.tipo === "Pass"
        ? `${rotuloSaque.get(e) ?? (e.saque === "banda" ? "Saque de banda" : e.saque === "puerta" ? "Saque de puerta" : e.saque ? "Saque" : "Pase")} de ${quien || "—"}${a ? ` a ${a}` : e.ok ? "" : " (no llega)"}`
        : e.tipo === "Goal"
          ? `Gol de ${quien || "—"}`
          : `${base}${quien ? ` de ${quien}` : ""}`;
    return { t: tiempos[k], x: pos.x, y: pos.y, tipo: e.tipo, texto, lado: e.lado, jugador: e.jugador, nombre: quien, dorsal: jugador(e.jugador)?.dorsal ?? "", fin, xG: e.xG };
  });

  /* El balón. */
  const balon: ClaveBalon[] = [];
  const tramos: Tramo3D[] = [];
  const pon = (c: ClaveBalon) => {
    const ultimo = balon[balon.length - 1];
    if (ultimo && c.t <= ultimo.t) c.t = ultimo.t + 0.05;
    balon.push(c);
  };

  pasos.forEach((paso, k) => {
    pon({ t: paso.t, x: paso.x, y: paso.y, arco: 0 });
    const sig = pasos[k + 1];

    if (TIROS.has(paso.tipo) && !sig) {
      /* El remate: a la portería (o junto a ella). Opta no da el punto de la portería en la sala. */
      const yPorteria = Math.min(37.3, Math.max(30.7, paso.y));
      const destino: Punto =
        paso.tipo === "Goal"
          ? { x: 100, y: yPorteria }
          : paso.tipo === "Post"
            ? { x: 100, y: paso.y < 34 ? 30.4 : 37.6 }
            : paso.tipo === "Miss"
              ? { x: 100.5, y: paso.y < 34 ? 27.5 : 40.5 }
              : { x: 98.6, y: yPorteria };
      const metros = metrosEntre(paso, destino);
      const vuelo = Math.max(0.35, metros / 25);
      pon({ t: paso.t + vuelo, x: destino.x, y: destino.y, arco: metros > 18 ? 1.6 : 0.6 });
      tramos.push({ desde: paso.t, hasta: paso.t + vuelo, que: "remate", metros, kmh: null, de: paso.nombre });
      return;
    }
    if (!sig) return;

    const dt = sig.t - paso.t;
    const hasta: Punto = { x: sig.x, y: sig.y };
    let metros = 0;
    let que = "conducción";

    if (paso.fin && (paso.tipo === "Pass" || paso.tipo === "Clearance" || paso.tipo === "BlockedPass" || paso.tipo === "OffsidePass")) {
      const largo = metrosEntre(paso, paso.fin);
      const vuelo = Math.min(Math.max(0.3, largo / 17), Math.max(0.3, dt * 0.85));
      /* Por el aire los de más de 25 m (estimación: Opta no da la altura). */
      const arco = largo > 25 ? Math.min(9, (largo - 25) * 0.28 + 2) : 0;
      pon({ t: paso.t + vuelo, x: paso.fin.x, y: paso.fin.y, arco });
      metros = largo + metrosEntre(paso.fin, hasta);
      que = paso.tipo === "Clearance" ? "despeje" : "pase";
    } else {
      metros = metrosEntre(paso, hasta);
    }

    tramos.push({ desde: paso.t, hasta: sig.t, que, metros, kmh: dt >= 0.9 && metros >= 2 ? (metros / dt) * 3.6 : null, de: paso.nombre });
  });

  /* Los jugadores que tocan el balón, en cada acción y donde reciben. */
  const actores = new Map<string, Actor3D>();
  const anota = (id: string, lado: Lado, t: number, punto: Punto) => {
    if (!id) return;
    let a = actores.get(id);
    if (!a) {
      const j = jugador(id);
      a = { id, lado, nombre: j?.corto ?? "", dorsal: j?.dorsal ?? "", claves: [] };
      actores.set(id, a);
    }
    a.claves.push({ t, x: punto.x, y: punto.y });
  };
  pasos.forEach((paso, k) => {
    anota(paso.jugador, paso.lado, paso.t, paso);
    const e = crudos[k];
    if (e.tipo === "Pass" && e.ok && e.receptor && paso.fin) {
      const llega = balon.find((c) => c.x === paso.fin!.x && c.y === paso.fin!.y && c.t > paso.t);
      anota(e.receptor, e.lado, llega?.t ?? paso.t + 1, paso.fin);
    }
  });
  for (const a of actores.values()) a.claves.sort((x, y) => x.t - y.t);

  const duracion = (balon[balon.length - 1]?.t ?? 0) + 1.2;
  const pases = crudos.filter((e) => e.tipo === "Pass" && e.ok).length;
  const conKmh = tramos.filter((t) => t.kmh != null && t.que === "pase").map((t) => t.kmh!);

  return {
    titulo: g.tipo === "Goal" ? `Gol de ${nombre(g.jugador) || "—"}` : `${TIPO_ES[g.tipo] ?? "Remate"} de ${nombre(g.jugador) || "—"}`,
    lado: ataca,
    duracion,
    pasos,
    actores: [...actores.values()],
    balon,
    tramos,
    resumen: {
      metros: tramos.reduce((s, t) => s + t.metros, 0),
      segundos: pasos[pasos.length - 1].t,
      pases,
      maxKmh: conKmh.length ? Math.max(...conKmh) : null,
      acciones: pasos.length,
    },
    inicioOpta: crudos[0].reloj * 60,
    parte: crudos[0].parte,
  };
}

/* ------------------------------------------------------------------ */
/*  En un instante                                                     */
/* ------------------------------------------------------------------ */

/** El balón en el segundo `t`: posición en el suelo y altura (metros, estimada). */
export function balonEn(j: Jugada3D, t: number): { x: number; y: number; h: number } {
  const b = j.balon;
  if (!b.length) return { x: 50, y: 34, h: 0 };
  if (t <= b[0].t) return { x: b[0].x, y: b[0].y, h: 0 };
  for (let k = 1; k < b.length; k++) {
    if (t <= b[k].t) {
      const a = b[k - 1];
      const c = b[k];
      const f = (t - a.t) / Math.max(0.01, c.t - a.t);
      return { x: a.x + (c.x - a.x) * f, y: a.y + (c.y - a.y) * f, h: c.arco * 4 * f * (1 - f) };
    }
  }
  const u = b[b.length - 1];
  return { x: u.x, y: u.y, h: 0 };
}

/** Un actor en `t` (entre sus acciones, en línea recta); `visto` = ya ha entrado en la jugada. */
export function actorEn(a: Actor3D, t: number): { x: number; y: number; visto: boolean } {
  const c = a.claves;
  if (t <= c[0].t) return { x: c[0].x, y: c[0].y, visto: t >= c[0].t - 1.5 };
  for (let k = 1; k < c.length; k++) {
    if (t <= c[k].t) {
      const f = (t - c[k - 1].t) / Math.max(0.01, c[k].t - c[k - 1].t);
      return { x: c[k - 1].x + (c[k].x - c[k - 1].x) * f, y: c[k - 1].y + (c[k].y - c[k - 1].y) * f, visto: true };
    }
  }
  return { x: c[c.length - 1].x, y: c[c.length - 1].y, visto: true };
}

/** Un jugador con GPS en `t`: posición interpolada entre muestras y velocidad (km/h). */
export function gpsEn(gps: GpsJugada, k: number, t: number): { x: number; y: number; v: number | null } | null {
  const j = gps.jugadores[k];
  const f = (t - gps.t0) * gps.hz;
  const i = Math.floor(f);
  const a = j.pos[i];
  const b = j.pos[i + 1];
  if (!a) return null;
  if (!b) return { x: a.x, y: a.y, v: j.vel[i] ?? null };
  const u = f - i;
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, v: j.vel[i] ?? null };
}

/** El paso (acción) vigente en `t`: el último que ya ha pasado. */
export function pasoEn(j: Jugada3D, t: number): number {
  let k = 0;
  for (let i = 0; i < j.pasos.length; i++) if (j.pasos[i].t <= t + 0.01) k = i;
  return k;
}

/* ------------------------------------------------------------------ */
/*  GPS del Condicional                                                */
/* ------------------------------------------------------------------ */

/** Lo que trae `condicional:goles:<partido>` (scripts/condicional/gps-partido.mjs). */
export type DocGolesGps = {
  partido: string;
  hz: number;
  jugadores: Record<string, { id: string; nombre: string; dorsal: number | string | null; puesto: string | null }>;
  goles: { parte: number; segundo: number; ini: number; pasos: number; pos: Record<string, string>; vel: Record<string, (number | null)[]> }[];
};

const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const IDX = new Map([...ALFA].map((c, i) => [c, i]));

/** 3 letras por punto: x, y en el campo de Opta (0-100) con el Castilla atacando a la derecha. */
function decodifica(txt: string): ([number, number] | null)[] {
  const out: ([number, number] | null)[] = [];
  for (let k = 0; k + 3 <= txt.length; k += 3) {
    if (txt[k] === "~") {
      out.push(null);
      continue;
    }
    const n = (IDX.get(txt[k]) ?? 0) * 4096 + (IDX.get(txt[k + 1]) ?? 0) * 64 + (IDX.get(txt[k + 2]) ?? 0);
    out.push([Math.floor(n / 500) / 4 - 10, (n % 500) / 4 - 10]);
  }
  return out;
}

/**
 * Las posiciones reales de los nuestros para esta jugada, si el gol está en el
 * documento del GPS (mismo partido, parte y segundo ±3). `nuestro` es el lado
 * del Castilla en la sala.
 */
export function gpsDeLaJugada(j: Jugada3D, doc: DocGolesGps | null, nuestro: Lado | null, segundoFin: number): GpsJugada | null {
  if (!doc || !nuestro) return null;
  const gol = doc.goles.find((g) => g.parte === j.parte && Math.abs(g.segundo - segundoFin) <= 3);
  if (!gol) return null;
  const jugadores = Object.entries(gol.pos).map(([clave, txt]) => {
    const info = doc.jugadores[clave];
    const pos = decodifica(txt).map((q) => (q ? alCampo(q[0], q[1], nuestro, j.lado) : null));
    return { id: info?.id ?? clave, nombre: info?.nombre ?? clave, dorsal: info?.dorsal != null ? String(info.dorsal) : "", pos, vel: gol.vel[clave] ?? [] };
  });
  if (!jugadores.length) return null;
  return { t0: gol.ini - j.inicioOpta, hz: doc.hz || 5, jugadores };
}

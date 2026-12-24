/*
|--------------------------------------------------------------------------
| LA JUGADA DESDE EL VÍDEO DE LA TELE (24/12/2026)
|--------------------------------------------------------------------------
|
| Lo que deja scripts/vision3d.mjs en `vision3d:<partido>:<parte>:<segundo>`:
| cada jugador visto en el corte del gol (y el árbitro y el balón) a 10 Hz, en
| metros del campo, sacado del vídeo con visión por ordenador en el PC del
| club (detector de jugadores y de puntos del campo, homografía por
| fotograma, seguimiento en metros, equipos por el color de la camiseta) y
| comprobado con Opta y, en los partidos del Castilla, con el GPS.
|
| Marco: el equipo que remata (`ataca`) ataca hacia la derecha; x de 0 a
| `campo.largo` y y de 0 (su banda izquierda) a `campo.ancho`, en metros. Es
| el mismo marco que la jugada de Opta (lib/sala/jugada3d.ts), así que el
| campo de la pizarra (100 × 68) sale con x / largo × 100 e y / ancho × 68.
|
| Cada punto dice de dónde sale: «v» visto en el vídeo, «e» estimado (hueco
| corto entre dos vistas o la última posición al salir de cámara, que se
| desvanece), «g» GPS (de los nuestros que la cámara no enseña), «o» el balón
| en una acción de Opta y «~» sin dato.
*/

export type Fuente = "v" | "e" | "g" | "o" | "~";

export type JugadorVision = {
  /** teamId de Opta, «arb» (árbitro) o null. */
  eq: string | null;
  por: boolean;
  /** playerId de Opta si se sabe quién es. */
  id: string | null;
  nombre: string;
  dorsal: string;
  /** Cómo se sabe quién es: «gps» (emparejado con su GPS), «opta» (sus acciones) o «». */
  fuente: string;
  pos: string;
  est: string;
  vel: (number | null)[] | null;
  /** De dónde salen velocidad, metros y sprints: «gps» (los nuestros con GPS: la medida buena) o «video». */
  cifras?: "gps" | "video";
  vmax: number | null;
  metros: number | null;
  hsr: number | null;
  sprints: [number, number, number][];
  /** Segundos vistos. */
  visto: number;
  /** Error mediano frente a su GPS (m), si lo hay. */
  error: number | null;
};

export type CalidadVision = {
  estado: "verificada" | "estimada" | "descartada";
  motivo: string;
  gps: {
    mediana: number;
    p90: number;
    muestras: number;
    jugadores: number;
    por_jugador: Record<string, number>;
    /** Sin saber quién es quién: de cada nuestro, el visto más cercano de su equipo (m). */
    cercano?: number | null;
    reloj_gps: number | null;
  } | null;
  opta: { distancia_media: number | null; acciones: number; desfase: number };
  reloj: { usado?: "gps" | "opta"; opta: number; gps: number | null; diferencia: number | null };
  campo: { cobertura: number; coste_rayas?: number | null; fotogramas: number; con_campo: number };
  vistos: number;
};

export type DocVision = {
  v: number;
  clave: string;
  partido: string;
  parte: number;
  segundo: number;
  hz: number;
  n: number;
  /** Segundo de Opta (reloj corrido de la parte) del primer instante; también el segundo 0 del vídeo. */
  t0: number;
  video0: number;
  video: string | null;
  campo: { largo: number; ancho: number };
  ataca: string;
  jugadores: JugadorVision[];
  balon: { pos: string; est: string };
  calidad: CalidadVision;
  hecho: string;
  motor?: { segundos: number; modelos: Record<string, { sha256: string; origen: string }> };
};

export type IndiceVision = { clips: Record<string, { estado: string; mediana: number | null; vistos: number; hecho: string }> };

const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const IDX = new Map([...ALFA].map((c, i) => [c, i]));

export type PuntoV = { x: number; y: number } | null;

/** 3 letras por punto (n = xq·320 + yq, cuartos de metro desde −5 m). */
export function decodificaVision(txt: string): PuntoV[] {
  const out: PuntoV[] = [];
  for (let k = 0; k + 3 <= txt.length; k += 3) {
    if (txt[k] === "~") {
      out.push(null);
      continue;
    }
    const n = (IDX.get(txt[k]) ?? 0) * 4096 + (IDX.get(txt[k + 1]) ?? 0) * 64 + (IDX.get(txt[k + 2]) ?? 0);
    out.push({ x: Math.floor(n / 320) / 4 - 5, y: (n % 320) / 4 - 5 });
  }
  return out;
}

/** La clave del documento (la de /api/docs no admite «|»). */
export const claveVision = (partido: string, parte: number, segundo: number) => `vision3d:${partido}:${parte}:${Math.round(segundo)}`;

/** El clip del índice para un gol: la clave exacta o ±2 s (el segundo del remate y el del gol pueden bailar). */
export function buscaEnIndice(indice: IndiceVision | null, partido: string, parte: number, segundo: number): string | null {
  if (!indice?.clips) return null;
  const s = Math.round(segundo);
  for (const d of [0, -1, 1, -2, 2]) {
    const k = `${partido}|${parte}|${s + d}`;
    const fila = indice.clips[k];
    if (fila && fila.estado !== "descartada") return claveVision(partido, parte, s + d);
  }
  return null;
}

/** Un jugador ya decodificado, en el campo de la pizarra (100 × 68). */
export type PistaVision = {
  k: number;
  eq: string | null;
  por: boolean;
  id: string | null;
  nombre: string;
  dorsal: string;
  fuente: string;
  pts: PuntoV[];
  est: string;
  vel: (number | null)[] | null;
  cifras?: "gps" | "video";
  vmax: number | null;
  metros: number | null;
  hsr: number | null;
  sprints: [number, number, number][];
  visto: number;
  error: number | null;
};

export type JugadaVision = {
  doc: DocVision;
  pistas: PistaVision[];
  balon: PuntoV[];
  balonEst: string;
  duracion: number;
};

/** Pasa el documento al campo de la pizarra (x 0-100, y 0-68). */
export function preparaVision(doc: DocVision): JugadaVision {
  const sx = 100 / doc.campo.largo;
  const sy = 68 / doc.campo.ancho;
  const alCampo = (p: PuntoV): PuntoV => (p ? { x: p.x * sx, y: p.y * sy } : null);
  const pistas = doc.jugadores.map((j, k) => ({ ...j, k, pts: decodificaVision(j.pos).map(alCampo) }));
  return { doc, pistas, balon: decodificaVision(doc.balon.pos).map(alCampo), balonEst: doc.balon.est, duracion: doc.n / doc.hz };
}

/** Posición en el segundo t (interpolada entre muestras) y de dónde sale. */
export function enVision(pts: PuntoV[], est: string, hz: number, t: number): { x: number; y: number; f: Fuente; desde: number } | null {
  const u = t * hz;
  const i = Math.max(0, Math.min(pts.length - 1, Math.floor(u)));
  const a = pts[i];
  if (!a) return null;
  const b = pts[i + 1];
  const w = u - i;
  const f = (est[i] ?? "~") as Fuente;
  /* Cuánto lleva estimado (para desvanecer al que salió de cámara). */
  let desde = 0;
  if (f === "e") {
    let j = i;
    while (j > 0 && est[j - 1] === "e") j--;
    desde = (i - j) / hz;
  }
  if (!b) return { x: a.x, y: a.y, f, desde };
  return { x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w, f, desde };
}

/** Velocidad (km/h) en t, si se ha medido ahí. */
export function velEn(p: PistaVision, hz: number, t: number): number | null {
  if (!p.vel) return null;
  const i = Math.round(t * hz);
  return p.vel[i] ?? null;
}

/**
 * Metros recorridos hasta t: la velocidad medida (ya suavizada, la misma de
 * la que salen los metros del clip) integrada; los puntos sueltos tiemblan y
 * sumarlos daba de más. Sin velocidad, de los puntos (campo de la pizarra).
 */
export function metrosHasta(p: PistaVision, hz: number, t: number, campo: { largo: number; ancho: number }): number {
  const hasta = Math.min(p.pts.length - 1, Math.floor(t * hz));
  if (p.vel) {
    let m = 0;
    for (let k = 1; k <= hasta; k++) m += (p.vel[k] ?? 0) / 3.6 / hz;
    return p.metros != null ? Math.min(m, p.metros) : m;
  }
  const kx = campo.largo / 100;
  const ky = campo.ancho / 68;
  let m = 0;
  for (let k = 1; k <= hasta; k++) {
    const a = p.pts[k - 1];
    const b = p.pts[k];
    if (!a || !b || p.est[k] === "~" || p.est[k - 1] === "~") continue;
    const d = Math.hypot((b.x - a.x) * kx, (b.y - a.y) * ky);
    if (d < 1.2) m += d;
  }
  return m;
}

/** La estela: los últimos `seg` segundos de un jugador (puntos con dato). */
export function estela(pts: PuntoV[], hz: number, t: number, seg: number): { x: number; y: number }[] {
  const fin = Math.min(pts.length - 1, Math.floor(t * hz));
  const ini = Math.max(0, fin - Math.round(seg * hz));
  const out: { x: number; y: number }[] = [];
  for (let k = ini; k <= fin; k++) {
    const p = pts[k];
    if (p) out.push(p);
  }
  return out;
}

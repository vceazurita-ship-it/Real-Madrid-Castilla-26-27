/*
| RÉPLICA DEL PARTIDO Y GOL EXPLICADO (13/12/2026, Laboratorio; la réplica,
| abierta a todo el staff desde el mismo día).
|
| Inspirado en dos vídeos de X que mandó el analista: «pitch-replay» (tracking
| desde el vídeo: forma del equipo y repetición 2D sincronizada) y el gol
| explicado de Astra (flechas, nota por jugador y voz en off).
|
| Lo nuestro no adivina: los nuestros salen del GPS (grabado a 10 Hz, guardado
| aquí a 2 Hz, cuadrado con Opta a ~4 m) y el balón de los eventos de Opta. Del rival no hay posiciones.
| Los documentos los escribe scripts/condicional/gps-partido.mjs (apartado 10):
| condicional:replica:<partido> y condicional:goles:<partido>.
|
| Umbrales del experto de fútbol (UEFA Pro, 13/12/2026):
|   · forma rota: distancia entre líneas > 15 m, longitud del bloque sin portero
|     > 40 m en defensa, basculación (centro del bloque frente al balón, a lo
|     ancho) > 15 m; tras perder, menos de 6 por detrás del balón a los 5 s.
|     Una rotura cuenta si dura 3 s o más con el balón en juego.
|   · nota del gol: se parte de 6 y se acota de 0 a 10; sólo los que estuvieron
|     a menos de 25 m del balón en los 15 s previos. Es interna: al jugador se le
|     enseña «clave», «correcto» o «mejorable».
*/

export type Punto = [number, number];
export type JugadorDoc = { id: string; nombre: string; dorsal: number | string | null; puesto: string | null };

export type DocReplica = {
  partido: string;
  fecha: string;
  rival: string;
  hz: number;
  campo: { largo: number; ancho: number };
  jugadores: Record<string, JugadorDoc>;
  partes: Record<string, { ini: number; fin: number; pasos: number }>;
  pos: Record<string, Record<string, string>>;
  fase: Record<string, string>;
  /** [parte, segundo de Opta, x, y, tipo, lado (1 nuestro, 2 suyo), clave nuestra] */
  balon: [number, number, number, number, string, number, string][];
};

/** [t desde el inicio de la ventana, x, y, tipo, lado, clave nuestra o nombre suyo, fin x, fin y, xG, nombre] */
export type EventoGol = [number, number | null, number | null, string, number, string, number | null, number | null, number | null, string];
export type Gol = {
  parte: number;
  segundo: number;
  minuto: number;
  aFavor: boolean;
  propia: boolean;
  autor: string;
  xG: number | null;
  ini: number;
  pasos: number;
  pos: Record<string, string>;
  vel: Record<string, (number | null)[]>;
  balon: EventoGol[];
};
export type DocGoles = { partido: string; fecha: string; rival: string; hz: number; campo: { largo: number; ancho: number }; jugadores: Record<string, JugadorDoc>; goles: Gol[] };

/* ------------------------------- posiciones ------------------------------- */

const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const IDX = new Map([...ALFA].map((c, i) => [c, i]));
/** 3 letras por punto: x, y en el campo de Opta (0-100, atacando a la derecha). */
export function decodifica(txt: string | undefined): (Punto | null)[] {
  const out: (Punto | null)[] = [];
  if (!txt) return out;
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

export const FASES = ["", "ataqueOrg", "transOf", "abpOf", "defensaOrg", "transDef", "abpDef"] as const;
export const NOMBRE_FASE: Record<string, string> = {
  ataqueOrg: "Ataque organizado",
  transOf: "Tras robar",
  abpOf: "ABP a favor",
  defensaOrg: "Defensa organizada",
  transDef: "Tras perder",
  abpDef: "ABP en contra",
};

/** El balón en un segundo de Opta: entre dos eventos, en línea recta; fuera, el último. */
export function balonEn(eventos: { s: number; x: number; y: number }[], s: number): Punto | null {
  if (!eventos.length) return null;
  let lo = 0;
  let hi = eventos.length - 1;
  if (s <= eventos[0].s) return [eventos[0].x, eventos[0].y];
  if (s >= eventos[hi].s) return [eventos[hi].x, eventos[hi].y];
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (eventos[m].s <= s) lo = m;
    else hi = m;
  }
  const a = eventos[lo];
  const b = eventos[hi];
  const f = (s - a.s) / Math.max(0.1, b.s - a.s);
  return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f];
}

/* --------------------------------- la forma -------------------------------- */

export type Forma = {
  /** Metros entre la línea defensiva y la del centro del campo. */
  lineas: number | null;
  /** Largo del bloque sin el portero (del más retrasado al más adelantado de campo), en metros. */
  longitud: number;
  anchura: number;
  /** Altura de la línea defensiva desde nuestra portería, en metros. */
  altura: number;
  /** Distancia a lo ancho entre el centro del bloque y el balón, en metros. */
  basculacion: number | null;
  /** Cuántos de campo por detrás del balón. */
  detras: number | null;
  n: number;
};

export const UMBRAL = { lineas: 15, longitud: 40, basculacion: 15, detras: 6 };
export const OBJETIVO = { lineas: 12, longitud: 35, basculacion: 10 };

const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function formaDe(ps: { p: Punto; puesto: string | null }[], balon: Punto | null, campo: { largo: number; ancho: number }): Forma | null {
  const campoJ = ps.filter((x) => x.puesto !== "Goalkeeper");
  if (campoJ.length < 7) return null;
  const xs = campoJ.map((x) => x.p[0]).sort((a, b) => a - b);
  const ys = campoJ.map((x) => x.p[1]).sort((a, b) => a - b);
  const L = campo.largo / 100;
  const A = campo.ancho / 100;
  /* Líneas por puesto de Opta; sin puestos, los 4 más retrasados y los 4 siguientes. */
  let def = campoJ.filter((x) => x.puesto === "Defender").map((x) => x.p[0]);
  let med = campoJ.filter((x) => x.puesto === "Midfielder").map((x) => x.p[0]);
  if (def.length < 3 || med.length < 2) {
    def = xs.slice(0, 4);
    med = xs.slice(4, 8);
  }
  const md = media(def);
  const mm = media(med);
  const cy = media(campoJ.map((x) => x.p[1]));
  return {
    lineas: md != null && mm != null ? Math.max(0, (mm - md) * L) : null,
    /* 13/12/2026 (experto de análisis): el bloque entero de campo; recortado (sin el más
       adelantado ni el más retrasado) medía 21-28 m y el umbral de 40 nunca saltaba. */
    longitud: (xs[xs.length - 1] - xs[0]) * L,
    anchura: (ys[ys.length - 2] - ys[1]) * A,
    altura: (media(xs.slice(0, 4)) ?? 0) * L,
    basculacion: balon && cy != null ? Math.abs(cy - balon[1]) * A : null,
    detras: balon ? campoJ.filter((x) => x.p[0] < balon[0]).length : null,
    n: campoJ.length,
  };
}

/* --------------------------- la réplica, instante a instante --------------------------- */

export type Instante = { parte: number; s: number; fase: number; jugadores: { k: string; p: Punto }[]; balon: Punto | null; forma: Forma | null };

export function preparaReplica(doc: DocReplica) {
  const pos: Record<string, Record<string, (Punto | null)[]>> = {};
  for (const [k, partes] of Object.entries(doc.pos)) {
    pos[k] = {};
    for (const [p, txt] of Object.entries(partes)) pos[k][p] = decodifica(txt);
  }
  const balon: Record<string, { s: number; x: number; y: number }[]> = { "1": [], "2": [] };
  for (const b of doc.balon) balon[String(b[0])]?.push({ s: b[1], x: b[2], y: b[3] });
  for (const k of Object.keys(balon)) balon[k].sort((a, b) => a.s - b.s);
  const instante = (parte: number, n: number): Instante => {
    const P = doc.partes[String(parte)];
    const s = P.ini + n / doc.hz;
    const jugadores: { k: string; p: Punto }[] = [];
    for (const k of Object.keys(pos)) {
      const p = pos[k][String(parte)]?.[n];
      if (p) jugadores.push({ k, p });
    }
    const b = balonEn(balon[String(parte)] ?? [], s);
    const fase = Number(doc.fase[String(parte)]?.[n] ?? 0);
    return { parte, s, fase, jugadores, balon: b, forma: formaDe(jugadores.map((j) => ({ p: j.p, puesto: doc.jugadores[j.k]?.puesto ?? null })), b, doc.campo) };
  };
  return { instante, balon, pos };
}

export type Rotura = { parte: number; desde: number; hasta: number; fase: number; que: "lineas" | "longitud" | "basculacion" | "detras"; peor: number; lado: "izquierda" | "derecha" | "centro"; /** Décima (paso) del peor instante. */ nPeor: number };

/** Balón pegado a la banda (a menos de ~12 m de la raya): ahí el bloque bien colocado ya queda lejos a lo ancho. */
const enBanda = (b: Punto | null) => b != null && (b[1] < 18 || b[1] > 82);

const QUE_ES: Record<Rotura["que"], string> = {
  lineas: "líneas separadas",
  longitud: "bloque largo",
  basculacion: "no bascula",
  detras: "pocos por detrás del balón",
};
export const nombreRotura = (r: Rotura) => QUE_ES[r.que];

/** Las roturas de la forma (≥ 3 s seguidos con el balón en juego), en las fases sin balón. */
export function roturas(doc: DocReplica, instante: (parte: number, n: number) => Instante): Rotura[] {
  const out: Rotura[] = [];
  const minimo = 3 * doc.hz;
  for (const parte of [1, 2]) {
    const P = doc.partes[String(parte)];
    if (!P) continue;
    const abiertas = new Map<Rotura["que"], { n0: number; peor: number; nPeor: number; fase: number; ys: number[] }>();
    const cierra = (q: Rotura["que"], n: number) => {
      const a = abiertas.get(q);
      abiertas.delete(q);
      if (!a || n - a.n0 < minimo) return;
      const yb = media(a.ys) ?? 50;
      out.push({ parte, desde: P.ini + a.n0 / doc.hz, hasta: P.ini + n / doc.hz, fase: a.fase, que: q, peor: a.peor, nPeor: a.nPeor, lado: yb > 62 ? "izquierda" : yb < 38 ? "derecha" : "centro" });
    };
    /* Tras perder: a los 5 s de cada pérdida, cuántos por detrás del balón. */
    let inicioTD = -1;
    for (let n = 0; n < P.pasos; n++) {
      const f = Number(doc.fase[String(parte)]?.[n] ?? 0);
      if (f === 5 && inicioTD < 0) inicioTD = n;
      if (f !== 5) inicioTD = -1;
      if (inicioTD >= 0 && n - inicioTD === 5 * doc.hz) {
        const it = instante(parte, n);
        const d = it.forma?.detras;
        if (d != null && d < UMBRAL.detras) out.push({ parte, desde: P.ini + inicioTD / doc.hz, hasta: it.s, fase: 5, que: "detras", peor: d, nPeor: n, lado: it.balon && it.balon[1] > 62 ? "izquierda" : it.balon && it.balon[1] < 38 ? "derecha" : "centro" });
      }
      const sinBalon = f === 4 || f === 5;
      if (!sinBalon) {
        for (const q of [...abiertas.keys()]) cierra(q, n);
        continue;
      }
      const it = instante(parte, n);
      const F = it.forma;
      const mira: [Rotura["que"], number | null, number][] = [
        ["lineas", F?.lineas ?? null, UMBRAL.lineas],
        ["longitud", f === 4 ? (F?.longitud ?? null) : null, UMBRAL.longitud],
        ["basculacion", enBanda(it.balon) ? null : (F?.basculacion ?? null), UMBRAL.basculacion],
      ];
      for (const [q, v, u] of mira) {
        if (v != null && v > u) {
          const a = abiertas.get(q) ?? { n0: n, peor: 0, nPeor: n, fase: f, ys: [] };
          if (v > a.peor) {
            a.peor = v;
            a.nPeor = n;
          }
          if (it.balon) a.ys.push(it.balon[1]);
          abiertas.set(q, a);
        } else cierra(q, n);
      }
    }
    for (const q of [...abiertas.keys()]) cierra(q, P.pasos);
  }
  /* Las del mismo tipo a menos de 5 s, una sola (la jugada es la misma). */
  out.sort((a, b) => a.parte - b.parte || a.que.localeCompare(b.que) || a.desde - b.desde);
  const juntas: Rotura[] = [];
  for (const r of out) {
    const prev = juntas[juntas.length - 1];
    if (prev && prev.parte === r.parte && prev.que === r.que && r.desde - prev.hasta <= 5) {
      prev.hasta = Math.max(prev.hasta, r.hasta);
      const peor = r.que === "detras" ? r.peor < prev.peor : r.peor > prev.peor;
      if (peor) {
        prev.peor = r.peor;
        prev.nPeor = r.nPeor;
      }
      continue;
    }
    juntas.push({ ...r });
  }
  return juntas.sort((a, b) => a.parte - b.parte || a.desde - b.desde);
}

/**
 * Gravedad de 0 a 100 dentro de su tipo (13/12/2026, experto de análisis: antes
 * «líneas» llegaba a 170 y «pocos por detrás» a 24, y éstas nunca salían).
 * Exceso sobre el umbral (proporción) por la raíz de lo que dura, normalizado por
 * la peor de su tipo en el partido.
 */
function bruta(r: Rotura) {
  if (r.que === "detras") return UMBRAL.detras - r.peor;
  const u = UMBRAL[r.que];
  return ((r.peor - u) / u) * Math.sqrt(Math.max(3, Math.min(20, r.hasta - r.desde)));
}
export function gravedades(rs: Rotura[]) {
  const max = new Map<Rotura["que"], number>();
  for (const r of rs) max.set(r.que, Math.max(max.get(r.que) ?? 0, bruta(r)));
  return new Map(rs.map((r) => [r, Math.round((100 * bruta(r)) / (max.get(r.que) || 1))]));
}

/* ----------------------- castigo y responsable (experto de fútbol) ----------------------- */

const TIROS = new Set(["AttemptSaved", "Miss", "Post", "Goal", "SavedShot"]);
export type Castigo = { nivel: 0 | 1 | 2 | 3 | 4 | 5; texto: string; s: number | null };
const NIVEL_TXT = ["", "recibe entre nuestras líneas", "llega a nuestro último tercio", "toca el balón en nuestra área", "remata", "marca"];

/** Las dos líneas (defensa y medios) en un instante, con el mismo reparto que formaDe. */
function lineasDe(doc: DocReplica, it: Instante) {
  const campo = it.jugadores.filter((j) => doc.jugadores[j.k]?.puesto !== "Goalkeeper");
  let def = campo.filter((j) => doc.jugadores[j.k]?.puesto === "Defender");
  let med = campo.filter((j) => doc.jugadores[j.k]?.puesto === "Midfielder");
  if (def.length < 3 || med.length < 2) {
    const orden = [...campo].sort((a, b) => a.p[0] - b.p[0]);
    def = orden.slice(0, 4);
    med = orden.slice(4, 8);
  }
  return { campo, def, med, xd: media(def.map((j) => j.p[0])), xm: media(med.map((j) => j.p[0])) };
}

/**
 * ¿La castigó el rival? Sus eventos de Opta entre el inicio de la rotura y 8 s
 * después de cerrarse: 5 gol, 4 remate, 3 toque en nuestra área, 2 en nuestro
 * último tercio, 1 toque entre nuestras líneas o a la espalda de la defensa
 * (con nuestras líneas del GPS de ese segundo). En nuestro sentido: nuestra portería en x = 0.
 */
export function castigo(doc: DocReplica, r: Rotura, instante: (parte: number, n: number) => Instante): Castigo {
  const P = doc.partes[String(r.parte)];
  let mejor: Castigo = { nivel: 0, texto: "sin consecuencia", s: null };
  if (!P) return mejor;
  for (const e of doc.balon) {
    if (e[0] !== r.parte || e[5] !== 2 || e[1] < r.desde || e[1] > r.hasta + 8) continue;
    const [x, y, tipo] = [e[2], e[3], e[4]];
    let nivel: Castigo["nivel"] = 0;
    if (tipo === "Goal") nivel = 5;
    else if (TIROS.has(tipo)) nivel = 4;
    else if (x < 17 && y > 21 && y < 79) nivel = 3;
    else if (x < 33.3) nivel = 2;
    else {
      const n = Math.max(0, Math.min(P.pasos - 1, Math.round((e[1] - P.ini) * doc.hz)));
      const { xd, xm } = lineasDe(doc, instante(r.parte, n));
      if (xd != null && xm != null && x < xm && x > xd - 25) nivel = 1;
    }
    if (nivel > mejor.nivel) mejor = { nivel, texto: NIVEL_TXT[nivel], s: e[1] };
  }
  return mejor;
}

export type Responsable = { claves: string[]; texto: string };
const MIN_DESVIO = 6; /* el GPS va a ±4 m: por debajo de 6 m no se nombra a nadie */

/** Quién abre la forma en el peor instante (con desvío ≥ 6 m), o nadie. */
export function responsable(doc: DocReplica, r: Rotura, instante: (parte: number, n: number) => Instante): Responsable | null {
  const L = doc.campo.largo / 100;
  const A = doc.campo.ancho / 100;
  const it = instante(r.parte, r.nPeor);
  const { campo, def, med, xd, xm } = lineasDe(doc, it);
  const dors = (k: string) => String(doc.jugadores[k]?.dorsal ?? doc.jugadores[k]?.nombre ?? k);
  if (r.que === "lineas" && xd != null && xm != null) {
    const cand = [
      ...def.map((j) => ({ k: j.k, d: (j.p[0] - xd) * L, linea: "defensa" })),
      ...med.map((j) => ({ k: j.k, d: (j.p[0] - xm) * L, linea: "medios" })),
    ]
      /* Abre las líneas quien se aleja de la otra: el defensa que se hunde o el medio que salta. */
      .filter((c) => (c.linea === "defensa" ? c.d < 0 : c.d > 0) && Math.abs(c.d) >= MIN_DESVIO)
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    const c = cand[0];
    if (!c) return null;
    return { claves: [c.k], texto: `${dors(c.k)} ${c.linea === "defensa" ? "se hunde" : "salta"} ${Math.round(Math.abs(c.d))} m ${c.linea === "defensa" ? "por detrás de su línea" : "por delante de su línea"}` };
  }
  if (r.que === "basculacion" && it.balon) {
    const ys = def.map((j) => j.p[1]);
    const my = media(ys);
    if (my == null) return null;
    const bLado = it.balon[1] > my ? 1 : -1;
    /* El de la línea defensiva más lejos del lado del balón, contra la media de su línea. */
    const cand = def.map((j) => ({ k: j.k, d: (my - j.p[1]) * bLado * A })).filter((c) => c.d >= MIN_DESVIO).sort((a, b) => b.d - a.d);
    const c = cand[0];
    if (!c) return null;
    return { claves: [c.k], texto: `${dors(c.k)} se queda en el lado contrario, a ${Math.round(c.d)} m de su línea` };
  }
  if (r.que === "longitud" && campo.length >= 2) {
    const orden = [...campo].sort((a, b) => a.p[0] - b.p[0]);
    const atras = orden[0];
    const delante = orden[orden.length - 1];
    if ((delante.p[0] - atras.p[0]) * L < UMBRAL.longitud) return null;
    return { claves: [delante.k, atras.k], texto: `${dors(delante.k)} (el más adelantado) y ${dors(atras.k)} (el último), a ${Math.round((delante.p[0] - atras.p[0]) * L)} m` };
  }
  if (r.que === "detras" && it.balon) {
    const bx = it.balon[0];
    /* Los delanteros se quedan arriba a propósito: se nombra a defensas y medios. */
    const delante = campo
      .filter((j) => doc.jugadores[j.k]?.puesto !== "Attacker")
      .map((j) => ({ k: j.k, d: (j.p[0] - bx) * L }))
      .filter((c) => c.d >= MIN_DESVIO)
      .sort((a, b) => b.d - a.d)
      .slice(0, 3);
    if (!delante.length) return null;
    return { claves: delante.map((c) => c.k), texto: `por delante del balón: ${delante.map((c) => `${dors(c.k)} (${Math.round(c.d)} m)`).join(", ")}` };
  }
  return null;
}

/* --------------------- tiempo con la forma rota (experto de análisis) --------------------- */

export type TiempoRoto = { fase: number; segundos: number; rotos: number; perdidas?: { n: number; rotas: number } };

/**
 * % de segundos con la forma rota en defensa organizada y tras perder (a 1 Hz,
 * con los mismos umbrales que las roturas), y la base de «tras perder»: de todas
 * las pérdidas, en cuántas a los 5 s había menos de 6 por detrás (las recuperadas
 * antes de 5 s cuentan como bien).
 */
export function tiempoRoto(doc: DocReplica, instante: (parte: number, n: number) => Instante): TiempoRoto[] {
  const acc = new Map<number, { segundos: number; rotos: number }>();
  let perd = 0;
  let perdRotas = 0;
  for (const parte of [1, 2]) {
    const P = doc.partes[String(parte)];
    if (!P) continue;
    const fz = doc.fase[String(parte)] ?? "";
    for (let n = 0; n < P.pasos; n += doc.hz) {
      const f = Number(fz[n] ?? 0);
      if (f !== 4 && f !== 5) continue;
      const it = instante(parte, n);
      const F = it.forma;
      if (!F) continue;
      const roto = (F.lineas ?? 0) > UMBRAL.lineas || (f === 4 && F.longitud > UMBRAL.longitud) || (!enBanda(it.balon) && (F.basculacion ?? 0) > UMBRAL.basculacion);
      const a = acc.get(f) ?? { segundos: 0, rotos: 0 };
      a.segundos++;
      if (roto) a.rotos++;
      acc.set(f, a);
    }
    for (let n = 0; n < P.pasos; n++) {
      if (Number(fz[n] ?? 0) !== 5 || Number(fz[n - 1] ?? 0) === 5) continue;
      perd++;
      const n5 = n + 5 * doc.hz;
      let sigue = true;
      for (let k = n; k <= n5 && k < P.pasos; k++) if (Number(fz[k] ?? 0) !== 5) sigue = false;
      if (!sigue || n5 >= P.pasos) continue;
      const d = instante(parte, n5).forma?.detras;
      if (d != null && d < UMBRAL.detras) perdRotas++;
    }
  }
  return [...acc.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([fase, a]) => ({ fase, ...a, ...(fase === 5 ? { perdidas: { n: perd, rotas: perdRotas } } : {}) }));
}

/** Medianas de la forma por fase, a 1 Hz (para «lo que buscábamos y lo que hicimos»). */
export function resumenFases(doc: DocReplica, instante: (parte: number, n: number) => Instante) {
  const acc = new Map<number, { lineas: number[]; longitud: number[]; anchura: number[]; altura: number[]; basculacion: number[] }>();
  for (const parte of [1, 2]) {
    const P = doc.partes[String(parte)];
    if (!P) continue;
    for (let n = 0; n < P.pasos; n += doc.hz) {
      const f = Number(doc.fase[String(parte)]?.[n] ?? 0);
      if (!f) continue;
      const F = instante(parte, n).forma;
      if (!F) continue;
      const a = acc.get(f) ?? { lineas: [], longitud: [], anchura: [], altura: [], basculacion: [] };
      if (F.lineas != null) a.lineas.push(F.lineas);
      a.longitud.push(F.longitud);
      a.anchura.push(F.anchura);
      a.altura.push(F.altura);
      if (F.basculacion != null) a.basculacion.push(F.basculacion);
      acc.set(f, a);
    }
  }
  const mediana = (xs: number[]) => {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  };
  return [...acc.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([f, a]) => ({ fase: f, segundos: a.longitud.length, lineas: mediana(a.lineas), longitud: mediana(a.longitud), anchura: mediana(a.anchura), altura: mediana(a.altura), basculacion: mediana(a.basculacion) }));
}

/* --------------------------------- el gol --------------------------------- */

export type Nota = { k: string; nombre: string; nota: number; etiqueta: "clave" | "correcto" | "mejorable"; motivos: { t: string; d: number }[] };
export type Explicacion = { notas: Nota[]; frases: { t: number; texto: string }[]; claves: { pase: EventoGol | null; remate: EventoGol | null; perdida: EventoGol | null } };

const TIPO_ES: Record<string, string> = { Pass: "pase", TakeOn: "regate", Goal: "gol", AttemptSaved: "remate parado", Miss: "remate fuera", Post: "al palo", Tackle: "entrada", Interception: "intercepción", BallRecovery: "recuperación", Clearance: "despeje", Foul: "falta", Aerial: "duelo aéreo", Dispossessed: "le roban", BallTouch: "toque", Corner: "córner", Save: "parada", Cross: "centro" };
export const tipoEs = (t: string) => TIPO_ES[t] ?? t;

function zona(x: number, y: number) {
  const alto = x < 33 ? "en nuestro campo" : x < 66 ? "en el centro del campo" : "en campo rival";
  const lado = y > 66 ? "por la izquierda" : y < 34 ? "por la derecha" : "por dentro";
  return `${alto}, ${lado}`;
}
const m1 = (v: number) => `${Math.round(v)} m`;

/** Distancia (m) de un punto a un segmento, en el campo real. */
function aSegmento(p: Punto, a: Punto, b: Punto, L: number, A: number) {
  const P = [p[0] * L, p[1] * A];
  const Aa = [a[0] * L, a[1] * A];
  const B = [b[0] * L, b[1] * A];
  const dx = B[0] - Aa[0];
  const dy = B[1] - Aa[1];
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((P[0] - Aa[0]) * dx + (P[1] - Aa[1]) * dy) / l2));
  return Math.hypot(P[0] - (Aa[0] + t * dx), P[1] - (Aa[1] + t * dy));
}

/** Nota y relato de un gol (en contra, con las reglas del experto; a favor, protagonistas y vigilancias). */
export function explicaGol(doc: DocGoles, g: Gol): Explicacion {
  const L = doc.campo.largo / 100;
  const A = doc.campo.ancho / 100;
  const hz = doc.hz;
  const tGol = g.segundo - g.ini;
  const pos = Object.fromEntries(Object.entries(g.pos).map(([k, t]) => [k, decodifica(t)]));
  const en = (k: string, t: number): Punto | null => pos[k]?.[Math.max(0, Math.min(g.pasos - 1, Math.round(t * hz)))] ?? null;
  const dist = (a: Punto, b: Punto) => Math.hypot((a[0] - b[0]) * L, (a[1] - b[1]) * A);
  const ev = g.balon.filter((e) => e[1] != null && e[2] != null);
  const balon = ev.map((e) => ({ s: e[0], x: e[1]!, y: e[2]! }));
  const bEn = (t: number) => balonEn(balon, t);
  const nombre = (k: string) => doc.jugadores[k]?.nombre ?? k;
  /* El apellido, salvo que dos lo compartan (Sergio y Joan Martínez): entonces el nombre entero. */
  const apellido = (k: string) => nombre(k).split(" ").slice(-1)[0];
  const corto = (k: string) => (Object.keys(doc.jugadores).filter((j) => apellido(j) === apellido(k)).length > 1 ? nombre(k) : apellido(k));
  const ataca = g.aFavor ? 1 : 2;
  const remate = [...ev].reverse().find((e) => e[3] === "Goal") ?? null;
  const pases = ev.filter((e) => e[4] === ataca && e[3] === "Pass" && e[0] <= tGol);
  const pase = pases[pases.length - 1] ?? null;
  /* La pérdida: el último evento nuestro (en contra) o suyo (a favor) antes de la jugada del gol. */
  const delOtro = ev.filter((e) => e[4] !== ataca && e[0] <= tGol);
  const perdida = delOtro.length ? delOtro[delOtro.length - 1] : null;
  const frases: { t: number; texto: string }[] = [];
  const notas: Nota[] = [];

  if (!g.aFavor) {
    /* Sólo puntúan los que pasaron a menos de 25 m del balón en los 15 s previos. */
    const desde = Math.max(0, tGol - 15);
    const implicados = Object.keys(pos).filter((k) => {
      for (let t = desde; t <= tGol; t += 0.5) {
        const p = en(k, t);
        const b = bEn(t);
        if (p && b && dist(p, b) < 25) return true;
      }
      return false;
    });
    const motivos = new Map<string, { t: string; d: number }[]>(implicados.map((k) => [k, []]));
    const suma = (k: string, d: number, t: string) => motivos.get(k)?.push({ t, d });
    const puesto = (k: string) => doc.jugadores[k]?.puesto ?? null;

    if (pase) {
      const bp: Punto = [pase[1]!, pase[2]!];
      const fin: Punto | null = pase[6] != null && pase[7] != null ? [pase[6], pase[7]] : remate ? [remate[1]!, remate[2]!] : null;
      for (const k of implicados) {
        const p = en(k, pase[0]);
        if (!p) continue;
        const delante = (p[0] - bp[0]) * L;
        if ((puesto(k) === "Defender" || puesto(k) === "Midfielder") && delante > 5) suma(k, -1, `por delante del balón en el pase clave (${m1(delante)})`);
        const pasador = en(k, Math.max(0, pase[0] - 2));
        if (pasador && dist(pasador, bp) <= 4) suma(k, 1, "presiona al pasador");
      }
      if (fin) {
        const cerca = implicados
          .map((k) => ({ k, p: en(k, pase[0]) }))
          .filter((x): x is { k: string; p: Punto } => Boolean(x.p))
          .map((x) => ({ k: x.k, d: aSegmento(x.p, bp, fin, L, A) }))
          .sort((a, b) => a.d - b.d);
        for (const c of cerca) if (c.d <= 3) suma(c.k, 1, `cierra la línea de pase (${m1(c.d)})`);
        if (cerca[0] && cerca[0].d > 8) suma(cerca[0].k, -1, `el más cercano a la línea de pase, a ${m1(cerca[0].d)}`);
      }
      /* Habilita: el último, más de 3 m por detrás del resto de su línea, con el remate por detrás de esa línea. */
      const defs = implicados.map((k) => ({ k, p: en(k, pase[0]) })).filter((x): x is { k: string; p: Punto } => Boolean(x.p) && puesto(x.k) !== "Goalkeeper");
      if (defs.length >= 3 && remate) {
        const xs = defs.sort((a, b) => a.p[0] - b.p[0]);
        const ultimo = xs[0];
        const linea = (xs[1].p[0] + (xs[2]?.p[0] ?? xs[1].p[0])) / 2;
        if ((linea - ultimo.p[0]) * L > 3 && remate[1]! < linea) suma(ultimo.k, -1, `habilita: ${m1((linea - ultimo.p[0]) * L)} por detrás de su línea`);
      }
    }
    if (remate) {
      const br: Punto = [remate[1]!, remate[2]!];
      const cercanos = implicados
        .map((k) => ({ k, p: en(k, remate[0]) }))
        .filter((x): x is { k: string; p: Punto } => Boolean(x.p) && puesto(x.k) !== "Goalkeeper")
        .map((x) => ({ k: x.k, d: dist(x.p, br) }))
        .sort((a, b) => a.d - b.d);
      const c = cercanos[0];
      if (c) suma(c.k, c.d <= 3 ? 1 : c.d <= 6 ? 0 : -2, `el más cercano al rematador, a ${m1(c.d)}`);
    }
    if (perdida && perdida[4] === 1 && perdida[5]) {
      const k = perdida[5];
      const t0 = perdida[0];
      const b0: Punto = [perdida[1]!, perdida[2]!];
      const p0 = en(k, t0);
      const p3 = en(k, t0 + 3);
      const b3 = bEn(t0 + 3);
      if (motivos.has(k) && p0 && p3 && b3 && dist(p0, b0) - dist(p3, b3) < 5) suma(k, -1, "pierde el balón y no recorta 5 m en 3 s");
      for (const j of implicados) {
        const p = en(j, t0);
        if (!p || p[0] <= b0[0]) continue;
        const vs = (g.vel[j] ?? []).slice(Math.round(t0 * hz), Math.round((t0 + 5) * hz)).filter((v): v is number => v != null);
        const vmax = vs.length ? Math.max(...vs) : null;
        if (vmax == null) continue;
        if (vmax < 19.8) suma(j, -1, `repliegue lento tras la pérdida (${Math.round(vmax)} km/h)`);
        else if (vmax > 25) suma(j, 1, `repliegue a ${Math.round(vmax)} km/h`);
      }
    }
    for (const k of implicados) {
      const ms = motivos.get(k) ?? [];
      const nota = Math.max(0, Math.min(10, 6 + ms.reduce((a, m) => a + m.d, 0)));
      notas.push({ k, nombre: nombre(k), nota, etiqueta: nota >= 7 ? "clave" : nota >= 6 ? "correcto" : "mejorable", motivos: ms });
    }
    notas.sort((a, b) => a.nota - b.nota);

    /* El relato, atado al tiempo de la réplica. */
    const primero = ev.find((e) => e[4] === 2 && e[0] >= desde) ?? ev.find((e) => e[4] === 2);
    frases.push({ t: 0, texto: `Minuto ${g.minuto + 1}. Gol de ${g.autor || "el rival"}${g.xG != null ? `, con un remate de ${g.xG.toFixed(2).replace(".", ",")} de xG` : ""}.` });
    if (perdida && perdida[4] === 1 && perdida[5]) {
      const b = bEn(perdida[0] + 5);
      const detras = b ? Object.keys(pos).filter((k) => puesto(k) !== "Goalkeeper" && (en(k, perdida[0] + 5)?.[0] ?? 999) < b[0]).length : null;
      frases.push({ t: perdida[0], texto: `Empieza con una pérdida nuestra: ${tipoEs(perdida[3])} de ${corto(perdida[5])} ${zona(perdida[1]!, perdida[2]!)}.${detras != null ? ` A los cinco segundos, ${detras} de los nuestros estaban por detrás del balón.` : ""}` });
    } else if (primero) {
      frases.push({ t: primero[0], texto: `Empieza con un ${tipoEs(primero[3])} de ${primero[9] || "ellos"} ${zona(primero[1]!, primero[2]!)}.` });
    }
    if (pase) {
      const delante = implicados.filter((k) => (en(k, pase[0])?.[0] ?? -1) > pase[1]! && puesto(k) !== "Attacker" && puesto(k) !== "Goalkeeper").length;
      frases.push({ t: pase[0], texto: `Pase clave de ${pase[9] || "ellos"} ${zona(pase[1]!, pase[2]!)}${delante ? `: ${delante} de los nuestros de atrás o del medio estaban por delante del balón` : ""}.` });
    }
    if (remate) {
      const br: Punto = [remate[1]!, remate[2]!];
      const c = Object.keys(pos)
        .map((k) => ({ k, p: en(k, remate[0]) }))
        .filter((x): x is { k: string; p: Punto } => Boolean(x.p) && puesto(x.k) !== "Goalkeeper")
        .map((x) => ({ k: x.k, d: dist(x.p, br) }))
        .sort((a, b) => a.d - b.d)[0];
      frases.push({ t: remate[0], texto: `Remata ${remate[9] || g.autor || "el rival"}${c ? `, y el nuestro más cercano, ${corto(c.k)}, está a ${m1(c.d)}` : ""}.` });
    }
    const peor = notas.flatMap((n) => n.motivos.filter((m) => m.d < 0).map((m) => ({ ...m, k: n.k })));
    const tema = peor.some((m) => /repliegue|recorta/.test(m.t)) ? "la reacción tras perder: los cinco primeros segundos, dos al balón y el resto por detrás" : peor.some((m) => /línea de pase/.test(m.t)) ? "cerrar la línea de pase al hombre libre antes del último pase" : peor.some((m) => /rematador/.test(m.t)) ? "el marcaje dentro del área: llegar al rematador antes que el balón" : peor.some((m) => /delante del balón/.test(m.t)) ? "el repliegue por dentro, por detrás de la línea del balón" : "";
    if (tema) frases.push({ t: tGol + 0.5, texto: `Para entrenar: ${tema}.` });
  } else {
    /* A favor: quién la hizo y cómo quedamos atrás (vigilancias). */
    const nuestros = ev.filter((e) => e[4] === 1 && e[5]);
    const ultimos = nuestros.slice(-4);
    frases.push({ t: 0, texto: `Minuto ${g.minuto + 1}. Gol nuestro de ${g.autor}${g.xG != null ? `, ${g.xG.toFixed(2).replace(".", ",")} de xG` : ""}.` });
    for (const e of ultimos) frases.push({ t: e[0], texto: `${tipoEs(e[3])[0].toUpperCase()}${tipoEs(e[3]).slice(1)} de ${corto(e[5])} ${zona(e[1]!, e[2]!)}.` });
    if (remate) {
      const b: Punto = [remate[1]!, remate[2]!];
      const detras = Object.keys(pos).filter((k) => doc.jugadores[k]?.puesto !== "Goalkeeper" && (en(k, remate[0])?.[0] ?? 999) < b[0] - 20).length;
      frases.push({ t: remate[0], texto: `En el remate, ${detras} de los nuestros vigilaban por detrás, a más de 20 m del balón.` });
    }
    const prot = new Map<string, number>();
    for (const e of nuestros) prot.set(e[5], (prot.get(e[5]) ?? 0) + 1);
    for (const [k, n] of prot) notas.push({ k, nombre: nombre(k), nota: 6 + Math.min(3, n), etiqueta: "clave", motivos: [{ t: `${n} ${n === 1 ? "acción" : "acciones"} con balón en la jugada`, d: Math.min(3, n) }] });
  }
  return { notas, frases: frases.sort((a, b) => a.t - b.t), claves: { pase, remate, perdida } };
}

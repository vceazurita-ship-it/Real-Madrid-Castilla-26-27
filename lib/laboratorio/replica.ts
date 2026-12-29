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
|     ancho) > 15 m; tras perder, menos de 8 por detrás del balón a los 5 s (objetivo del analista, 15/12/2026).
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
  /* 25/12/2026 (ronda 2, análisis): «Balón parado», no la sigla, también en las barras por fase. */
  abpOf: "Balón parado a favor",
  defensaOrg: "Defensa organizada",
  transDef: "Tras perder",
  abpDef: "Balón parado en contra",
};
/** El nombre de la fase dentro de una frase: en minúscula, salvo la sigla («balón parado a favor», no «abp a favor»; 25/12/2026, expertos). */
export const faseEnFrase = (fase: number) => {
  const n = NOMBRE_FASE[FASES[fase]] ?? "";
  return n.startsWith("ABP") ? n.replace(/^ABP/, "balón parado") : n.charAt(0).toLowerCase() + n.slice(1);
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

/* detras: 15/12/2026, el analista: «deberían estar en 8 mínimo» (antes 6). */
export const UMBRAL = { lineas: 15, longitud: 40, basculacion: 15, detras: 8 };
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
        prev.fase = r.fase;
      }
      continue;
    }
    juntas.push({ ...r });
  }
  return juntas.sort((a, b) => a.parte - b.parte || a.desde - b.desde);
}

/**
 * Gravedad de 0 a 100 con una escala fija (13/12/2026, 2.ª ronda del experto de
 * análisis: normalizada por la peor del partido, cada partido tenía su 100 y no se
 * podía comparar). 100 = el doble del umbral durante 20 s; tras perder, nadie por detrás.
 */
export function gravedad(r: Rotura) {
  if (r.que === "detras") return Math.round((100 * (UMBRAL.detras - r.peor)) / UMBRAL.detras);
  const u = UMBRAL[r.que];
  const b = ((r.peor - u) / u) * Math.sqrt(Math.max(3, Math.min(20, r.hasta - r.desde)));
  return Math.max(0, Math.min(100, Math.round((100 * b) / Math.sqrt(20))));
}

/* ----------------------- castigo y responsable (experto de fútbol) ----------------------- */

const TIROS = new Set(["AttemptSaved", "Miss", "Post", "Goal", "SavedShot"]);
/* Para «toca en nuestra área / llega / recibe entre líneas», sólo acciones con el balón controlado (ni faltas, ni despejes, ni duelos). */
const CONTROL = new Set(["Pass", "TakeOn", "BallTouch", "Cross", "Carry", "Shield", "Pickup", "Corner", "FreeKick", "OffsidePass"]);
export type Castigo = { nivel: 0 | 1 | 2 | 3 | 4 | 5; texto: string; s: number | null; /** misma jugada que otra rotura (cuenta una vez) */ repetida?: boolean };
const NIVEL_TXT = ["", "recibe entre nuestras líneas", "llega a nuestro último tercio", "toca el balón en nuestra área", "remata", "marca"];
const nuestra = (f: number) => f === 1 || f === 2 || f === 3;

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
 * Lo más grave que hace el rival entre `desde` y `hasta` + 8 s (cortado en cuanto
 * el balón vuelve a ser nuestro): 5 gol, 4 remate, 3 toque controlado en nuestra
 * área, 2 en nuestro último tercio, 1 entre nuestras líneas o a su espalda (con
 * nuestras líneas del GPS de ese segundo). Sentido nuestro: nuestra portería en x = 0.
 */
export function castigoVentana(doc: DocReplica, parte: number, desde: number, hasta: number, instante: (parte: number, n: number) => Instante): Castigo {
  const P = doc.partes[String(parte)];
  let mejor: Castigo = { nivel: 0, texto: "sin consecuencia", s: null };
  if (!P) return mejor;
  const fz = doc.fase[String(parte)] ?? "";
  const paso = (s: number) => Math.max(0, Math.min(P.pasos - 1, Math.round((s - P.ini) * doc.hz)));
  let fin = hasta + 8;
  for (let n = paso(hasta); n <= paso(hasta + 8); n++) {
    if (nuestra(Number(fz[n] ?? 0))) {
      fin = P.ini + n / doc.hz;
      break;
    }
  }
  for (const e of doc.balon) {
    if (e[0] !== parte || e[5] !== 2 || e[1] < desde || e[1] > fin) continue;
    const [x, y, tipo] = [e[2], e[3], e[4]];
    let nivel: Castigo["nivel"] = 0;
    if (tipo === "Goal") nivel = 5;
    else if (TIROS.has(tipo)) nivel = 4;
    else if (!CONTROL.has(tipo)) nivel = 0;
    else if (x < 17 && y > 21 && y < 79) nivel = 3;
    else if (x < 33.3) nivel = 2;
    else {
      const { xd, xm } = lineasDe(doc, instante(parte, paso(e[1])));
      if (xd != null && xm != null && x < xm && x > xd - 25) nivel = 1;
    }
    if (nivel > mejor.nivel) mejor = { nivel, texto: NIVEL_TXT[nivel], s: e[1] };
  }
  return mejor;
}

/**
 * El castigo de cada rotura, con cada jugada del rival contada una sola vez: si
 * varias roturas (de distinto tipo, solapadas) se cuelgan del mismo remate, se
 * queda con la más grave y las otras quedan como «misma jugada».
 */
export function castigos(doc: DocReplica, rs: Rotura[], instante: (parte: number, n: number) => Instante) {
  const out = new Map<Rotura, Castigo>();
  const duenos = new Map<string, Rotura>();
  for (const r of rs) {
    const c = castigoVentana(doc, r.parte, r.desde, r.hasta, instante);
    out.set(r, c);
    if (c.s == null || c.nivel === 0) continue;
    const k = `${r.parte}-${c.s}`;
    const otro = duenos.get(k);
    if (!otro || gravedad(r) > gravedad(otro)) duenos.set(k, r);
  }
  for (const [r, c] of out) {
    if (c.s == null || c.nivel === 0) continue;
    if (duenos.get(`${r.parte}-${c.s}`) !== r) out.set(r, { ...c, repetida: true });
  }
  return out;
}

export type Responsable = { claves: string[]; texto: string };
const MIN_DESVIO = 6; /* el GPS va a ±4 m: por debajo de 6 m no se nombra a nadie */

/** Quién abre la forma en el peor instante (con desvío ≥ 6 m), o nadie. */
export function responsable(doc: DocReplica, r: Rotura, instante: (parte: number, n: number) => Instante): Responsable | null {
  const L = doc.campo.largo / 100;
  const A = doc.campo.ancho / 100;
  const it = instante(r.parte, r.nPeor);
  const { campo, def, med } = lineasDe(doc, it);
  /* 25/12/2026 (ronda 2, análisis): el dorsal y el apellido juntos, una sola vez («20 Martín salta 22 m»); la pantalla enlaza ese trozo a su ficha. */
  const dors = (k: string) => {
    const j = doc.jugadores[k];
    if (!j) return k;
    const apellido = j.nombre.split(" ").slice(-1)[0];
    return j.dorsal != null ? `${j.dorsal} ${apellido}` : apellido;
  };
  /* Contra la media de los OTROS de su línea (2.ª ronda: con él dentro, su desvío salía menor). */
  const contraOtros = (linea: typeof def, k: string) => media(linea.filter((j) => j.k !== k).map((j) => j.p[0]));
  if (r.que === "lineas") {
    const cand = [
      ...def.map((j) => ({ k: j.k, d: (j.p[0] - (contraOtros(def, j.k) ?? j.p[0])) * L, linea: "defensa" })),
      ...med.map((j) => ({ k: j.k, d: (j.p[0] - (contraOtros(med, j.k) ?? j.p[0])) * L, linea: "medios" })),
    ]
      /* Abre las líneas quien se aleja de la otra: el defensa que se hunde o el medio que salta. */
      .filter((c) => (c.linea === "defensa" ? c.d < 0 : c.d > 0) && Math.abs(c.d) >= MIN_DESVIO)
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
    const c = cand[0];
    if (!c) return null;
    return { claves: [c.k], texto: `${dors(c.k)} ${c.linea === "defensa" ? "se hunde" : "salta"} ${Math.round(Math.abs(c.d))} m ${c.linea === "defensa" ? "por detrás de su línea" : "por delante de su línea"}` };
  }
  if (r.que === "basculacion" && it.balon) {
    /* La línea defensiva rota a lo ancho: el hueco entre dos defensas seguidos de más de 15 m; abre la forma el del lado contrario al balón. */
    const orden = [...def].sort((a, b) => a.p[1] - b.p[1]);
    let peor: { k: string; d: number } | null = null;
    for (let i = 1; i < orden.length; i++) {
      const d = (orden[i].p[1] - orden[i - 1].p[1]) * A;
      if (d < 15 || (peor && d <= peor.d)) continue;
      const lejos = Math.abs(orden[i].p[1] - it.balon[1]) > Math.abs(orden[i - 1].p[1] - it.balon[1]) ? orden[i] : orden[i - 1];
      peor = { k: lejos.k, d };
    }
    if (!peor) return null;
    return { claves: [peor.k], texto: `${dors(peor.k)} no cierra hacia el balón: ${Math.round(peor.d)} m de hueco con su compañero de línea` };
  }
  if (r.que === "longitud") {
    /* Sin delanteros: que el punta se quede arriba es a propósito. */
    const orden = campo.filter((j) => doc.jugadores[j.k]?.puesto !== "Attacker").sort((a, b) => a.p[0] - b.p[0]);
    if (orden.length < 2) return null;
    const atras = orden[0];
    const delante = orden[orden.length - 1];
    if ((delante.p[0] - atras.p[0]) * L < UMBRAL.longitud) return null;
    return { claves: [delante.k, atras.k], texto: `${dors(delante.k)} (el más adelantado sin contar a los delanteros) y ${dors(atras.k)} (el último), a ${Math.round((delante.p[0] - atras.p[0]) * L)} m` };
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

/* ---------------------- contexto: disparador, riesgo asumido ---------------------- */

const tercioDe = (x: number) => (x < 33.3 ? "en nuestro campo" : x < 66.6 ? "en el centro del campo" : "en su campo");

/** Lo que la desencadena: nuestra pérdida en los 10 s previos (y dónde) o su posesión (y dónde iba el balón). */
export function disparador(doc: DocReplica, parte: number, desde: number, instante: (parte: number, n: number) => Instante): { clave: string; texto: string } {
  const P = doc.partes[String(parte)];
  if (!P) return { clave: "?", texto: "" };
  const fz = doc.fase[String(parte)] ?? "";
  const n1 = Math.max(0, Math.min(P.pasos - 1, Math.round((desde - P.ini) * doc.hz)));
  for (let n = n1; n > Math.max(0, n1 - 10 * doc.hz); n--) {
    if (nuestra(Number(fz[n - 1] ?? 0)) && !nuestra(Number(fz[n] ?? 0))) {
      const b = instante(parte, n).balon;
      const t = b ? tercioDe(b[0]) : "";
      return { clave: `perdida|${t}`, texto: `tras perder el balón ${t}` };
    }
  }
  const b = instante(parte, n1).balon;
  const t = b ? tercioDe(b[0]) : "";
  return { clave: `suya|${t}`, texto: `con balón del rival ${t}` };
}

/** «Riesgo asumido»: del 85′ en adelante y perdiendo (no es un error de comportamiento). */
export function riesgoAsumido(doc: DocReplica, parte: number, s: number) {
  if (s < 85 * 60) return false;
  let nos = 0;
  let ellos = 0;
  for (const e of doc.balon) {
    if (e[4] !== "Goal" || !(e[0] < parte || (e[0] === parte && e[1] < s))) continue;
    if (e[5] === 1) nos++;
    else ellos++;
  }
  return ellos > nos;
}

/* ------------- ventanas con la forma entera: la referencia del castigo (análisis) y el «bien hecho» (fútbol) ------------- */

export type Entera = { parte: number; desde: number; hasta: number; fase: number; lado: Rotura["lado"]; disparo: string; nivel: number; /** x del balón al empezar */ bx: number | null };

/**
 * Tramos de defensa organizada o tras perder, sin solaparse, de la duración `dur`,
 * en los que NINGUNA medida pasa del umbral, con lo que hizo el rival (mismo
 * castigo que las roturas). Sirven de control y de ejemplo bien resuelto.
 */
export function ventanasEnteras(doc: DocReplica, instante: (parte: number, n: number) => Instante, dur = 6): Entera[] {
  const out: Entera[] = [];
  const largo = Math.round(dur * doc.hz);
  for (const parte of [1, 2]) {
    const P = doc.partes[String(parte)];
    if (!P) continue;
    const fz = doc.fase[String(parte)] ?? "";
    let n = 0;
    while (n + largo < P.pasos) {
      const f = Number(fz[n] ?? 0);
      if (f !== 4 && f !== 5) {
        n++;
        continue;
      }
      let sana = true;
      for (let k = n; k <= n + largo && sana; k += doc.hz) {
        if (Number(fz[k] ?? 0) !== f) sana = false;
        const it = instante(parte, k);
        const F = it.forma;
        if (!F || (F.lineas ?? 0) > UMBRAL.lineas || (f === 4 && F.longitud > UMBRAL.longitud) || (!enBanda(it.balon) && (F.basculacion ?? 0) > UMBRAL.basculacion)) sana = false;
        if (sana && f === 5 && k - n >= 5 * doc.hz && (F?.detras ?? 10) < UMBRAL.detras) sana = false;
      }
      if (!sana) {
        n += doc.hz;
        continue;
      }
      const desde = P.ini + n / doc.hz;
      const b = instante(parte, n).balon;
      const c = castigoVentana(doc, parte, desde, desde + dur, instante);
      out.push({ parte, desde, hasta: desde + dur, fase: f, lado: b && b[1] > 62 ? "izquierda" : b && b[1] < 38 ? "derecha" : "centro", disparo: disparador(doc, parte, desde, instante).clave, nivel: c.nivel, bx: b ? b[0] : null });
      n += largo + 8 * doc.hz;
    }
  }
  return out;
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

/* ------------------------------ el partido entero, analizado ------------------------------ */

export type InfoRotura = { cas: Castigo; resp: Responsable | null; grav: number; riesgo: boolean; disp: { clave: string; texto: string }; /** x del balón al empezar */ bx: number | null };
export type Analisis = ReturnType<typeof analizaPartido>;

/** Todo lo de un partido de una vez (el actual y los anteriores, igual). */
export function analizaPartido(doc: DocReplica) {
  const prep = preparaReplica(doc);
  const rots = roturas(doc, prep.instante);
  const cas = castigos(doc, rots, prep.instante);
  const balonAl = (r: Rotura) => {
    const P = doc.partes[String(r.parte)];
    return P ? (prep.instante(r.parte, Math.max(0, Math.min(P.pasos - 1, Math.round((r.desde - P.ini) * doc.hz)))).balon?.[0] ?? null) : null;
  };
  const info = new Map<Rotura, InfoRotura>(
    rots.map((r) => [r, { cas: cas.get(r)!, resp: responsable(doc, r, prep.instante), grav: gravedad(r), riesgo: riesgoAsumido(doc, r.parte, r.desde), disp: disparador(doc, r.parte, r.desde, prep.instante), bx: balonAl(r) }]),
  );
  /* El control dura lo que la rotura mediana (entre 4 y 15 s). */
  const durs = rots.map((r) => r.hasta - r.desde).sort((a, b) => a - b);
  const dur = Math.max(4, Math.min(15, durs[Math.floor(durs.length / 2)] ?? 6));
  const enteras = ventanasEnteras(doc, prep.instante, dur);
  return { prep, rots, info, enteras, roto: tiempoRoto(doc, prep.instante), dur };
}

/** La clave de un patrón: qué se rompe, en qué fase, hacia qué lado iba el balón y qué la desencadena. */
export const clavePatron = (r: Rotura, i: InfoRotura) => `${r.que}|${r.fase}|${r.lado}|${i.disp.clave}`;

/**
 * ¿Cuesta caro romperla? Por jugada: con la forma rota (sin repetidas ni riesgo
 * asumido) y con la forma entera. Sólo las que EMPIEZAN fuera de nuestro último
 * tercio: el bloque está más junto justo cuando el rival ya está ahí, y compararlas
 * todas daba al revés (llegar al último tercio desde dentro es seguro).
 */
const FUERA = (bx: number | null) => bx != null && bx >= 33.3;
export function controlCastigo(a: Analisis) {
  const rotas = a.rots.filter((r) => !a.info.get(r)!.cas.repetida && !a.info.get(r)!.riesgo && FUERA(a.info.get(r)!.bx)).map((r) => a.info.get(r)!.cas.nivel);
  const ent = a.enteras.filter((e) => FUERA(e.bx)).map((e) => e.nivel);
  const cuenta = (xs: number[]) => ({ n: xs.length, ultimo: xs.filter((x) => x >= 2).length, remate: xs.filter((x) => x >= 4).length });
  return { rota: cuenta(rotas), entera: cuenta(ent) };
}

/* --------------------------------- el gol --------------------------------- */

/** Cada motivo, con el segundo (del corte del gol) en que pasa, si se sabe: la lista salta a él (16/12/2026, expertos). */
/**
 * Cada motivo, con el segundo (del corte del gol) en que pasa, si se sabe: la lista salta a él (16/12/2026, expertos).
 * `papel` (25/12/2026, goles a favor): lo que hizo en la jugada («recupera y da el pase»), en lugar de una nota
 * que sólo contaba toques.
 */
export type Nota = { k: string; nombre: string; /** El nombre corto, el mismo del relato (25/12/2026). */ corto?: string; nota: number; etiqueta: "clave" | "correcto" | "mejorable"; motivos: { t: string; d: number; s?: number }[]; papel?: string };
export type Explicacion = {
  notas: Nota[];
  /** `rotulo`: el nombre corto del hito para su botón («Recuperación de Cestero», «Gol de Aguado»), sin recortar el texto (25/12/2026). */
  frases: { t: number; texto: string; rotulo?: string }[];
  claves: { pase: EventoGol | null; remate: EventoGol | null; perdida: EventoGol | null };
  /** Los de campo por detrás del balón a los 5 s de nuestra pérdida (la cifra del relato); null sin pérdida nuestra. */
  detras5: number | null;
  /**
   * 25/12/2026 (los tres expertos: «Vigilancias 5» en la tarjeta y «0 vigilaban» en el relato del mismo gol):
   * UNA sola definición para la tarjeta, el relato y Rompe líneas: los de campo por detrás del balón en el
   * pase clave (el último pase del que marca antes del gol). `base`: los de campo con GPS.
   */
  detrasPase: { n: number; base: number } | null;
  /** El titular de una línea con la cifra clave («Gol de Aguado: recuperación de Cestero en campo rival, 2 pases y 9 s»). */
  titular: string;
  /** La jugada del que marca (a favor): pases y segundos desde el primer evento de la cadena. */
  cadena: { pases: number; segundos: number; desde: string } | null;
  /** Metros del remate a la portería (centro), si se sabe. */
  distRemate: number | null;
  /** Los nuestros en el área en el remate (a favor; la misma cuenta que la tarjeta del GPS). */
  enArea: number | null;
  /** «Qué repetir: …» (a favor) o «Qué corregir: …» (en contra), atada a una cifra; null si el dato no da para ella. */
  leccion: string | null;
};

/** «entra 2 de cada 100», la lectura del xG de un remate. */
export const entraDeCada100 = (xg: number) => {
  const n = Math.round(xg * 100);
  return n < 1 ? "entra menos de 1 de cada 100" : `entra ${n} de cada 100`;
};

const TIPO_ES: Record<string, string> = { Pass: "pase", TakeOn: "regate", Goal: "gol", PenaltyGoal: "gol de penalti", AttemptSaved: "remate parado", Miss: "remate fuera", Post: "al palo", Tackle: "entrada", Interception: "intercepción", BallRecovery: "recuperación", Clearance: "despeje", Foul: "falta", Aerial: "duelo aéreo", Dispossessed: "le roban", BallTouch: "toque", Corner: "córner", Save: "parada", Cross: "centro", FreeKick: "falta", ThrowIn: "saque de banda" };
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
  /* 25/12/2026: en propia puerta, el evento que cierra la jugada es OwnGoal (del equipo que la mete en su portería). */
  const esGol = (t: string) => t === "Goal" || t === "PenaltyGoal" || t === "OwnGoal" || t === "GolPropia";
  const propia = g.propia || ev.some((e) => (e[3] === "OwnGoal" || e[3] === "GolPropia") && Math.abs(e[0] - tGol) <= 3);
  const remate = [...ev].reverse().find((e) => esGol(e[3])) ?? null;
  const pases = ev.filter((e) => e[4] === ataca && e[3] === "Pass" && e[0] <= tGol);
  const pase = pases[pases.length - 1] ?? null;
  /* La pérdida: el último evento nuestro (en contra) o suyo (a favor) antes de la jugada del gol. */
  const delOtro = ev.filter((e) => e[4] !== ataca && e[0] <= tGol && e !== remate);
  const perdida = delOtro.length ? delOtro[delOtro.length - 1] : null;
  const frases: { t: number; texto: string; rotulo?: string }[] = [];
  const notas: Nota[] = [];
  /* 25/12/2026 (ronda 2, análisis): la distancia del remate, para el titular («desde 34 m: entra 2 de cada 100»). */
  const distRemate = remate && remate[1] != null && remate[2] != null && !propia ? Math.hypot(((g.aFavor ? 100 : 0) - remate[1]) * L, (50 - remate[2]) * A) : null;
  let enArea: number | null = null;
  let leccion: string | null = null;
  let detras5: number | null = null;
  let titular = `Gol ${g.aFavor ? "nuestro" : "en contra"} del ${g.minuto + 1}′`;
  let cadena: Explicacion["cadena"] = null;
  /* Por detrás del balón en el pase clave: la misma cuenta en la tarjeta, el relato y el titular. */
  const deCampoGps = Object.keys(pos).filter((k) => doc.jugadores[k]?.puesto !== "Goalkeeper");
  const detrasPase =
    pase && pase[1] != null
      ? (() => {
          const conPos = deCampoGps.filter((k) => en(k, pase[0]) != null);
          return { n: conPos.filter((k) => en(k, pase[0])![0] < pase[1]!).length, base: deCampoGps.length };
        })()
      : null;
  const apellidoAutor = (g.autor || "").split(" ").slice(-1)[0] || (g.aFavor ? "nuestro" : "el rival");
  /* En propia puerta el autor es del otro equipo: nunca «X marca» ni «Gol de X». */
  const golDe = propia ? `Gol en propia puerta de ${apellidoAutor}` : `Gol de ${apellidoAutor}`;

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
    const motivos = new Map<string, { t: string; d: number; s?: number }[]>(implicados.map((k) => [k, []]));
    const suma = (k: string, d: number, t: string, s?: number) => motivos.get(k)?.push({ t, d, s });
    const puesto = (k: string) => doc.jugadores[k]?.puesto ?? null;

    if (pase) {
      const bp: Punto = [pase[1]!, pase[2]!];
      const fin: Punto | null = pase[6] != null && pase[7] != null ? [pase[6], pase[7]] : remate ? [remate[1]!, remate[2]!] : null;
      for (const k of implicados) {
        const p = en(k, pase[0]);
        if (!p) continue;
        const delante = (p[0] - bp[0]) * L;
        if ((puesto(k) === "Defender" || puesto(k) === "Midfielder") && delante > 5) suma(k, -1, `por delante del balón en el pase clave (${m1(delante)})`, pase[0]);
        const pasador = en(k, Math.max(0, pase[0] - 2));
        if (pasador && dist(pasador, bp) <= 4) suma(k, 1, "presiona al pasador", pase[0] - 2);
      }
      if (fin) {
        const cerca = implicados
          .map((k) => ({ k, p: en(k, pase[0]) }))
          .filter((x): x is { k: string; p: Punto } => Boolean(x.p))
          .map((x) => ({ k: x.k, d: aSegmento(x.p, bp, fin, L, A) }))
          .sort((a, b) => a.d - b.d);
        for (const c of cerca) if (c.d <= 3) suma(c.k, 1, `cierra la línea de pase (${m1(c.d)})`, pase[0]);
        if (cerca[0] && cerca[0].d > 8) suma(cerca[0].k, -1, `el más cercano a la línea de pase, a ${m1(cerca[0].d)}`, pase[0]);
      }
      /* Habilita: el último, más de 3 m por detrás del resto de su línea, con el remate por detrás de esa línea. */
      const defs = implicados.map((k) => ({ k, p: en(k, pase[0]) })).filter((x): x is { k: string; p: Punto } => Boolean(x.p) && puesto(x.k) !== "Goalkeeper");
      if (defs.length >= 3 && remate) {
        const xs = defs.sort((a, b) => a.p[0] - b.p[0]);
        const ultimo = xs[0];
        const linea = (xs[1].p[0] + (xs[2]?.p[0] ?? xs[1].p[0])) / 2;
        if ((linea - ultimo.p[0]) * L > 3 && remate[1]! < linea) suma(ultimo.k, -1, `habilita: ${m1((linea - ultimo.p[0]) * L)} por detrás de su línea`, pase[0]);
      }
    }
    if (remate && !propia) {
      const br: Punto = [remate[1]!, remate[2]!];
      const cercanos = implicados
        .map((k) => ({ k, p: en(k, remate[0]) }))
        .filter((x): x is { k: string; p: Punto } => Boolean(x.p) && puesto(x.k) !== "Goalkeeper")
        .map((x) => ({ k: x.k, d: dist(x.p, br) }))
        .sort((a, b) => a.d - b.d);
      const c = cercanos[0];
      if (c) suma(c.k, c.d <= 3 ? 1 : c.d <= 6 ? 0 : -2, `el más cercano al rematador, a ${m1(c.d)}`, remate[0]);
    }
    if (perdida && perdida[4] === 1 && perdida[5]) {
      const k = perdida[5];
      const t0 = perdida[0];
      const b0: Punto = [perdida[1]!, perdida[2]!];
      const p0 = en(k, t0);
      const p3 = en(k, t0 + 3);
      const b3 = bEn(t0 + 3);
      if (motivos.has(k) && p0 && p3 && b3 && dist(p0, b0) - dist(p3, b3) < 5) suma(k, -1, "pierde el balón y no recorta 5 m en 3 s", t0);
      for (const j of implicados) {
        const p = en(j, t0);
        if (!p || p[0] <= b0[0]) continue;
        const vs = (g.vel[j] ?? []).slice(Math.round(t0 * hz), Math.round((t0 + 5) * hz)).filter((v): v is number => v != null);
        const vmax = vs.length ? Math.max(...vs) : null;
        if (vmax == null) continue;
        if (vmax < 21 /* umbral HSR de los preparadores desde el 29/12/2026; antes 19,8 */) suma(j, -1, `repliegue lento tras la pérdida (${Math.round(vmax)} km/h)`, t0);
        else if (vmax > 25) suma(j, 1, `repliegue a ${Math.round(vmax)} km/h`, t0);
      }
    }
    for (const k of implicados) {
      const ms = motivos.get(k) ?? [];
      const nota = Math.max(0, Math.min(10, 6 + ms.reduce((a, m) => a + m.d, 0)));
      notas.push({ k, nombre: nombre(k), corto: corto(k), nota, etiqueta: nota >= 7 ? "clave" : nota >= 6 ? "correcto" : "mejorable", motivos: ms });
    }
    notas.sort((a, b) => a.nota - b.nota);

    /* El relato, atado al tiempo de la réplica. */
    const primero = ev.find((e) => e[4] === 2 && e[0] >= desde) ?? ev.find((e) => e[4] === 2);
    /* 16/12/2026 (expertos): «goles esperados (xG)» la primera vez; la cifra de los 5 s con su base, la misma que la tarjeta. */
    frases.push({ t: 0, rotulo: `Minuto ${g.minuto + 1}`, texto: `Minuto ${g.minuto + 1}. ${propia ? `Gol en propia puerta de ${g.autor || "uno de los nuestros"}` : `Gol de ${g.autor || "el rival"}`}${!propia && g.xG != null ? `, con un remate de ${g.xG.toFixed(2).replace(".", ",")} goles esperados (xG)` : ""}.` });
    if (perdida && perdida[4] === 1 && perdida[5]) {
      const b = bEn(perdida[0] + 5);
      const deCampo = Object.keys(pos).filter((k) => puesto(k) !== "Goalkeeper");
      const detras = b ? deCampo.filter((k) => (en(k, perdida[0] + 5)?.[0] ?? 999) < b[0]).length : null;
      detras5 = detras;
      const base = deCampo.length >= 10 ? "de los 10 de campo" : `de los ${deCampo.length} de campo con GPS`;
      frases.push({ t: perdida[0], rotulo: `Pérdida de ${corto(perdida[5])}`, texto: `Empieza con una pérdida nuestra: ${tipoEs(perdida[3])} de ${corto(perdida[5])} ${zona(perdida[1]!, perdida[2]!)}.${detras != null ? ` A los cinco segundos, ${detras} ${base} estaban por detrás del balón${detras < 8 ? " (el analista pide 8 como mínimo)" : ""}.` : ""}` });
    } else if (primero) {
      frases.push({ t: primero[0], rotulo: "Así empieza", texto: `Empieza con un ${tipoEs(primero[3])} de ${primero[9] || "ellos"} ${zona(primero[1]!, primero[2]!)}.` });
    }
    if (pase) {
      /* 25/12/2026: la misma cifra que la tarjeta «Pase clave · por detrás del balón» (antes contaba otra cosa: los de atrás y del medio por delante). */
      frases.push({ t: pase[0], rotulo: "Pase clave", texto: `Pase clave de ${pase[9] || "ellos"} ${zona(pase[1]!, pase[2]!)}${detrasPase ? `: ${detrasPase.n} de ${detrasPase.base} de los nuestros por detrás del balón${detrasPase.n < 8 ? " (el analista pide 8)" : ""}` : ""}.` });
    }
    if (remate && propia) {
      frases.push({ t: remate[0], rotulo: "En propia puerta", texto: `${remate[9] || g.autor || "Uno de los nuestros"} la mete en su portería.` });
    } else if (remate) {
      const br: Punto = [remate[1]!, remate[2]!];
      const c = Object.keys(pos)
        .map((k) => ({ k, p: en(k, remate[0]) }))
        .filter((x): x is { k: string; p: Punto } => Boolean(x.p) && puesto(x.k) !== "Goalkeeper")
        .map((x) => ({ k: x.k, d: dist(x.p, br) }))
        .sort((a, b) => a.d - b.d)[0];
      frases.push({ t: remate[0], rotulo: "Remate", texto: `Remata ${remate[9] || g.autor || "el rival"}${c ? `, y el nuestro más cercano, ${corto(c.k)}, está a ${m1(c.d)}` : ""}.` });
    }
    const peor = notas.flatMap((n) => n.motivos.filter((m) => m.d < 0).map((m) => ({ ...m, k: n.k })));
    const tema = peor.some((m) => /repliegue|recorta/.test(m.t)) ? "la reacción tras perder: los cinco primeros segundos, dos al balón y el resto por detrás" : peor.some((m) => /línea de pase/.test(m.t)) ? "cerrar la línea de pase al hombre libre antes del último pase" : peor.some((m) => /rematador/.test(m.t)) ? "el marcaje dentro del área: llegar al rematador antes que el balón" : peor.some((m) => /delante del balón/.test(m.t)) ? "el repliegue por dentro, por detrás de la línea del balón" : "";
    if (tema) frases.push({ t: tGol + 0.5, rotulo: "Para entrenar", texto: `Para entrenar: ${tema}.` });
    /* 25/12/2026 (ronda 2, marketing): una sola línea «Qué corregir», atada a una cifra. */
    leccion = tema
      ? `Qué corregir: ${tema}.`
      : detras5 != null && detras5 < 8
        ? `Qué corregir: 8 por detrás del balón a los 5 s de perderla (hubo ${detras5}).`
        : detrasPase && detrasPase.n < 8
          ? `Qué corregir: en el pase clave, 8 por detrás del balón (hubo ${detrasPase.n}).`
          : null;
    /* El titular: de dónde nace y la cifra que se corrige. */
    const alto = (x: number) => zona(x, 50).split(",")[0];
    titular =
      perdida && perdida[4] === 1 && perdida[5] && detras5 != null
        ? `${golDe}: pérdida de ${corto(perdida[5])} ${alto(perdida[1]!)} y ${detras5} por detrás del balón a los 5 s`
        : detrasPase
          ? `${golDe}: en el pase clave, ${detrasPase.n} de ${detrasPase.base} por detrás del balón${detrasPase.n < 8 ? ` (faltan ${8 - detrasPase.n})` : ""}`
          : `${golDe} en el ${g.minuto + 1}′`;
  } else {
    /*
    | A FAVOR (25/12/2026, los tres expertos): el relato como en la charla —dónde
    | nace, quién la mueve, cuántos pases y segundos, quién define— sin repetir
    | la zona en cada frase; y cada protagonista con lo que hizo, sin nota (la
    | de antes era 6 + una por toque: no medía nada).
    | La cadena: los eventos nuestros seguidos hasta el gol (desde el último del rival).
    */
    const iGol = remate ? ev.indexOf(remate) : ev.length - 1;
    let i0 = iGol;
    while (i0 > 0 && ev[i0 - 1][4] === 1) i0--;
    let cad = ev.slice(i0, iGol + 1).filter((e) => e[4] === 1);
    if (cad.length < 2) cad = ev.filter((e) => e[4] === 1 && e[0] <= tGol).slice(-4);
    cad = cad.slice(-6);
    const quien = (e: EventoGol) => (e[5] ? corto(e[5]) : (e[9] || "").split(" ").slice(-1)[0] || "uno de los nuestros");
    const ultimoPase = [...cad].reverse().find((e) => e[3] === "Pass" && e !== remate) ?? null;
    const VERBO: Record<string, string> = { BallRecovery: "recupera", Interception: "intercepta", Tackle: "roba", Pass: "da el pase", TakeOn: "regatea", Cross: "centra", Goal: "marca", PenaltyGoal: "marca de penalti", BallTouch: "controla", Aerial: "gana el duelo aéreo", Corner: "saca el córner", FreeKick: "saca la falta", ThrowIn: "saca de banda", Clearance: "despeja", Save: "para" };
    const verbo = (e: EventoGol) => (e === ultimoPase ? "da el pase del gol" : (VERBO[e[3]] ?? tipoEs(e[3])));
    const NOMBRE_INICIO: Record<string, string> = { BallRecovery: "recuperación", Interception: "intercepción", Tackle: "robo", Corner: "córner", FreeKick: "falta", ThrowIn: "saque de banda", Pass: "pase", TakeOn: "regate" };
    /*
    | 25/12/2026 (ronda 2, fútbol: «una lista de acciones repetida en el titular, las pastillas,
    | “Quién la hizo” y el relato»): el relato, en DOS frases de charla —dónde se roba, pases y
    | segundos, y desde dónde se remata con cuántos quedan por detrás del balón—. El titular lleva
    | la distancia y el xG; «Quién la hizo», sólo quién hizo qué.
    */
    const primero = cad[0] ?? null;
    const pasesN = cad.filter((e) => e[3] === "Pass").length;
    const segs = primero && remate ? Math.max(0, Math.round(remate[0] - primero[0])) : null;
    if (remate) {
      enArea = deCampoGps.filter((k) => {
        const p = en(k, remate[0]);
        return p && p[0] * L >= doc.campo.largo - 16.5 && Math.abs(p[1] - 50) * A <= 20.16;
      }).length;
    }
    const autorCorto = remate ? quien(remate) : apellidoAutor;
    const desdeM = distRemate != null ? ` desde ${Math.round(distRemate)} m` : "";
    const xgTxt = g.xG != null && !propia ? ` (${entraDeCada100(g.xG)})` : "";
    const marca = propia ? golDe : `${apellidoAutor} marca`;
    if (primero && remate && primero !== remate) {
      const desde = `${NOMBRE_INICIO[primero[3]] ?? tipoEs(primero[3])} de ${quien(primero)}`;
      cadena = { pases: pasesN, segundos: segs ?? 0, desde };
      const zIni = primero[1] != null && primero[2] != null ? ` ${zona(primero[1], primero[2])}` : "";
      const final = ultimoPase && quien(ultimoPase) !== quien(primero) ? `, con el último pase de ${quien(ultimoPase)}` : "";
      const inicio = `${desde.charAt(0).toUpperCase()}${desde.slice(1)}`;
      frases.push({ t: primero[0], rotulo: inicio, texto: `${inicio}${zIni}: ${pasesN} ${pasesN === 1 ? "pase" : "pases"} y ${segs} s hasta el remate${final}.` });
      const altoIni = primero[1] != null ? zona(primero[1], 50).split(",")[0] : "";
      titular = `${marca}${desdeM}${xgTxt}: ${desde} ${altoIni}, ${pasesN} ${pasesN === 1 ? "pase" : "pases"} y ${segs} s`.replace(/\s+,/, ",");
      /* 25/12/2026 (ronda 2, marketing): «Qué repetir», atada a la cadena. */
      const robo = /^(BallRecovery|Interception|Tackle)$/.test(primero[3]);
      const abp = /^(Corner|FreeKick|ThrowIn)$/.test(primero[3]);
      leccion = robo
        ? `Qué repetir: robo ${altoIni} y remate en ${segs} s con ${pasesN} ${pasesN === 1 ? "pase" : "pases"}.`
        : abp
          ? `Qué repetir: ${tipoEs(primero[3])} y remate en ${segs} s.`
          : `Qué repetir: ${pasesN} ${pasesN === 1 ? "pase" : "pases"} y ${segs} s hasta el remate.`;
    } else {
      titular = `${marca}${desdeM}${xgTxt} en el ${g.minuto + 1}′`;
    }
    /* 27/12/2026 (los tres jueces: «falta el pase, que sí está en “Quién la hizo”»): el último pase, su propio hito para pararse ahí en la charla. */
    if (remate && ultimoPase && ultimoPase !== primero) {
      const zPase = ultimoPase[1] != null && ultimoPase[2] != null ? ` ${zona(ultimoPase[1], ultimoPase[2])}` : "";
      frases.push({ t: ultimoPase[0], rotulo: `Pase de ${quien(ultimoPase)}`, texto: `${quien(ultimoPase)} da el pase del gol${zPase}.` });
    }
    if (remate) {
      const area = enArea == null ? "" : enArea === 0 ? ", sin nadie de los nuestros en el área" : ` con ${enArea} de los nuestros en el área`;
      const atras = detrasPase ? `; cubriendo por si se perdía, ${detrasPase.n} de ${detrasPase.base} por detrás del balón` : "";
      frases.push(
        propia
          ? { t: remate[0], rotulo: golDe, texto: `${autorCorto} la mete en su portería${area}${atras}.` }
          : { t: remate[0], rotulo: `Gol de ${autorCorto}`, texto: `${autorCorto} remata${desdeM}${area}${atras}.` },
      );
    }
    /* Protagonistas: cada uno con lo que hizo, en el orden de la jugada; cada acción salta a su segundo. */
    const orden: string[] = [];
    const acciones = new Map<string, EventoGol[]>();
    for (const e of cad) {
      if (!e[5]) continue;
      if (!acciones.has(e[5])) orden.push(e[5]);
      acciones.set(e[5], [...(acciones.get(e[5]) ?? []), e]);
    }
    for (const k of orden) {
      const es = acciones.get(k)!;
      const verbos = [...new Set(es.map(verbo))];
      const papel = verbos.length > 1 ? `${verbos.slice(0, -1).join(", ")} y ${verbos[verbos.length - 1]}` : verbos[0];
      notas.push({
        k,
        nombre: nombre(k),
        corto: corto(k),
        nota: 6 + Math.min(3, es.length),
        etiqueta: "clave",
        papel,
        /* 25/12/2026 (ronda 2): sin la zona (ya va en el relato); cada acción, a su segundo. */
        motivos: es.length > 1 ? es.map((e) => ({ t: verbo(e), d: 0, s: e[0] })) : [{ t: "ver su acción", d: 0, s: es[0][0] }],
      });
    }
  }
  return { notas, frases: frases.sort((a, b) => a.t - b.t), claves: { pase, remate, perdida }, detras5, detrasPase, titular, cadena, distRemate, enArea, leccion };
}

/* ------------------- acciones por fase y en qué terminan (14/12/2026) ------------------- */

/*
| Petición del analista (14/12/2026): «un conteo de cantidad de acciones por fase
| del juego y en qué terminan». ACCIÓN = un tramo seguido de balón en juego en la
| misma fase, de 4 s o más (3 s las transiciones): la misma regla que las
| secuencias del Condicional (scripts/condicional/gps-partido.mjs, apartado 9).
| El final sale del propio documento, sin adivinar:
|   · remate o gol del equipo que tiene el balón (Opta) dentro del tramo (+1,5 s
|     si el balón no sigue en el mismo equipo);
|   · si la fase siguiente es del otro equipo, en juego: cambia de dueño;
|   · si sigue el mismo equipo en otra fase (p. ej. tras robar → ataque organizado): sigue;
|   · si se para (fase 0), quién reanuda (la fase de la reanudación) y con qué:
|     «FreeKick» (falta) o «Corner» de Opta alrededor de la parada; el fuera de
|     juego, por el «OffsidePass» del que atacaba.
| El balón parado que no es falta ni córner (banda, puerta…) no se distingue: Opta
| no lo marca en este documento, así que va como «se para y saca…».
*/
export type FinAccion = "gol" | "tiro" | "falta" | "corner" | "saca" | "sigue" | "fuera" | "faltaOtro" | "pierde" | "fin";
export const FINES_ACCION: FinAccion[] = ["gol", "tiro", "falta", "corner", "saca", "sigue", "fuera", "faltaOtro", "pierde", "fin"];
/** Desde el equipo que tiene el balón (con balón: nosotros; sin balón: el rival). */
export const NOMBRE_FIN_CON: Record<FinAccion, string> = {
  gol: "Gol",
  tiro: "Remate",
  falta: "Falta a favor",
  corner: "Córner a favor",
  saca: "Se para y sacamos",
  sigue: "Sigue nuestra, en otra fase",
  fuera: "Se para y saca el rival",
  faltaOtro: "Falta en contra o fuera de juego",
  pierde: "Pérdida en juego",
  fin: "Final de la parte",
};
export const NOMBRE_FIN_SIN: Record<FinAccion, string> = {
  gol: "Gol en contra",
  tiro: "Remate en contra",
  falta: "Falta en contra",
  corner: "Córner en contra",
  saca: "Se para y saca el rival",
  sigue: "Sigue suya, en otra fase",
  fuera: "Se para y sacamos",
  faltaOtro: "Falta a favor o fuera de juego suyo",
  pierde: "Robo en juego",
  fin: "Final de la parte",
};

export type Accion = {
  parte: number;
  desde: number;
  hasta: number;
  fase: number;
  fin: FinAccion;
  /** Remates (gol incluido) del que tiene el balón asignados a esta acción. */
  remates: number;
  /** Goles del que tiene el balón asignados a esta acción. */
  goles: number;
  /**
   * 27/12/2026 (fútbol y marketing: «balón parado a favor (19 de 30) no dice qué entra»):
   * en las de balón parado (fases 3 y 6), con qué se reanuda: córner o falta de Opta en la
   * parada que la precede; lo demás (banda, puerta, saque inicial), «otro», porque Opta no lo
   * marca en este documento.
   */
  saque?: "corner" | "falta" | "otro";
};
export const durMinAccion = (f: number) => (f === 2 || f === 5 ? 3 : 4);

/*
| 25/12/2026 (ronda 2, fútbol y análisis: «7 de 131 acaban en remate y la
| portada da 14 remates; sólo 2 goles nuestros en un 3-1»): TODO remate y todo
| gol va a una acción de su equipo, aunque el tramo sea más corto que el mínimo
| o caiga con el balón parado:
|   · el tramo (de cualquier largo) de su equipo que lo contiene, con el margen
|     de 1,5 s si lo que sigue es del otro;
|   · si no lo hay (balón parado, fase del otro), la última acción de su equipo
|     en esa parte; y si no hubo ninguna antes, la primera después.
| El tramo corto entra en la cuenta sólo si lleva remate o gol. Cada acción
| guarda cuántos remates y goles lleva, para escribir la base («7 acciones con
| remate · 14 remates»). El gol en propia puerta (tipo OwnGoal/GolPropia,
| como en gps-partido.mjs) cuenta para el otro equipo.
*/
const REMATES_OPTA = new Set(["AttemptSaved", "Miss", "Post", "SavedShot", "Goal", "PenaltyGoal", "OwnGoal"]);

/** Las acciones del partido, en orden, con su final. */
export function accionesPorFase(doc: DocReplica): Accion[] {
  const out: Accion[] = [];
  for (const parte of [1, 2]) {
    const P = doc.partes[String(parte)];
    if (!P) continue;
    const fz = doc.fase[String(parte)] ?? "";
    const evs = doc.balon.filter((e) => e[0] === parte);
    const N = Math.min(P.pasos, fz.length);

    /* 1) Todos los tramos seguidos de una fase, sin mínimo. */
    type Tramo = { k: number; e: number; f: number; desde: number; hasta: number; dueno: 1 | 2; sig: number; mismoSig: boolean; tope: number; remates: number; goles: number };
    const tramos: Tramo[] = [];
    let k = 0;
    while (k < N) {
      const f = Number(fz[k] ?? 0);
      let e = k;
      while (e + 1 < N && Number(fz[e + 1] ?? 0) === f) e++;
      if (f) {
        const desde = P.ini + k / doc.hz;
        const hasta = P.ini + (e + 1) / doc.hz;
        const dueno: 1 | 2 = f <= 3 ? 1 : 2;
        const sig = e + 1 < N ? Number(fz[e + 1] ?? 0) : -1;
        const mismoSig = sig > 0 && (sig <= 3) === (dueno === 1);
        tramos.push({ k, e, f, desde, hasta, dueno, sig, mismoSig, tope: hasta + (mismoSig ? 0 : 1.5), remates: 0, goles: 0 });
      }
      k = e + 1;
    }

    /* 2) Cada remate y cada gol, a un solo tramo de su equipo. */
    for (const x of evs) {
      if (!REMATES_OPTA.has(x[4])) continue;
      const gol = x[4] === "Goal" || x[4] === "PenaltyGoal" || x[4] === "OwnGoal";
      const propia = x[4] === "OwnGoal" || x[4] === "GolPropia"; /* sólo por tipo: las x del balón son del campo, no del equipo (x < 50 no es propia) */
      const equipo = (propia ? (x[5] === 1 ? 2 : 1) : x[5]) as 1 | 2;
      const s = x[1];
      const suyos = tramos.filter((t) => t.dueno === equipo);
      const t =
        suyos.find((t) => s >= t.desde && s <= t.tope) ??
        [...suyos].reverse().find((t) => t.desde <= s) ??
        suyos.find((t) => t.desde > s);
      if (!t) continue;
      t.remates++;
      if (gol) t.goles++;
    }

    /* 3) Las acciones: las de su mínimo y las cortas con remate o gol. */
    for (const t of tramos) {
      if ((t.hasta - t.desde) < durMinAccion(t.f) && !t.remates) continue;
      const { e, dueno, sig, mismoSig, desde, hasta, tope } = t;
      const suyos = evs.filter((x) => x[1] >= desde && x[1] <= tope && x[5] === dueno);
      let fin: FinAccion;
      if (t.goles) fin = "gol";
      else if (t.remates) fin = "tiro";
      else if (sig < 0) fin = "fin";
      else if (sig > 0) fin = mismoSig ? "sigue" : "pierde";
      else {
        let n2 = e + 1;
        while (n2 < N && !Number(fz[n2] ?? 0)) n2++;
        if (n2 >= N) fin = "fin";
        else {
          const s2 = P.ini + n2 / doc.hz;
          const mismo = (Number(fz[n2]) <= 3) === (dueno === 1);
          const parada = evs.filter((x) => x[1] >= hasta - 1 && x[1] <= s2 + 2);
          const falta = parada.some((x) => x[4] === "FreeKick");
          const corner = parada.some((x) => x[4] === "Corner");
          const offside = suyos.some((x) => x[4] === "OffsidePass");
          fin = mismo ? (falta ? "falta" : corner ? "corner" : "saca") : falta || offside ? "faltaOtro" : "fuera";
        }
      }
      let saque: Accion["saque"];
      if (t.f === 3 || t.f === 6) {
        /* La parada que la precede: desde el último instante en juego hasta 2 s después de arrancar. */
        let n0 = t.k - 1;
        while (n0 >= 0 && !Number(fz[n0] ?? 0)) n0--;
        const ini = P.ini + (n0 + 1) / doc.hz - 1;
        const antes = evs.filter((x) => x[1] >= ini && x[1] <= desde + 2);
        saque = antes.some((x) => x[4] === "Corner") ? "corner" : antes.some((x) => x[4] === "FreeKick") ? "falta" : "otro";
      }
      out.push({ parte, desde, hasta, fase: t.f, fin, remates: t.remates, goles: t.goles, ...(saque ? { saque } : {}) });
    }
  }
  return out;
}

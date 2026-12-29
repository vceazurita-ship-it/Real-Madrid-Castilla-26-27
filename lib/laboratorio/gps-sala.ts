/*
| EL GPS EN LA SALA DE TELE (15/12/2026, con los expertos de fútbol, análisis
| y vídeo). Una sola manera de limpiar la señal y unos mismos umbrales para
| Ruptura, Gol explicado y Réplica:
| - Velocidad: fuera nulos y lo que pase de 36 km/h; mediana de 3 y media de 3
|   (si sale de posiciones, a 2 s y mediana de 5, y se rotula «estimada»).
| - Alta intensidad ≥ 21 km/h; sprint ≥ 24 km/h (los umbrales de los preparadores
|   desde el 29/12/2026, como el Condicional; antes 19,8 y 25,2).
| - Distancias: el GPS va a ±4 m, así que ningún umbral por debajo de 5 m (3 m
|   sólo en el remate) y todo redondeado al metro.
| - Del rival sólo hay dónde toca el balón (Opta): la distancia al poseedor
|   cuando toca, nunca al par ni su velocidad.
| Lo que no tiene dato no se pinta (nada de «0 km/h» que parezca medido).
*/

import { balonEn, decodifica, type DocGoles, type DocReplica, type EventoGol, type Explicacion, type Gol, type Punto } from "@/lib/laboratorio/replica";

export const ALTA = 21;
export const SPRINT = 24;
const TOPE = 36;

/** La escala de velocidad, la misma en las tres pantallas. */
export const ESCALA_VEL = [
  { hasta: 7, color: "#8A94A3", nombre: "andando" },
  { hasta: ALTA, color: "#4F8FE8", nombre: "trote" },
  { hasta: SPRINT, color: "#F2A93B", nombre: "alta intensidad" },
  { hasta: Infinity, color: "#E5484D", nombre: "sprint" },
] as const;
export const colorVel = (v: number | null) => (v == null ? "#8A94A3" : ESCALA_VEL.find((z) => v < z.hasta)!.color);

const mediana = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const ventana = (xs: (number | null)[], i: number, r: number) => {
  const out: number[] = [];
  for (let k = i - r; k <= i + r; k++) {
    const v = xs[k];
    if (v != null) out.push(v);
  }
  return out;
};

/** Velocidad dada por el GPS (km/h), limpia: fuera nulos y picos imposibles, mediana de 3 y media de 3. */
export function limpiaVel(vs: (number | null)[]): (number | null)[] {
  const a = vs.map((v) => (v == null || !Number.isFinite(v) || v < 0 || v > TOPE ? null : v));
  const b = a.map((v, i) => (v == null ? null : mediana(ventana(a, i, 1))));
  return b.map((v, i) => {
    if (v == null) return null;
    const w = ventana(b, i, 1);
    return w.reduce((x, y) => x + y, 0) / w.length;
  });
}

/** Velocidad estimada de posiciones (0-100) a `hz`: desplazamiento en 2 s, mediana de 5. Más ruidosa: se rotula «≈». */
export function velDePosiciones(ps: (Punto | null)[], hz: number, campo: { largo: number; ancho: number }): (number | null)[] {
  const L = campo.largo / 100;
  const A = campo.ancho / 100;
  const h = Math.max(1, Math.round(hz));
  const crudo = ps.map((_, n) => {
    const a = ps[n - h];
    const b = ps[n + h];
    if (!a || !b) return null;
    const v = (Math.hypot((b[0] - a[0]) * L, (b[1] - a[1]) * A) / ((2 * h) / hz)) * 3.6;
    return v > TOPE ? null : v;
  });
  return crudo.map((v, i) => (v == null ? null : mediana(ventana(crudo, i, 2))));
}

/** Metros por encima de un umbral entre dos muestras (integrando v·dt). */
export function metrosPorEncima(vs: (number | null)[], hz: number, a: number, b: number, umbral = ALTA) {
  let m = 0;
  let validas = 0;
  for (let n = Math.max(0, a); n <= Math.min(vs.length - 1, b); n++) {
    const v = vs[n];
    if (v == null) continue;
    validas++;
    if (v >= umbral) m += v / 3.6 / hz;
  }
  return validas >= (b - a + 1) * 0.8 ? m : null;
}

/** La primera muestra desde `a` en que pasa del umbral y lo aguanta 1 s (y, si se pide, hacia atrás). */
export function primeraPorEncima(vs: (number | null)[], hz: number, a: number, b: number, umbral = ALTA, sentido?: (n: number) => boolean) {
  const h = Math.max(1, Math.round(hz));
  for (let n = Math.max(0, a); n <= Math.min(vs.length - 1, b); n++) {
    let ok = true;
    for (let k = n; k < n + h; k++) if (vs[k] == null || vs[k]! < umbral) ok = false;
    if (ok && (!sentido || sentido(n))) return n;
  }
  return null;
}

/** Pico de una serie entre dos muestras. */
export function pico(vs: (number | null)[], a: number, b: number) {
  let mejor: { v: number; n: number } | null = null;
  for (let n = Math.max(0, a); n <= Math.min(vs.length - 1, b); n++) {
    const v = vs[n];
    if (v != null && (!mejor || v > mejor.v)) mejor = { v, n };
  }
  return mejor;
}

/** Un rótulo de dato sobre el vídeo (dorsal + apellido + cifra), en el segundo justo. */
export type MomentoTV = {
  t: number;
  dur: number;
  dorsal?: string;
  nombre?: string;
  cifra: string;
  unidad?: string;
  nota?: string;
  acento?: string;
};

/** Los rótulos en cola: entran 0,4 s antes, nunca dos a la vez, con 1,2 s limpios entre uno y otro. */
export function enCola(ms: MomentoTV[]): MomentoTV[] {
  const out: MomentoTV[] = [];
  for (const m of [...ms].sort((a, b) => a.t - b.t)) {
    const ini = m.t - 0.4;
    const prev = out[out.length - 1];
    if (prev && ini < prev.t - 0.4 + prev.dur + 1.2) continue;
    out.push(m);
  }
  return out;
}
export const rotuloEn = (ms: MomentoTV[], t: number) => ms.find((m) => t >= m.t - 0.4 && t < m.t - 0.4 + m.dur) ?? null;

/** `clave`: para buscarla sin depender del rótulo; `info`: la definición larga, que va al ⓘ (25/12/2026). */
export type CifraSala = { etiqueta: string; valor: string; nota?: string; sentido?: string; clave?: string; info?: string; num?: number };

/* ================================ GOL EXPLICADO ================================ */

export type LecturaGol = {
  cifras: CifraSala[];
  momentos: MomentoTV[];
  /** Velocidad limpia de cada uno (km/h por muestra). */
  vel: Record<string, (number | null)[]>;
  /** Tras la pérdida, cada uno de los que estaban por delante del balón: segundos hasta correr hacia atrás (null = no corre). */
  reaccion: Map<string, number | null>;
  tPerdida: number | null;
  /** El nuestro más cercano al que remata (en contra). */
  marca: { k: string; d: number } | null;
};

/** La base de «por detrás del balón»: los 10 de campo, como en la Réplica; si alguno no lleva GPS, se dice. */
export const baseCampo = (n: number) => (n >= 10 ? "de los 10 de campo" : `de los ${n} de campo con GPS (${10 - n} sin GPS)`);

export function lecturaGol(doc: DocGoles, g: Gol, ex: Explicacion): LecturaGol {
  const hz = doc.hz;
  const L = doc.campo.largo / 100;
  const A = doc.campo.ancho / 100;
  const pos = Object.fromEntries(Object.entries(g.pos).map(([k, t]) => [k, decodifica(t)]));
  const vel = Object.fromEntries(Object.keys(pos).map((k) => [k, limpiaVel(g.vel[k] ?? [])]));
  const paso = (t: number) => Math.max(0, Math.min(g.pasos - 1, Math.round(t * hz)));
  const en = (k: string, t: number): Punto | null => pos[k]?.[paso(t)] ?? null;
  const dist = (a: Punto, b: Punto) => Math.hypot((a[0] - b[0]) * L, (a[1] - b[1]) * A);
  const J = (k: string) => doc.jugadores[k];
  const apellido = (k: string) => (J(k)?.nombre ?? k).split(" ").slice(-1)[0];
  const dorsal = (k: string) => String(J(k)?.dorsal ?? "");
  const deCampo = Object.keys(pos).filter((k) => J(k)?.puesto !== "Goalkeeper");
  const { pase, remate, perdida } = ex.claves;
  const cifras: CifraSala[] = [];
  const momentos: MomentoTV[] = [];
  const reaccion = new Map<string, number | null>();
  let tPerdida: number | null = null;
  let marca: LecturaGol["marca"] = null;
  /* 25/12/2026: por detrás del balón en el pase clave sale de explicaGol (una sola cuenta para tarjeta, relato y titular). */
  const porDetras = (e: EventoGol | null) => (e && ex.detrasPase ? ex.detrasPase.n : null);

  if (!g.aFavor) {
    /* Reacción tras la pérdida (nuestra): de los que estaban por delante del balón, cuánto tardan en correr hacia atrás. */
    /* Sólo si la pérdida es de esta jugada (12 s o menos antes del gol). */
    if (perdida && perdida[4] === 1 && perdida[1] != null && g.segundo - g.ini - perdida[0] <= 12) {
      const t0 = perdida[0];
      tPerdida = t0;
      const bx = perdida[1]!;
      const a = paso(t0);
      for (const k of deCampo) {
        const p = en(k, t0);
        if (!p || p[0] <= bx) continue;
        /* Sin velocidad en esos 8 s no se cuenta ni se pinta (nada de «no corre» sin dato). */
        if (!vel[k]?.slice(a, a + Math.round(8 * hz)).some((v) => v != null)) continue;
        const sr = pos[k];
        const atras = (n: number) => {
          const p1 = sr[n + Math.round(hz / 2)];
          const p0 = sr[n];
          return Boolean(p0 && p1 && p1[0] < p0[0]);
        };
        const n = primeraPorEncima(vel[k], hz, a, a + Math.round(8 * hz), ALTA, atras);
        reaccion.set(k, n == null ? null : (n - a) / hz);
      }
      const total = reaccion.size;
      if (total) {
        const rapidos = [...reaccion.values()].filter((s) => s != null && s <= 2).length;
        /* 16/12/2026 (expertos): cada cifra dice su momento y su base. */
        cifras.push({ etiqueta: "Al perder · corren hacia atrás", valor: `${rapidos} de ${total}`, nota: `de los ${total} que estaban por delante del balón, a más de ${ALTA} km/h en 2 s` });
        momentos.push({ t: t0, dur: 4, cifra: `${rapidos} de ${total}`, nombre: "Pérdida", nota: "corren hacia atrás en 2 s", acento: rapidos * 2 >= total ? "#2FBF71" : "#E5484D" });
      }
    }
    /* 16/12/2026 (expertos): la misma cifra que el relato («a los cinco segundos…»), con su base. */
    if (perdida && perdida[4] === 1 && perdida[1] != null && ex.detras5 != null) {
      const n5 = ex.detras5;
      cifras.push({ etiqueta: "5 s tras perder · por detrás del balón", valor: `${n5} de ${deCampo.length}`, nota: `${baseCampo(deCampo.length)} · mínimo 8, criterio del analista${n5 < 8 ? ` (faltan ${8 - n5})` : ""}` });
    }
    if (pase) {
      const n = porDetras(pase);
      if (n != null) {
        /* Objetivo del analista (15/12/2026): 8 como mínimo por detrás del balón (el mismo umbral que la Réplica). */
        cifras.push({ etiqueta: "Pase clave · por detrás del balón", valor: `${n} de ${ex.detrasPase!.base}`, nota: `${baseCampo(ex.detrasPase!.base)} · mínimo 8, criterio del analista${n < 8 ? ` (faltan ${8 - n})` : ""}` });
        momentos.push({ t: pase[0], dur: 3.5, cifra: `${n} de ${ex.detrasPase!.base}`, nombre: "Pase clave", nota: `por detrás del balón · mínimo 8`, acento: n >= 8 ? "#2FBF71" : "#E5484D" });
      }
      /* La línea en el pase clave: el hueco mayor entre defensores vecinos. */
      const defs = deCampo
        .filter((k) => J(k)?.puesto === "Defender")
        .map((k) => ({ k, p: en(k, pase[0]) }))
        .filter((x): x is { k: string; p: Punto } => Boolean(x.p))
        .sort((x, y) => x.p[1] - y.p[1]);
      let hueco: { a: string; b: string; d: number } | null = null;
      for (let i = 1; i < defs.length; i++) {
        const d = dist(defs[i - 1].p, defs[i].p);
        if (!hueco || d > hueco.d) hueco = { a: defs[i - 1].k, b: defs[i].k, d };
      }
      /* 16/12/2026 (expertos): sin el «más de 12», que no tenía fuente. */
      if (hueco && defs.length >= 3) cifras.push({ etiqueta: "Pase clave · hueco en la línea", valor: `${Math.round(hueco.d)} m`, nota: `entre ${apellido(hueco.a)} y ${apellido(hueco.b)}, el mayor entre ${defs.length} defensas con GPS` });
    }
    if (remate && remate[1] != null && remate[2] != null) {
      const br: Punto = [remate[1], remate[2]];
      const c = deCampo
        .map((k) => ({ k, p: en(k, remate[0]) }))
        .filter((x): x is { k: string; p: Punto } => Boolean(x.p))
        .map((x) => ({ k: x.k, d: dist(x.p, br) }))
        .sort((x, y) => x.d - y.d)[0];
      if (c) {
        marca = c;
        const v = vel[c.k]?.[paso(remate[0])] ?? null;
        const tarde = c.d > 3;
        cifras.push({ etiqueta: "Remate · el nuestro más cerca", valor: `${Math.round(c.d)} m`, nota: `${apellido(c.k)}${v != null ? ` · llega a ${Math.round(v)} km/h` : ""}` });
        momentos.push({ t: remate[0], dur: 4, dorsal: dorsal(c.k), nombre: apellido(c.k), cifra: `a ${Math.round(c.d)} m`, unidad: "del que remata", nota: v != null ? `${Math.round(v)} km/h${tarde ? " · tarde" : ""}` : undefined, acento: tarde ? "#E5484D" : "#2FBF71" });
      }
    }
  } else if (remate) {
    /* A favor: cuántos pisan el área en el remate y quién llega lanzado. */
    const t = remate[0];
    const enArea = deCampo.filter((k) => {
      const p = en(k, t);
      return p && p[0] * L >= doc.campo.largo - 16.5 && Math.abs(p[1] - 50) * A <= 20.16;
    });
    /* 25/12/2026 (ronda 2, los tres jueces: «En el área al rematar: 0» no lleva a nada): con nadie en el área, la tarjeta dice quién remata y desde dónde. */
    const quienRemata = remate[5] && J(remate[5]) ? apellido(remate[5]) : (remate[9] || "").split(" ").slice(-1)[0];
    const desde = ex.distRemate != null ? `${Math.round(ex.distRemate)} m` : null;
    if (enArea.length) cifras.push({ etiqueta: "En el área al rematar", valor: String(enArea.length), nota: enArea.map(apellido).join(", ") || undefined });
    else if (desde) cifras.push({ etiqueta: "Remate desde", valor: desde, nota: `${quienRemata ? `${quienRemata}, ` : ""}sin nadie de los nuestros en el área` });
    let lanzado: { k: string; v: number } | null = null;
    for (const k of deCampo) {
      const pk = pico(vel[k], paso(t - 3), paso(t));
      if (pk && pk.v >= SPRINT && (!lanzado || pk.v > lanzado.v)) lanzado = { k, v: pk.v };
    }
    if (lanzado) {
      cifras.push({ etiqueta: "Llega lanzado", valor: `${Math.round(lanzado.v)} km/h`, nota: apellido(lanzado.k) });
      momentos.push({ t: t - 1, dur: 3.5, dorsal: dorsal(lanzado.k), nombre: apellido(lanzado.k), cifra: `${Math.round(lanzado.v)}`, unidad: "km/h", nota: "llega lanzado al área", acento: "#E5484D" });
    }
    /* 25/12/2026 (expertos): antes «Vigilancias 5» frente a «0 vigilaban» del relato; ahora la misma cifra y el mismo momento. */
    if (pase) {
      const n = porDetras(pase);
      if (n != null && ex.detrasPase) cifras.push({ etiqueta: "Cubriendo por si se pierde", valor: `${n} de ${ex.detrasPase.base}`, nota: `${ex.detrasPase.base >= 10 ? "jugadores de campo" : baseCampo(ex.detrasPase.base)}, por detrás del balón en el último pase` });
    }
    if (enArea.length) momentos.push({ t, dur: 3.5, cifra: String(enArea.length), nombre: "En el área", nota: enArea.map(apellido).join(" · ") });
    else if (desde) momentos.push({ t, dur: 3.5, cifra: desde, nombre: "Remate", nota: "sin nadie de los nuestros en el área" });
  }
  return { cifras: cifras.slice(0, 5), momentos: enCola(momentos), vel, reaccion, tPerdida, marca };
}

/* ================================== RUPTURA ================================== */

export type LecturaRuptura = {
  /** Velocidad estimada del que rompe, por muestra de la parte. */
  vel: (number | null)[];
  cifras: CifraSala[];
  momentos: MomentoTV[];
  /** Los compañeros que le acompañan (claves). */
  acompanan: string[];
};

/** Ruptura (sólo las nuestras): arranque frente al pase, carrera, quién acompaña y vigilancias. */
export function lecturaRuptura(
  doc: DocReplica,
  pos: Record<string, Record<string, (Punto | null)[]>>,
  clave: string,
  jug: { parte: number; t0: number; tSuyo: number; tFin: number; trayecto: { t: number; x: number; y: number }[] },
): LecturaRuptura {
  /* El trayecto del balón de Ruptura va con `t` (segundo de partido). */
  const j = { ...jug, trayecto: jug.trayecto.map((p) => ({ s: p.t, x: p.x, y: p.y })) };
  const P = doc.partes[String(j.parte)];
  const hz = doc.hz;
  const L = doc.campo.largo / 100;
  const A = doc.campo.ancho / 100;
  const serie = (k: string) => pos[k]?.[String(j.parte)] ?? [];
  const paso = (t: number) => Math.max(0, Math.min(P.pasos - 1, Math.round((t - P.ini) * hz)));
  const tDe = (n: number) => P.ini + n / hz;
  const J = (k: string) => doc.jugadores[k];
  const apellido = (k: string) => (J(k)?.nombre ?? k).split(" ").slice(-1)[0];
  const dorsal = String(J(clave)?.dorsal ?? "");
  const vel = velDePosiciones(serie(clave), hz, doc.campo);
  const cifras: CifraSala[] = [];
  const momentos: MomentoTV[] = [];
  const a = paso(j.t0 - 4);
  const b = paso(j.tSuyo);

  /* Arranque frente al pase (el pase que le llega es j.t0). */
  /* Si ya venía corriendo al abrir la ventana, no hay arranque que medir. */
  const arr = primeraPorEncima(vel, hz, a, b, ALTA);
  const yaCorria = arr != null && arr === a && (vel[a - 1] ?? 0) >= ALTA;
  if (arr != null && !yaCorria) {
    const dif = j.t0 - tDe(arr);
    const juicio = dif < 0 ? "tarde" : dif > 1 ? "se adelanta" : "a tiempo";
    cifras.push({ etiqueta: "Arranque", valor: dif >= 0 ? `${dif.toFixed(1).replace(".", ",")} s antes` : `${(-dif).toFixed(1).replace(".", ",")} s después`, nota: `del pase · ${juicio}` });
    momentos.push({ t: j.t0, dur: 3.5, dorsal, nombre: apellido(clave), cifra: juicio.toUpperCase(), nota: `arranca ${dif >= 0 ? `${dif.toFixed(1).replace(".", ",")} s antes` : `${(-dif).toFixed(1).replace(".", ",")} s después`} del pase`, acento: juicio === "a tiempo" ? "#2FBF71" : "#F2A93B" });
  }
  /* Carrera: metros a alta intensidad y punta. */
  const m = metrosPorEncima(vel, hz, a, b);
  const pk = pico(vel, a, b);
  if (pk) {
    cifras.push({ etiqueta: "Carrera", valor: `≈ ${Math.round(pk.v)} km/h`, nota: `${m != null ? `${Math.round(m)} m a alta intensidad` : "punta"}${pk.v >= SPRINT ? " · sprint" : ""}` });
    momentos.push({ t: tDe(pk.n), dur: 3, dorsal, nombre: apellido(clave), cifra: `${Math.round(pk.v)}`, unidad: "km/h", nota: pk.v >= SPRINT ? "sprint · estimado por GPS" : "punta · estimado por GPS", acento: pk.v >= SPRINT ? "#E5484D" : "#F2A93B" });
  }
  /* Le acompañan: compañeros que pasan la línea del balón por encima de ALTA (21 km/h) en los 5 s después de recibir. */
  const acompanan: string[] = [];
  let conDato = 0;
  const bal = balonEn(j.trayecto, j.tSuyo);
  const h = Math.max(1, Math.round(hz)) + 2;
  for (const k of Object.keys(pos)) {
    if (k === clave || J(k)?.puesto === "Goalkeeper") continue;
    const sr = serie(k);
    const n0 = paso(j.t0);
    const n1 = paso(j.t0 + 5);
    /* Sólo el tramo que hace falta (antes se calculaba la parte entera de cada compañero). */
    const desde = Math.max(0, n0 - 2 * h);
    const vTramo = velDePosiciones(sr.slice(desde, n1 + 2 * h + 1), hz, doc.campo);
    const vk = (n: number) => vTramo[n - desde] ?? null;
    if (!vTramo.some((v) => v != null)) continue;
    conDato++;
    let ok = false;
    for (let n = n0; n <= n1 && !ok; n++) {
      const p = sr[n];
      const bx = balonEn(j.trayecto, tDe(n))?.[0] ?? bal?.[0];
      const v = vk(n);
      if (p && bx != null && p[0] >= bx - 2 && v != null && v >= ALTA) ok = true;
    }
    if (ok) acompanan.push(k);
  }
  if (conDato) {
    cifras.push({ etiqueta: "Le acompañan", valor: String(acompanan.length), nota: acompanan.length ? acompanan.map(apellido).join(", ") : "llega solo" });
    momentos.push({ t: j.t0 + 2.5, dur: 3.5, cifra: String(acompanan.length), nombre: "Le acompañan", nota: acompanan.length ? acompanan.map(apellido).join(" · ") : "llega solo" });
  }
  /* Vigilancias al pase: cuántos por detrás del balón y los centrales. */
  const bx = balonEn(j.trayecto, j.t0)?.[0];
  if (bx != null) {
    const n0 = paso(j.t0);
    /* 25/12/2026 (expertos: «Vigilancias 10» contaba a todos los de campo): la misma definición que Gol explicado —los de campo por detrás del balón en el pase— y con su base. */
    const conPos = Object.keys(pos).filter((k) => J(k)?.puesto !== "Goalkeeper" && serie(k)[n0] != null);
    const detras = conPos.filter((k) => serie(k)[n0]![0] < bx);
    const cen = Object.keys(pos)
      .filter((k) => J(k)?.puesto === "Defender")
      .map((k) => serie(k)[n0])
      .filter((p): p is Punto => Boolean(p))
      .sort((p, q) => Math.abs(p[1] - 50) - Math.abs(q[1] - 50))
      .slice(0, 2);
    const dc = cen.length === 2 ? Math.hypot((cen[0][0] - cen[1][0]) * L, (cen[0][1] - cen[1][1]) * A) : null;
    cifras.push({ etiqueta: "Por detrás del balón", valor: `${detras.length} de ${conPos.length}`, nota: `en el pase que le llega${dc != null ? ` · centrales a ${Math.round(dc)} m` : ""}${detras.length < 3 ? " · pocos para la pérdida" : ""}` });
  }
  return { vel, cifras, momentos: enCola(momentos), acompanan };
}

/* =================================== RÉPLICA =================================== */

export type LecturaReplica = {
  cifras: CifraSala[];
  /** Por jugador, mediana de segundos en correr hacia atrás tras perder (estando por delante del balón). */
  lentos: { k: string; s: number; n: number }[];
  /** Velocidad estimada por jugador y parte. */
  vel: Record<string, Record<string, (number | null)[]>>;
};

/** La Réplica, con el GPS del partido entero: altura del bloque, repliegue y presión tras perder, y hueco entre centrales. */
export function lecturaReplica(doc: DocReplica, pos: Record<string, Record<string, (Punto | null)[]>>, balon: Record<string, { s: number; x: number; y: number }[]>, /** Sin velocidades ni «quién tarda»: para la referencia de los partidos anteriores (25/12/2026). */ ligera = false): LecturaReplica {
  const hz = doc.hz;
  const L = doc.campo.largo / 100;
  const A = doc.campo.ancho / 100;
  const J = (k: string) => doc.jugadores[k];
  const deCampo = Object.keys(pos).filter((k) => J(k)?.puesto !== "Goalkeeper");
  const vel: LecturaReplica["vel"] = {};
  if (!ligera)
    for (const k of Object.keys(pos)) {
      vel[k] = {};
      for (const p of Object.keys(pos[k])) vel[k][p] = velDePosiciones(pos[k][p], hz, doc.campo);
    }
  const alturas: Record<number, number[]> = { 4: [], 5: [] };
  let mitad = 0;
  let huecoCentrales = 0;
  const repliegues: number[] = [];
  let yaColocados = 0;
  let conPresion = 0;
  let perdidas = 0;
  const porJugador = new Map<string, number[]>();
  const centrales = (parte: string, n: number) =>
    deCampo
      .filter((k) => J(k)?.puesto === "Defender")
      .map((k) => pos[k][parte]?.[n])
      .filter((p): p is Punto => Boolean(p))
      .sort((p, q) => Math.abs(p[1] - 50) - Math.abs(q[1] - 50))
      .slice(0, 2);
  for (const [parte, P] of Object.entries(doc.partes)) {
    const fases = doc.fase[parte] ?? "";
    const bal = balon[parte] ?? [];
    const cada = Math.max(1, Math.round(hz));
    for (let n = 0; n < P.pasos; n += cada) {
      const f = Number(fases[n] ?? 0);
      const c = centrales(parte, n);
      if (c.length === 2 && (f === 4 || f === 5)) alturas[f].push(((c[0][0] + c[1][0]) / 2) * L);
      const b = balonEn(bal, P.ini + n / hz);
      if (b && b[0] < 50 && f === 4 && c.length === 2) {
        mitad++;
        if (Math.hypot((c[0][0] - c[1][0]) * L, (c[0][1] - c[1][1]) * A) > 15) huecoCentrales++;
      }
    }
    /* Las pérdidas: cada arranque de «tras perder». */
    for (let n = 1; n < P.pasos; n++) {
      if (Number(fases[n]) !== 5 || Number(fases[n - 1]) === 5) continue;
      const t0 = P.ini + n / hz;
      const b0 = balonEn(bal, t0);
      if (!b0) continue;
      perdidas++;
      /* Repliegue: segundos hasta que 8 de los de campo estén por detrás del balón (máx. 15 s); si ya lo estaban al perderla, aparte. */
      const minimo = Math.min(8, deCampo.length - 2);
      if (deCampo.filter((k) => (pos[k][parte]?.[n]?.[0] ?? 999) < b0[0]).length >= minimo) yaColocados++;
      else for (let s = 1; s <= Math.round(15 * hz) && n + s < P.pasos; s++) {
        const b = balonEn(bal, t0 + s / hz);
        if (!b) break;
        const detras = deCampo.filter((k) => (pos[k][parte]?.[n + s]?.[0] ?? 999) < b[0]).length;
        if (detras >= minimo) {
          repliegues.push(s / hz);
          break;
        }
      }
      /* Presión: dos o más a menos de 5 m del balón a los 3 s. */
      const n3 = n + Math.round(3 * hz);
      const b3 = balonEn(bal, t0 + 3);
      if (b3 && n3 < P.pasos) {
        const cerca = deCampo.filter((k) => {
          const p = pos[k][parte]?.[n3];
          return p && Math.hypot((p[0] - b3[0]) * L, (p[1] - b3[1]) * A) < 5;
        }).length;
        if (cerca >= 2) conPresion++;
      }
      /* Por jugador: segundos hasta correr hacia atrás (estimado), de los que estaban por delante del balón. */
      if (!ligera) for (const k of deCampo) {
        const sr = pos[k][parte] ?? [];
        const p = sr[n];
        if (!p || p[0] <= b0[0]) continue;
        const h1 = Math.max(1, Math.round(hz));
        const atras = (m: number) => Boolean(sr[m] && sr[m + h1] && sr[m + h1]![0] < sr[m]![0]);
        const m = primeraPorEncima(vel[k][parte] ?? [], hz, n, n + Math.round(8 * hz), ALTA, atras);
        if (m != null) porJugador.set(k, [...(porJugador.get(k) ?? []), (m - n) / hz]);
      }
    }
  }
  const cifras: CifraSala[] = [];
  const md = (xs: number[]) => mediana(xs);
  const a4 = md(alturas[4]);
  const a5 = md(alturas[5]);
  /* 16/12/2026 (expertos): se confundía con «Altura de la línea» (los 4 más retrasados): aquí sólo los 2 centrales. */
  if (a4 != null) cifras.push({ clave: "altura", num: a4, etiqueta: "Altura de los 2 centrales", valor: `${Math.round(a4)} m`, nota: `defensa organizada${a5 != null ? ` · tras perder ${Math.round(a5)} m` : ""}`, info: "Media de los dos defensas más centrados, medida desde nuestra portería. Más alta = bloque más adelantado: ni bien ni mal por sí sola. La «altura de la línea» del panel mide a los 4 más retrasados.", sentido: "↑ más alta = bloque más adelantado (ni bien ni mal por sí sola)" });
  if (repliegues.length) cifras.push({ clave: "repliegue", num: md(repliegues)!, etiqueta: "Repliegue tras perder", valor: `${md(repliegues)!.toFixed(1).replace(".", ",")} s`, nota: `hasta tener 8 por detrás · mediana de ${repliegues.length} de ${perdidas} pérdidas: las que no tenían 8 por detrás y los tuvieron en 15 s`, info: `Segundos desde la pérdida hasta tener 8 de los de campo por detrás del balón (máximo 15 s). De las ${perdidas} pérdidas, cuentan las ${repliegues.length} en que faltaba gente y se llegó a 8; en ${yaColocados} ya estaban colocados al perderla${perdidas - yaColocados - repliegues.length > 0 ? ` y en ${perdidas - yaColocados - repliegues.length} no se llegó a 8 en 15 s (se recuperó antes, se paró el juego o no volvieron)` : ""}, y esas no cuentan.`, sentido: "↓ menos es mejor" });
  /*
  | 16/12/2026 (expertos): no es la «presión tras perder» del Condicional y no
  | debe llamarse igual. Aquí, una foto a los 3 s: 2 o más a menos de 5 m del
  | balón. El Condicional cuenta a los que, estando a 25 m o menos, se acercan
  | 3 m o más y llegan a 8 m o menos en cualquier momento de los 5 s: es más
  | amplia, por eso sale bastante más alta.
  */
  if (perdidas) cifras.push({ clave: "encima", num: (100 * conPresion) / perdidas, etiqueta: "Encima del balón a los 3 s", valor: `${conPresion} de ${perdidas}`, nota: "pérdidas con 2 o más a menos de 5 m", info: "Pérdidas con 2 o más de los nuestros a menos de 5 m del balón justo a los 3 s. No es la presión tras perder del Condicional (2 o más que llegan a 8 m en algún momento de los 5 s): ésta es una foto más estricta y sale más baja.", sentido: "↑ más es mejor" });
  if (mitad >= 20) cifras.push({ clave: "centrales", num: (100 * huecoCentrales) / mitad, etiqueta: "Centrales separados", valor: `${Math.round((huecoCentrales / mitad) * 100)} %`, nota: "del tiempo a más de 15 m", info: "Porcentaje del tiempo en defensa organizada, con el balón en nuestra mitad, en que los dos centrales están a más de 15 m entre sí.", sentido: "↓ menos es mejor" });
  /* 16/12/2026 (expertos): sólo los que tardan (más de 2 s, el mismo corte que «corren hacia atrás en 2 s» de Gol explicado). */
  const lentos = [...porJugador.entries()]
    .filter(([, xs]) => xs.length >= 3)
    .map(([k, xs]) => ({ k, s: md(xs)!, n: xs.length }))
    .filter((x) => x.s > 2)
    .sort((a, b) => b.s - a.s)
    .slice(0, 3);
  return { cifras, lentos, vel };
}

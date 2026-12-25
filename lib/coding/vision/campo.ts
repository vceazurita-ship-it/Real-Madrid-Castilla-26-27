/**
 * Calibración del campo para el análisis visual (Laboratorio del Coding).
 *
 * El analista pincha 4 o más puntos conocidos del campo en el vídeo y sale una
 * homografía (plano del césped ↔ imagen). Con ella: metros, velocidad
 * aproximada, la línea del último defensor en perspectiva y el bloque de cada
 * equipo. Vale mientras la cámara no se mueva: la huella de la escena avisa
 * cuando la imagen ya no es la del momento de calibrar. Puro, sin DOM.
 *
 * Ejes: x a lo largo (0 = línea de fondo de la IZQUIERDA de la imagen, L = la
 * de la derecha), y a lo ancho (0 = banda LEJANA, arriba en la tele; W = la
 * cercana).
 */

export type Punto = { x: number; y: number };
export type Matriz3 = [number, number, number, number, number, number, number, number, number];

export type Medidas = { largo: number; ancho: number };
export const MEDIDAS_REGLAMENTO: Medidas = { largo: 105, ancho: 68 };

export type PuntoConocido = { id: string; nombre: string; grupo: string; campo: (m: Medidas) => Punto };

const AREA_MEDIO = 20.16;
const PEQUENA_MEDIO = 9.16;
const CIRCULO = 9.15;
const ARCO_DY = Math.sqrt(CIRCULO ** 2 - 5.5 ** 2); // el arco del área corta la línea de 16,5 a ±7,31

/** Los puntos que se pueden pinchar, con nombre de campo, no de geometría. */
export const PUNTOS_CONOCIDOS: PuntoConocido[] = (() => {
  const lados: { lado: "izq" | "der"; nombre: string; x: (m: Medidas, d: number) => number }[] = [
    { lado: "izq", nombre: "izquierda", x: (_m, d) => d },
    { lado: "der", nombre: "derecha", x: (m, d) => m.largo - d },
  ];
  const out: PuntoConocido[] = [];
  for (const { lado, nombre, x } of lados) {
    const g = `Mitad ${nombre}`;
    out.push(
      { id: `corner-lejano-${lado}`, grupo: g, nombre: `Córner lejano ${nombre}`, campo: (m) => ({ x: x(m, 0), y: 0 }) },
      { id: `corner-cercano-${lado}`, grupo: g, nombre: `Córner cercano ${nombre}`, campo: (m) => ({ x: x(m, 0), y: m.ancho }) },
      { id: `area-fondo-lejano-${lado}`, grupo: g, nombre: `Área grande ${nombre}: fondo, lado lejano`, campo: (m) => ({ x: x(m, 0), y: m.ancho / 2 - AREA_MEDIO }) },
      { id: `area-fondo-cercano-${lado}`, grupo: g, nombre: `Área grande ${nombre}: fondo, lado cercano`, campo: (m) => ({ x: x(m, 0), y: m.ancho / 2 + AREA_MEDIO }) },
      { id: `area-esquina-lejana-${lado}`, grupo: g, nombre: `Área grande ${nombre}: esquina lejana`, campo: (m) => ({ x: x(m, 16.5), y: m.ancho / 2 - AREA_MEDIO }) },
      { id: `area-esquina-cercana-${lado}`, grupo: g, nombre: `Área grande ${nombre}: esquina cercana`, campo: (m) => ({ x: x(m, 16.5), y: m.ancho / 2 + AREA_MEDIO }) },
      { id: `arco-lejano-${lado}`, grupo: g, nombre: `Arco del área ${nombre}: corte lejano`, campo: (m) => ({ x: x(m, 16.5), y: m.ancho / 2 - ARCO_DY }) },
      { id: `arco-cercano-${lado}`, grupo: g, nombre: `Arco del área ${nombre}: corte cercano`, campo: (m) => ({ x: x(m, 16.5), y: m.ancho / 2 + ARCO_DY }) },
      { id: `penalti-${lado}`, grupo: g, nombre: `Punto de penalti ${nombre}`, campo: (m) => ({ x: x(m, 11), y: m.ancho / 2 }) },
      { id: `pequena-lejana-${lado}`, grupo: g, nombre: `Área pequeña ${nombre}: esquina lejana`, campo: (m) => ({ x: x(m, 5.5), y: m.ancho / 2 - PEQUENA_MEDIO }) },
      { id: `pequena-cercana-${lado}`, grupo: g, nombre: `Área pequeña ${nombre}: esquina cercana`, campo: (m) => ({ x: x(m, 5.5), y: m.ancho / 2 + PEQUENA_MEDIO }) },
      { id: `pequena-fondo-lejano-${lado}`, grupo: g, nombre: `Área pequeña ${nombre}: fondo, lado lejano`, campo: (m) => ({ x: x(m, 0), y: m.ancho / 2 - PEQUENA_MEDIO }) },
      { id: `pequena-fondo-cercano-${lado}`, grupo: g, nombre: `Área pequeña ${nombre}: fondo, lado cercano`, campo: (m) => ({ x: x(m, 0), y: m.ancho / 2 + PEQUENA_MEDIO }) },
    );
  }
  const c = "Medio campo";
  out.push(
    { id: "medio-lejano", grupo: c, nombre: "Medio campo con la banda lejana", campo: (m) => ({ x: m.largo / 2, y: 0 }) },
    { id: "medio-cercano", grupo: c, nombre: "Medio campo con la banda cercana", campo: (m) => ({ x: m.largo / 2, y: m.ancho }) },
    { id: "centro", grupo: c, nombre: "Punto central", campo: (m) => ({ x: m.largo / 2, y: m.ancho / 2 }) },
    { id: "circulo-lejano", grupo: c, nombre: "Círculo central: corte lejano", campo: (m) => ({ x: m.largo / 2, y: m.ancho / 2 - CIRCULO }) },
    { id: "circulo-cercano", grupo: c, nombre: "Círculo central: corte cercano", campo: (m) => ({ x: m.largo / 2, y: m.ancho / 2 + CIRCULO }) },
  );
  return out;
})();

// ---------- álgebra ----------

/** Resuelve A·x = b por eliminación con pivote parcial. `null` si es singular. */
function resuelve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((fila, i) => [...fila, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let f = c + 1; f < n; f++) if (Math.abs(M[f][c]) > Math.abs(M[p][c])) p = f;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let f = 0; f < n; f++) {
      if (f === c) continue;
      const k = M[f][c] / M[c][c];
      for (let j = c; j <= n; j++) M[f][j] -= k * M[c][j];
    }
  }
  return M.map((fila, i) => fila[n] / fila[i]);
}

/** Normalización de Hartley: centra y escala para que el sistema no se desequilibre. */
function normalizador(ps: Punto[]): Matriz3 {
  const mx = ps.reduce((s, p) => s + p.x, 0) / ps.length;
  const my = ps.reduce((s, p) => s + p.y, 0) / ps.length;
  const d = ps.reduce((s, p) => s + Math.hypot(p.x - mx, p.y - my), 0) / ps.length || 1;
  const k = Math.SQRT2 / d;
  return [k, 0, -k * mx, 0, k, -k * my, 0, 0, 1];
}

export function multiplica(a: Matriz3, b: Matriz3): Matriz3 {
  const r = new Array(9).fill(0) as Matriz3;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return r;
}

export function invierte(m: Matriz3): Matriz3 | null {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  return [
    A / det, -(b * i - c * h) / det, (b * f - c * e) / det,
    B / det, (a * i - c * g) / det, -(a * f - c * d) / det,
    C / det, -(a * h - b * g) / det, (a * e - b * d) / det,
  ];
}

/** Aplica la homografía. `null` si el punto cae detrás del horizonte. */
export function aplica(m: Matriz3, x: number, y: number): Punto | null {
  const w = m[6] * x + m[7] * y + m[8];
  if (w <= 1e-9) return null;
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
}

/**
 * Homografía campo→imagen por DLT normalizado (mínimos cuadrados si hay más
 * de cuatro puntos). `null` si los puntos están alineados o repetidos.
 */
export function homografia(pares: { campo: Punto; imagen: Punto }[]): Matriz3 | null {
  if (pares.length < 4) return null;
  const Tc = normalizador(pares.map((p) => p.campo));
  const Ti = normalizador(pares.map((p) => p.imagen));
  const filas: number[][] = [];
  const b: number[] = [];
  for (const { campo, imagen } of pares) {
    const c = aplica(Tc, campo.x, campo.y)!;
    const i = aplica(Ti, imagen.x, imagen.y)!;
    filas.push([c.x, c.y, 1, 0, 0, 0, -c.x * i.x, -c.y * i.x]);
    b.push(i.x);
    filas.push([0, 0, 0, c.x, c.y, 1, -c.x * i.y, -c.y * i.y]);
    b.push(i.y);
  }
  // Ecuaciones normales (AᵀA)h = Aᵀb.
  const AtA = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => filas.reduce((s, f) => s + f[r] * f[c], 0)));
  const Atb = Array.from({ length: 8 }, (_, r) => filas.reduce((s, f, k) => s + f[r] * b[k], 0));
  const h = resuelve(AtA, Atb);
  if (!h || h.some((v) => !Number.isFinite(v))) return null;
  const Hn: Matriz3 = [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  const TiInv = invierte(Ti);
  if (!TiInv) return null;
  const H = multiplica(TiInv, multiplica(Hn, Tc));
  const k = H[8] || 1;
  return H.map((v) => v / k) as Matriz3;
}

/** Error medio de reproyección en píxeles del vídeo. */
export function errorReproyeccion(H: Matriz3, pares: { campo: Punto; imagen: Punto }[]): number {
  let s = 0;
  for (const p of pares) {
    const q = aplica(H, p.campo.x, p.campo.y);
    s += q ? Math.hypot(q.x - p.imagen.x, q.y - p.imagen.y) : 1e6;
  }
  return pares.length ? s / pares.length : 0;
}

export type Calibracion = {
  /** campo (m) → imagen (px del vídeo). */
  aImagen: Matriz3;
  /** imagen → campo. */
  aCampo: Matriz3;
  medidas: Medidas;
  error: number;
  puntos: { id: string; imagen: Punto }[];
  /** Huella de la imagen al calibrar, para saber si la cámara se ha movido. */
  huella: number[];
  anchoVideo: number;
  altoVideo: number;
};

export function calibra(
  puntos: { id: string; imagen: Punto }[],
  medidas: Medidas,
  huella: number[],
  anchoVideo: number,
  altoVideo: number,
): Calibracion | null {
  const pares = puntos
    .map((p) => {
      const conocido = PUNTOS_CONOCIDOS.find((k) => k.id === p.id);
      return conocido ? { campo: conocido.campo(medidas), imagen: p.imagen } : null;
    })
    .filter((p): p is { campo: Punto; imagen: Punto } => !!p);
  const aImagen = homografia(pares);
  if (!aImagen) return null;
  const aCampo = invierte(aImagen);
  if (!aCampo) return null;
  return { aImagen, aCampo, medidas, error: errorReproyeccion(aImagen, pares), puntos, huella, anchoVideo, altoVideo };
}

/** Un pie en el campo, con un margen de 3 m fuera de las líneas (banda, fondo). */
export function enElCampo(p: Punto | null, m: Medidas): p is Punto {
  return !!p && p.x > -3 && p.x < m.largo + 3 && p.y > -3 && p.y < m.ancho + 3;
}

// ---------- líneas del campo para dibujar ----------

/** Polilíneas del campo en metros (rayas, áreas, círculo), para proyectarlas encima. */
export function rayasDelCampo(m: Medidas): Punto[][] {
  const { largo: L, ancho: W } = m;
  const rect = (x0: number, y0: number, x1: number, y1: number): Punto[] => [
    { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }, { x: x0, y: y0 },
  ];
  const arco = (cx: number, cy: number, r: number, a0: number, a1: number): Punto[] =>
    Array.from({ length: 33 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / 32;
      return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
    });
  // Las rectas largas se trocean: proyectadas a trozos se recortan bien en el horizonte.
  const trocea = (ps: Punto[]): Punto[] => {
    const out: Punto[] = [];
    for (let i = 0; i < ps.length - 1; i++) {
      for (let k = 0; k < 8; k++) {
        const t = k / 8;
        out.push({ x: ps[i].x + (ps[i + 1].x - ps[i].x) * t, y: ps[i].y + (ps[i + 1].y - ps[i].y) * t });
      }
    }
    out.push(ps[ps.length - 1]);
    return out;
  };
  const aD = Math.acos(5.5 / CIRCULO);
  return [
    trocea(rect(0, 0, L, W)),
    trocea([{ x: L / 2, y: 0 }, { x: L / 2, y: W }]),
    arco(L / 2, W / 2, CIRCULO, 0, Math.PI * 2),
    trocea(rect(0, W / 2 - AREA_MEDIO, 16.5, W / 2 + AREA_MEDIO)),
    trocea(rect(L - 16.5, W / 2 - AREA_MEDIO, L, W / 2 + AREA_MEDIO)),
    trocea(rect(0, W / 2 - PEQUENA_MEDIO, 5.5, W / 2 + PEQUENA_MEDIO)),
    trocea(rect(L - 5.5, W / 2 - PEQUENA_MEDIO, L, W / 2 + PEQUENA_MEDIO)),
    arco(11, W / 2, CIRCULO, -aD, aD),
    arco(L - 11, W / 2, CIRCULO, Math.PI - aD, Math.PI + aD),
  ];
}

// ---------- táctica ----------

export type Bloque = {
  /** Metros desde su línea de fondo hasta el jugador de campo más retrasado. */
  alturaDefensa: number;
  /** Metros entre el más retrasado y el más adelantado. */
  largo: number;
  /** Metros entre los dos más abiertos. */
  ancho: number;
  /** Jugadores de campo con los que se ha medido. */
  jugadores: number;
};

/** Con menos de estos jugadores de un equipo a la vista, el bloque no se mide. */
export const MINIMO_BLOQUE = 7;

/**
 * Bloque de un equipo con sus jugadores de campo (el portero, por color, cae
 * en «otro» y no entra). `defiendeIzquierda`: su portería es la de x = 0.
 */
export function bloqueDe(pies: Punto[], defiendeIzquierda: boolean, m: Medidas): Bloque | null {
  if (pies.length < MINIMO_BLOQUE) return null;
  const xs = pies.map((p) => p.x);
  const ys = pies.map((p) => p.y);
  const atras = defiendeIzquierda ? Math.min(...xs) : Math.max(...xs);
  return {
    alturaDefensa: defiendeIzquierda ? atras : m.largo - atras,
    largo: Math.max(...xs) - Math.min(...xs),
    ancho: Math.max(...ys) - Math.min(...ys),
    jugadores: pies.length,
  };
}

/**
 * x (metros) del último defensor de campo del equipo que defiende. Sin el
 * portero: el fuera de juego se mide con el penúltimo rival, que casi siempre
 * es el último de campo.
 */
export function ultimoDefensorX(pies: Punto[], defiendeIzquierda: boolean): number | null {
  if (!pies.length) return null;
  const xs = pies.map((p) => p.x);
  return defiendeIzquierda ? Math.min(...xs) : Math.max(...xs);
}

// ---------- ¿se ha movido la cámara? ----------

export const HUELLA_ANCHO = 48;
export const HUELLA_ALTO = 27;

/**
 * Huella de la escena: el fotograma en grises a 48×27, sin la franja de
 * arriba (marcador de la tele) ni los jugadores —que a ese tamaño casi no
 * pesan—. Se compara con la del momento de calibrar.
 */
export function huellaDeEscena(pix: ArrayLike<number>, ancho: number, alto: number, canales: 3 | 4 = 4): number[] {
  const out: number[] = [];
  for (let j = 0; j < HUELLA_ALTO; j++) {
    for (let i = 0; i < HUELLA_ANCHO; i++) {
      const x0 = Math.floor((i * ancho) / HUELLA_ANCHO);
      const y0 = Math.floor(alto * 0.12 + (j * alto * 0.88) / HUELLA_ALTO);
      let s = 0;
      let n = 0;
      for (let dy = 0; dy < 3; dy++) {
        for (let dx = 0; dx < 3; dx++) {
          const x = Math.min(ancho - 1, x0 + Math.floor((dx * ancho) / HUELLA_ANCHO / 3));
          const y = Math.min(alto - 1, y0 + Math.floor((dy * alto * 0.88) / HUELLA_ALTO / 3));
          const o = (y * ancho + x) * canales;
          s += 0.299 * pix[o] + 0.587 * pix[o + 1] + 0.114 * pix[o + 2];
          n++;
        }
      }
      out.push(s / n);
    }
  }
  return out;
}

/** Correlación normalizada entre dos huellas (1 = misma imagen). */
export function parecidoHuellas(a: number[], b: number[]): number {
  if (a.length !== b.length || !a.length) return 0;
  const ma = a.reduce((s, v) => s + v, 0) / a.length;
  const mb = b.reduce((s, v) => s + v, 0) / b.length;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** Por debajo de este parecido la calibración se suspende (la cámara se ha movido). */
export const PARECIDO_MINIMO = 0.9;

/*
|--------------------------------------------------------------------------
| FAMILIAS DE ESTILO EN EL MAPA DE LA LIGA (05/12/2026)
|--------------------------------------------------------------------------
|
| «Si el rival de la semana cae en una familia contra la que sacamos pocos
| puntos, el plan sale de esos partidos y no de una media de la liga.»
|
| - Familias: k-means (k = 4 o 5) sobre las dos notas del mapa (0-100, ya
|   normalizadas contra su grupo). El arranque es determinista (el punto más
|   lejano a los ya elegidos, empezando por el más cercano al centro), así que
|   la misma pantalla da siempre las mismas familias.
| - Contorno: la envolvente convexa de los puntos de cada familia.
| - r y R²: Pearson entre los dos ejes, con los equipos del mapa.
| - Contra cada familia: los partidos del Castilla de esta temporada (Team
|   Stats de Wyscout) contra los equipos de esa familia: puntos por partido y
|   xG a favor − xG en contra por partido.
|
| Pura: sin React; la usa components/scout-liga/ScoutEquipos.tsx.
*/

export type PuntoFamilia = { id: string; x: number; y: number };

export type Familia = {
  indice: number;
  /** «A», «B»… por orden de izquierda a derecha del centro. */
  letra: string;
  cx: number;
  cy: number;
  ids: string[];
};

/** k-means de Lloyd con arranque determinista. Devuelve la familia de cada id y las familias. */
export function agrupaFamilias(puntos: PuntoFamilia[], kPedido: number): { familias: Familia[]; de: Map<string, number> } {
  const de = new Map<string, number>();
  if (!puntos.length) return { familias: [], de };
  const k = Math.max(1, Math.min(kPedido, puntos.length));
  const d2 = (a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const mx = puntos.reduce((s, p) => s + p.x, 0) / puntos.length;
  const my = puntos.reduce((s, p) => s + p.y, 0) / puntos.length;
  const ordenados = [...puntos].sort((a, b) => a.id.localeCompare(b.id));
  const primero = ordenados.reduce((m, p) => (d2(p, { x: mx, y: my }) < d2(m, { x: mx, y: my }) ? p : m), ordenados[0]);
  let centros = [{ x: primero.x, y: primero.y }];
  while (centros.length < k) {
    const lejos = ordenados.reduce(
      (m, p) => {
        const d = Math.min(...centros.map((c) => d2(p, c)));
        return d > m.d ? { p, d } : m;
      },
      { p: ordenados[0], d: -1 },
    );
    centros.push({ x: lejos.p.x, y: lejos.p.y });
  }
  let asignacion = new Array<number>(ordenados.length).fill(0);
  for (let vuelta = 0; vuelta < 100; vuelta++) {
    const nueva = ordenados.map((p) => centros.reduce((mejor, c, i) => (d2(p, c) < d2(p, centros[mejor]) ? i : mejor), 0));
    const cambia = nueva.some((a, i) => a !== asignacion[i]) || vuelta === 0;
    asignacion = nueva;
    centros = centros.map((c, i) => {
      const suyos = ordenados.filter((_, j) => asignacion[j] === i);
      if (!suyos.length) return c;
      return { x: suyos.reduce((s, p) => s + p.x, 0) / suyos.length, y: suyos.reduce((s, p) => s + p.y, 0) / suyos.length };
    });
    if (!cambia) break;
  }
  /* Letras de izquierda a derecha (y de abajo arriba si empatan), para que no bailen. */
  const vivos = centros.map((c, i) => ({ c, i, ids: ordenados.filter((_, j) => asignacion[j] === i).map((p) => p.id) })).filter((f) => f.ids.length);
  vivos.sort((a, b) => a.c.x - b.c.x || a.c.y - b.c.y);
  const familias: Familia[] = vivos.map((f, n) => ({ indice: n, letra: String.fromCharCode(65 + n), cx: f.c.x, cy: f.c.y, ids: f.ids }));
  for (const f of familias) for (const id of f.ids) de.set(id, f.indice);
  return { familias, de };
}

/** Envolvente convexa (cadena monótona de Andrew), en el orden de la vuelta. */
export function envolvente(ps: { x: number; y: number }[]): { x: number; y: number }[] {
  const p = [...ps].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length <= 2) return p;
  const cruz = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const abajo: typeof p = [];
  for (const q of p) {
    while (abajo.length >= 2 && cruz(abajo[abajo.length - 2], abajo[abajo.length - 1], q) <= 0) abajo.pop();
    abajo.push(q);
  }
  const arriba: typeof p = [];
  for (const q of [...p].reverse()) {
    while (arriba.length >= 2 && cruz(arriba[arriba.length - 2], arriba[arriba.length - 1], q) <= 0) arriba.pop();
    arriba.push(q);
  }
  return [...abajo.slice(0, -1), ...arriba.slice(0, -1)];
}

/** r de Pearson entre los dos ejes (null con menos de 3 puntos o sin varianza). */
export function pearson(ps: { x: number; y: number }[]): number | null {
  if (ps.length < 3) return null;
  const mx = ps.reduce((s, p) => s + p.x, 0) / ps.length;
  const my = ps.reduce((s, p) => s + p.y, 0) / ps.length;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const p of ps) {
    sxy += (p.x - mx) * (p.y - my);
    sxx += (p.x - mx) ** 2;
    syy += (p.y - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return null;
  return sxy / Math.sqrt(sxx * syy);
}

/** Un partido del Castilla de esta temporada (Team Stats de Wyscout). */
export type PartidoCastilla = { fecha: string; rival: string; golesFavor: number; golesContra: number; xg: number | null; xgContra: number | null };

export type BalanceFamilia = { partidos: number; puntosPorPartido: number | null; difXg: number | null; conXg: number };

/** Puntos por partido y xG a favor − en contra por partido del Castilla contra los rivales dados (por su nombre de Wyscout). */
export function balanceContra(partidos: PartidoCastilla[], rivales: Set<string>): BalanceFamilia {
  const suyos = partidos.filter((p) => rivales.has(p.rival));
  if (!suyos.length) return { partidos: 0, puntosPorPartido: null, difXg: null, conXg: 0 };
  const puntos = suyos.reduce((s, p) => s + (p.golesFavor > p.golesContra ? 3 : p.golesFavor === p.golesContra ? 1 : 0), 0);
  const conXg = suyos.filter((p) => p.xg != null && p.xgContra != null);
  return {
    partidos: suyos.length,
    puntosPorPartido: puntos / suyos.length,
    difXg: conXg.length ? conXg.reduce((s, p) => s + (p.xg! - p.xgContra!), 0) / conXg.length : null,
    conXg: conXg.length,
  };
}

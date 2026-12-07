/* Las líneas de un equipo por dónde juega cada uno (04/12/2026): lo usan lib/sala/lineas.ts y lib/sala/estructura.ts. Cuentas puras. */

export type LineaUb = "atras" | "medio" | "arriba";

/**
 * Tres líneas por ubicación: el reparto de atrás adelante que deja cada línea
 * más junta (menor suma de varianzas), con tamaños de fútbol: atrás de 3 a 6,
 * en medio 2 o más, arriba 1 o más (04/12/2026: cortar por los dos saltos más
 * grandes daba 2-1-12 o 8-6-1). Con menos de 6 jugadores, por tercios.
 */
export function lineasPorUbicacion(xs: { id: string; x: number }[]): Map<string, LineaUb> {
  const s = [...xs].sort((a, b) => a.x - b.x);
  const out = new Map<string, LineaUb>();
  const n = s.length;
  if (n < 6) {
    s.forEach((q, i) => out.set(q.id, i < n / 3 ? "atras" : i < (2 * n) / 3 ? "medio" : "arriba"));
    return out;
  }
  const coste = (a: number, b: number) => {
    const t = s.slice(a, b).map((q) => q.x);
    const m = t.reduce((x, y) => x + y, 0) / t.length;
    return t.reduce((x, y) => x + (y - m) ** 2, 0);
  };
  let mejor: { c1: number; c2: number; c: number } | null = null;
  for (let c1 = 3; c1 <= Math.min(6, n - 3); c1++)
    for (let c2 = c1 + 2; c2 <= n - 1; c2++) {
      const c = coste(0, c1) + coste(c1, c2) + coste(c2, n);
      if (!mejor || c < mejor.c) mejor = { c1, c2, c };
    }
  const { c1, c2 } = mejor ?? { c1: 3, c2: n - 1 };
  s.forEach((q, i) => out.set(q.id, i < c1 ? "atras" : i < c2 ? "medio" : "arriba"));
  return out;
}


/*
| CUATRO ALTURAS CON BALÓN (07/12/2026, el analista: «lo más bajo es primera
| línea, la base sería la segunda, luego una tercera altura y por último la
| última altura»). Como `lineasPorUbicacion`, el reparto de atrás adelante que
| deja cada altura más junta, con tamaños de fútbol: primera de 2 a 5, segunda
| de 1 a 4, tercera y última al menos 1. Con menos de 6, por cuartos.
*/
export type Altura = 1 | 2 | 3 | 4;

export function alturasPorUbicacion(xs: { id: string; x: number }[]): Map<string, Altura> {
  const s = [...xs].sort((a, b) => a.x - b.x);
  const out = new Map<string, Altura>();
  const n = s.length;
  if (n < 6) {
    s.forEach((q, i) => out.set(q.id, (Math.min(3, Math.floor((i * 4) / Math.max(1, n))) + 1) as Altura));
    return out;
  }
  const coste = (a: number, b: number) => {
    const t = s.slice(a, b).map((q) => q.x);
    const m = t.reduce((x, y) => x + y, 0) / t.length;
    return t.reduce((x, y) => x + (y - m) ** 2, 0);
  };
  let mejor: { c1: number; c2: number; c3: number; c: number } | null = null;
  for (let c1 = 2; c1 <= Math.min(5, n - 3); c1++)
    for (let c2 = c1 + 1; c2 <= Math.min(c1 + 4, n - 2); c2++)
      for (let c3 = c2 + 1; c3 <= n - 1; c3++) {
        const c = coste(0, c1) + coste(c1, c2) + coste(c2, c3) + coste(c3, n);
        if (!mejor || c < mejor.c) mejor = { c1, c2, c3, c };
      }
  const { c1, c2, c3 } = mejor ?? { c1: 2, c2: 4, c3: n - 1 };
  s.forEach((q, i) => out.set(q.id, (i < c1 ? 1 : i < c2 ? 2 : i < c3 ? 3 : 4) as Altura));
  return out;
}

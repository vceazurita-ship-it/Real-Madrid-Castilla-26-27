/**
 * CON QUIÉN DELANTE (ficha del lateral rival en /rivals, 30/12/2026, idea de X
 * aprobada por el analista).
 *
 * Un lateral no juega igual con un extremo que le fija por fuera que con uno
 * que se mete por dentro y le deja el carril. Sus partidos se reparten según
 * quién fue el extremo titular de su banda (alineaciones y evento a evento de
 * Opta, `opta:directo:<partido>`), y con cada pareja se mide:
 *
 * - altura media de sus toques, en metros desde su portería (x de Opta × 1,05);
 * - carril: % de sus toques por fuera (a menos de ~13,6 m de la cal, y de Opta
 *   ≤ 20 o ≥ 80); el resto, por dentro;
 * - centros por 90 (los «Crosses» de Opta de ese partido);
 * - entradas al último tercio por 90: pases suyos acertados que entran en el
 *   último tercio + pases de un compañero que recibe él ya dentro;
 * - pases entre los dos por 90 (acertados, en juego, en los dos sentidos).
 *
 * Todo por 90 de los minutos del lateral en esos partidos.
 *
 * El extremo de su banda en cada partido: entre los titulares de su equipo que
 * no son ni porteros ni defensas (puesto de Opta), los que tocan la mayoría de
 * sus balones en su mismo costado (y media a 15 o más del centro), el más
 * abierto. Si ese día el lateral no jugó abierto (jugó de central), el
 * partido no cuenta.
 *
 * Funciones puras: ni una cifra de Opta aquí.
 */
import { alUltimoTercio, esPaseEnJuego, esToque, type EventoDirecto, type JugadorDirecto } from "@/lib/opta-directo-mapas";

export type PartidoLateral = { partido: string; fecha: string; eventos: EventoDirecto[]; jugadores: JugadorDirecto[] };

/** Lo abierto que tiene que tocar de media para contar como de banda (y de Opta, 0-100). */
export const ABIERTO_MIN = 15;
/** Por fuera: a 30 o más del centro (≈ 13,6 m de la cal). */
export const CARRIL_FUERA = 30;
/** Toques mínimos de un titular en un partido para situarle. */
const TOQUES_MIN = 10;
/** Minutos mínimos del lateral para que el partido cuente. */
export const MINUTOS_PARTIDO = 20;

type Cuenta = { partidos: string[]; minutos: number; toques: number; sumaX: number; fuera: number; centros: number; entradas: number; pases: number };
const cero = (): Cuenta => ({ partidos: [], minutos: 0, toques: 0, sumaX: 0, fuera: 0, centros: 0, entradas: 0, pases: 0 });

export type CifrasPareja = {
  partidos: number;
  minutos: number;
  /** Metros desde su portería. */
  altura: number | null;
  /** % de toques por fuera. */
  fuera: number | null;
  centros90: number;
  entradas90: number;
  pases90: number;
};

export type Pareja = CifrasPareja & { extremoId: string; extremo: string; fechas: string[] };

export type ConQuienDelante = {
  lado: "derecha" | "izquierda";
  parejas: Pareja[];
  media: CifrasPareja;
  /** Partidos en que jugó abierto pero no se encontró extremo por su banda. */
  sinExtremo: number;
};

const cifras = (c: Cuenta): CifrasPareja => {
  const por90 = (v: number) => (c.minutos > 0 ? (v / c.minutos) * 90 : 0);
  return {
    partidos: c.partidos.length,
    minutos: Math.round(c.minutos),
    altura: c.toques ? (c.sumaX / c.toques) * 1.05 : null,
    fuera: c.toques ? (c.fuera / c.toques) * 100 : null,
    centros90: por90(c.centros),
    entradas90: por90(c.entradas),
    pases90: por90(c.pases),
  };
};

const suma = (a: Cuenta, b: Cuenta) => {
  a.minutos += b.minutos;
  a.toques += b.toques;
  a.sumaX += b.sumaX;
  a.fuera += b.fuera;
  a.centros += b.centros;
  a.entradas += b.entradas;
  a.pases += b.pases;
  a.partidos.push(...b.partidos);
};

/** Dónde toca cada uno de media en un partido. */
function sitios(ev: EventoDirecto[], teamId: string) {
  const m = new Map<string, { sx: number; sy: number; n: number }>();
  for (const e of ev) {
    if (e.teamId !== teamId || !e.jugadorId || !esToque(e)) continue;
    const s = m.get(e.jugadorId) ?? { sx: 0, sy: 0, n: 0 };
    s.sx += e.x;
    s.sy += e.y;
    s.n++;
    m.set(e.jugadorId, s);
  }
  return m;
}

export function conQuienDelante(partidos: PartidoLateral[], teamId: string, lateralId: string): ConQuienDelante | null {
  const porExtremo = new Map<string, { nombre: string; cuenta: Cuenta; fechas: string[] }>();
  const total = cero();
  let sinExtremo = 0;
  let ladoSuma = 0;

  for (const p of partidos) {
    const yo = p.jugadores.find((j) => j.id === lateralId && j.teamId === teamId);
    if (!yo || yo.minutos < MINUTOS_PARTIDO) continue;
    const donde = sitios(p.eventos, teamId);
    const mio = donde.get(lateralId);
    if (!mio || mio.n < TOQUES_MIN) continue;
    const miY = mio.sy / mio.n;
    if (Math.abs(miY - 50) < ABIERTO_MIN) continue;
    const costado = Math.sign(miY - 50);
    ladoSuma += costado;

    const c = cero();
    c.partidos.push(p.partido);
    c.minutos = yo.minutos;
    for (const e of p.eventos) {
      if (e.teamId !== teamId) continue;
      if (e.jugadorId === lateralId && esToque(e)) {
        c.toques++;
        c.sumaX += e.x;
        if (Math.abs(e.y - 50) >= CARRIL_FUERA) c.fuera++;
      }
      if (alUltimoTercio(e) && !e.saque && (e.jugadorId === lateralId || e.receptorId === lateralId)) c.entradas++;
    }
    c.centros = yo.cifras.Crosses ?? 0;

    /* El extremo de su banda: titular, ni portero ni defensa, en su costado, el más abierto. */
    const candidatos = p.jugadores
      .filter((j) => j.teamId === teamId && j.titular && j.id !== lateralId && j.puesto !== "Goalkeeper" && j.puesto !== "Defender")
      .map((j) => {
        const s = donde.get(j.id);
        return s && s.n >= TOQUES_MIN ? { j, y: s.sy / s.n } : null;
      })
      .filter((x): x is { j: JugadorDirecto; y: number } => x !== null && Math.sign(x.y - 50) === costado && Math.abs(x.y - 50) >= ABIERTO_MIN)
      .sort((a, b) => Math.abs(b.y - 50) - Math.abs(a.y - 50));
    const extremo = candidatos[0]?.j;
    if (extremo) {
      for (const e of p.eventos) {
        if (e.teamId !== teamId || !esPaseEnJuego(e) || !e.ok) continue;
        if ((e.jugadorId === lateralId && e.receptorId === extremo.id) || (e.jugadorId === extremo.id && e.receptorId === lateralId)) c.pases++;
      }
      const g = porExtremo.get(extremo.id) ?? { nombre: extremo.nombre, cuenta: cero(), fechas: [] };
      suma(g.cuenta, c);
      g.fechas.push(p.fecha);
      porExtremo.set(extremo.id, g);
    } else sinExtremo++;
    suma(total, c);
  }

  if (!total.partidos.length) return null;
  const parejas = [...porExtremo.entries()]
    .map(([extremoId, g]): Pareja => ({ extremoId, extremo: g.nombre, fechas: g.fechas.sort().reverse(), ...cifras(g.cuenta) }))
    .sort((a, b) => b.partidos - a.partidos || b.minutos - a.minutos);
  /* Opta mide cada acción hacia la portería rival: y baja = banda derecha. */
  return { lado: ladoSuma < 0 ? "derecha" : "izquierda", parejas, media: cifras(total), sinExtremo };
}

export type Variacion = { clave: keyof Pick<CifrasPareja, "altura" | "fuera" | "centros90" | "entradas90" | "pases90">; delta: number; sube: boolean };

/** Umbrales para marcar que una pareja cambia algo frente a su media. */
export const UMBRALES_VARIACION = { altura: 3, fuera: 8, relativo: 0.25 } as const;

/** Lo que cambia con esa pareja frente a su media (metros, puntos de % o un 25 % en los por 90). */
export function variaciones(p: CifrasPareja, media: CifrasPareja): Variacion[] {
  const salida: Variacion[] = [];
  if (p.altura != null && media.altura != null && Math.abs(p.altura - media.altura) >= UMBRALES_VARIACION.altura)
    salida.push({ clave: "altura", delta: p.altura - media.altura, sube: p.altura > media.altura });
  if (p.fuera != null && media.fuera != null && Math.abs(p.fuera - media.fuera) >= UMBRALES_VARIACION.fuera)
    salida.push({ clave: "fuera", delta: p.fuera - media.fuera, sube: p.fuera > media.fuera });
  for (const k of ["centros90", "entradas90", "pases90"] as const) {
    const base = media[k];
    if (base > 0.3 && Math.abs(p[k] - base) / base >= UMBRALES_VARIACION.relativo) salida.push({ clave: k, delta: p[k] - base, sube: p[k] > base });
  }
  return salida;
}

/**
 * La pareja en que se pone el bloque: la del extremo del once probable si ha
 * jugado con él; si no, la más repetida. `cambia` dice que el once probable
 * trae otro extremo que el de costumbre.
 */
export function parejaEnFoco(l: ConQuienDelante, extremosProbables: Set<string>): { pareja: Pareja | null; cambia: boolean } {
  const habitual = l.parejas[0] ?? null;
  if (!habitual) return { pareja: null, cambia: false };
  if (extremosProbables.has(habitual.extremoId)) return { pareja: habitual, cambia: false };
  const otra = l.parejas.find((p) => extremosProbables.has(p.extremoId));
  return otra ? { pareja: otra, cambia: true } : { pareja: habitual, cambia: false };
}

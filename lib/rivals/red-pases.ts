/**
 * SU RED DE PASES (Cómo juega, capítulo 3 «la progresión», 29/12/2026, el
 * analista: «incluir red de pases en el cómo juega del rival donde
 * corresponda»).
 *
 * Con el evento a evento de Opta (`opta:directo:<partido>`) de sus últimos
 * partidos:
 *
 * - Pases: los suyos en juego y completados (sin saques de banda ni de puerta)
 *   entre dos TITULARES de ese partido. El receptor, el mismo que en «Sus
 *   sociedades» (`receptorDe`: quien toca después en 8 s, o el que apunta Opta).
 * - Los once de la red: los que más partidos han sido titulares en lo mirado
 *   (a igualdad, los que más pases dan y reciben). Su sitio, la media de dónde
 *   pasan y dónde reciben esos pases.
 * - Cada línea: pases entre los dos, en los dos sentidos.
 * - El eje: el de la red que más pases toca (da o recibe), y su parte del
 *   total. El carril: por dónde acaban más sus pases (y > 66,7 su izquierda,
 *   y < 33,3 su derecha). Largos: los de 30 m o más (x en 105 m, y en 68 m).
 *
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */
import { esPaseEnJuego, type EventoDirecto } from "@/lib/opta-directo-mapas";
import { carrilDe, receptorDe, type Carril } from "@/lib/rivals/sociedades";

export const LARGO_M = 30;

export type PartidoRed = { partido: string; eventos: EventoDirecto[]; titulares: string[]; /** Los porteros de su equipo en ese partido. */ porteros?: string[] };
export type NodoRed = { id: string; x: number; y: number; pases: number; recibe: number; titular: number };
export type EnlaceRed = { a: string; b: string; n: number };

export type RedPases = {
  partidos: number;
  /** Pases entre titulares contados. */
  pases: number;
  nodos: NodoRed[];
  /** Entre los de la red, de más a menos pases. */
  enlaces: EnlaceRed[];
  eje: { id: string; parte: number } | null;
  porCarril: Record<Carril, number>;
  carril: Carril;
  largos: number;
};

const clave = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function redDePasesRival(partidos: PartidoRed[], teamId: string): RedPases | null {
  const sitio = new Map<string, { sx: number; sy: number; n: number; pases: number; recibe: number; titular: number }>();
  const porteros = new Set<string>();
  const de = (id: string) => {
    const s = sitio.get(id) ?? { sx: 0, sy: 0, n: 0, pases: 0, recibe: 0, titular: 0 };
    sitio.set(id, s);
    return s;
  };
  const enlaces = new Map<string, EnlaceRed>();
  const porCarril: Record<Carril, number> = { izquierda: 0, centro: 0, derecha: 0 };
  let pases = 0;
  let largos = 0;
  let leidos = 0;

  for (const p of partidos) {
    const ev = p.eventos;
    const once = new Set(p.titulares);
    if (once.size < 10 || !ev.some((e) => e.teamId === teamId)) continue;
    leidos += 1;
    for (const id of once) de(id).titular += 1;
    for (const id of p.porteros ?? []) porteros.add(id);
    ev.forEach((e, i) => {
      if (e.teamId !== teamId || !esPaseEnJuego(e) || !e.ok || e.finX == null || e.finY == null || !once.has(e.jugadorId)) return;
      const r = receptorDe(ev, i);
      if (!r || !once.has(r)) return;
      pases += 1;
      const da = de(e.jugadorId);
      da.sx += e.x;
      da.sy += e.y;
      da.n += 1;
      da.pases += 1;
      const recibe = de(r);
      recibe.sx += e.finX;
      recibe.sy += e.finY;
      recibe.n += 1;
      recibe.recibe += 1;
      const k = clave(e.jugadorId, r);
      const en = enlaces.get(k) ?? { a: e.jugadorId < r ? e.jugadorId : r, b: e.jugadorId < r ? r : e.jugadorId, n: 0 };
      en.n += 1;
      enlaces.set(k, en);
      porCarril[carrilDe(e.finY)] += 1;
      if (Math.hypot((e.finX - e.x) * 1.05, (e.finY - e.y) * 0.68) >= LARGO_M) largos += 1;
    });
  }

  if (!leidos || pases < 20) return null;

  /* El portero que más ha jugado y los diez de campo que más: si rotan de portero, no se queda fuera. */
  const todos: NodoRed[] = [...sitio.entries()]
    .filter(([, s]) => s.n > 0)
    .map(([id, s]) => ({ id, x: s.sx / s.n, y: s.sy / s.n, pases: s.pases, recibe: s.recibe, titular: s.titular }))
    .sort((a, b) => b.titular - a.titular || b.pases + b.recibe - (a.pases + a.recibe));
  const portero = todos.find((n) => porteros.has(n.id));
  const nodos = portero ? [portero, ...todos.filter((n) => !porteros.has(n.id)).slice(0, 10)] : todos.slice(0, 11);
  const dentro = new Set(nodos.map((n) => n.id));
  const lista = [...enlaces.values()].filter((e) => dentro.has(e.a) && dentro.has(e.b)).sort((a, b) => b.n - a.n);
  const top = [...nodos].sort((a, b) => b.pases + b.recibe - (a.pases + a.recibe))[0];
  const carril = (Object.keys(porCarril) as Carril[]).sort((a, b) => porCarril[b] - porCarril[a])[0];

  return {
    partidos: leidos,
    pases,
    nodos,
    enlaces: lista,
    /* Cada pase lo tocan dos: la parte del eje es sobre pases, no sobre toques. */
    eje: top ? { id: top.id, parte: (top.pases + top.recibe) / pases } : null,
    porCarril,
    carril,
    largos,
  };
}

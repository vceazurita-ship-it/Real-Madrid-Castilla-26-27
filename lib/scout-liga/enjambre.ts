/**
 * EL ENJAMBRE (beeswarm) DEL SCOUT DE LA LIGA (29/11/2026).
 *
 * Cada punto va en su x (el índice, ya en píxeles) y se aparta hacia arriba o
 * hacia abajo lo justo para no pisar a los que ya están puestos. Se colocan de
 * mayor a menor prioridad (los destacados primero, que quedan en el centro de
 * la fila). Pura: la usa la pantalla y se prueba en Node.
 */

export type PuntoEnjambre = { id: string; x: number; r: number; prioridad?: number };

/** Devuelve el desplazamiento vertical de cada punto (0 = en la raya), con tope `alto/2`. */
export function colocaEnjambre(puntos: PuntoEnjambre[], alto: number, separacion = 1): Map<string, number> {
  const orden = [...puntos].sort((a, b) => (b.prioridad ?? 0) - (a.prioridad ?? 0) || a.x - b.x);
  const puestos: { x: number; y: number; r: number }[] = [];
  const out = new Map<string, number>();
  const tope = Math.max(0, alto / 2);
  for (const p of orden) {
    let y = 0;
    for (let paso = 0; paso < 400; paso++) {
      const k = Math.ceil(paso / 2) * (paso % 2 === 1 ? -1 : 1);
      const candidato = k * (p.r * 0.9);
      const choca = puestos.some((q) => {
        const dx = q.x - p.x;
        const dy = q.y - candidato;
        const d = q.r + p.r + separacion;
        return dx * dx + dy * dy < d * d;
      });
      if (!choca) {
        y = candidato;
        break;
      }
      y = candidato;
    }
    y = Math.max(-tope, Math.min(tope, y));
    puestos.push({ x: p.x, y, r: p.r });
    out.set(p.id, y);
  }
  return out;
}

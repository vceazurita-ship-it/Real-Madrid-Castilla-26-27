/**
 * ¿SU 9 BAJA A RECIBIR? (12/12/2026, idea de X).
 *
 * En el duelo de nuestros centrales contra su delantero centro: a qué altura
 * toca el balón su 9 y quién ataca el hueco cuando baja. Con el evento a
 * evento de Opta (`opta:directo:<partido>`) de los últimos partidos del
 * rival en los que fue titular.
 *
 * - Altura media: la x media de sus toques (`esToque`), en metros desde su
 *   portería (x 0-100 de Opta × 1,05).
 * - Fuera del último tercio: la parte de sus toques con x < 66,7.
 * - Los 9 de la liga: los delanteros centro titulares (puesto de Opta
 *   «Centre Forward» o «Striker») de LOS OTROS equipos en esos mismos
 *   partidos, con al menos `MIN_TOQUES_REF` toques. Mediana y percentil.
 * - Quién ataca el hueco: tras cada toque del 9 por detrás de su altura
 *   media, los 10 s siguientes (misma parte). Un compañero «recibe» si toca
 *   el balón dentro del área rival o le llega un pase completado al espacio
 *   (acaba en el último tercio y avanza al menos `ESPACIO_X` de x). Cada
 *   compañero cuenta como mucho una vez por bajada; las bajadas encadenadas
 *   (dentro de la misma ventana) son una sola.
 *
 * Funciones puras: ni una cifra aquí (el repositorio es público).
 */

import { esToque, type EventoDirecto } from "@/lib/opta-directo-mapas";
import { idDe, type PartidoCarril } from "@/lib/duelos-carril";

export const ULTIMO_TERCIO = 66.7;
export const VENTANA_S = 10;
export const ESPACIO_X = 15;
/** Con menos toques del 9 no se dice nada. */
export const MIN_TOQUES = 30;
/** Un 9 de la referencia necesita al menos estos toques en esos partidos. */
export const MIN_TOQUES_REF = 15;
/** Partidos más recientes del rival que se leen (cada uno pesa ~0,3 MB). */
export const MAX_PARTIDOS = 8;
/** Si la parte de toques fuera del último tercio supera la mediana en esto, «baja a coser». */
export const MARGEN_BAJA = 0.05;

export const metros = (x: number) => x * 1.05;
const enArea = (e: Pick<EventoDirecto, "x" | "y">) => e.x >= 83 && e.y >= 21.1 && e.y <= 78.9;
const esNueve = (puesto: string) => /Centre Forward|^Striker$|^Forward$/.test(puesto);

export type Atacante = { id: string; nombre: string; puesto: string; veces: number; enArea: number; alEspacio: number };

export type NueveQueBaja = {
  nombreOpta: string;
  partidos: number;
  toques: number;
  /** x media (0-100). */
  alturaX: number;
  /** Parte de sus toques fuera del último tercio (0-1). */
  fuera: number;
  /** Los 9 de la referencia. */
  referencia: { n: number; medianaFuera: number; medianaX: number; percentil: number } | null;
  baja: boolean;
  /** Bajadas (toques por detrás de su media, sin encadenar). */
  bajadas: number;
  atacantes: Atacante[];
};

const mediana = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

const percentil = (v: number, xs: number[]) => {
  const menores = xs.filter((x) => x < v).length;
  const iguales = xs.filter((x) => x === v).length;
  return Math.round(((menores + iguales / 2) / xs.length) * 100);
};

export function nueveQueBaja(partidos: PartidoCarril[], teamId: string, nombres: string[]): NueveQueBaja | null {
  const quien = idDe(partidos, teamId, nombres.filter(Boolean));
  if (!quien) return null;

  const xs: number[] = [];
  let conToques = 0;
  let bajadas = 0;
  const atacantes = new Map<string, Atacante>();
  /* Los otros 9 de esos partidos: id → sus x. */
  const ref = new Map<string, number[]>();

  for (const p of partidos) {
    for (const j of p.jugadores) {
      if (j.teamId === teamId || !j.titular || !esNueve(j.puesto) || !j.id) continue;
      const suyas = ref.get(j.id) ?? [];
      for (const e of p.eventos) if (e.jugadorId === j.id && e.teamId === j.teamId && esToque(e)) suyas.push(e.x);
      ref.set(j.id, suyas);
    }

    const titular = p.jugadores.some((j) => j.id === quien.id && j.teamId === teamId && j.titular);
    if (!titular) continue;
    const suyos = p.eventos.filter((e) => e.jugadorId === quien.id && e.teamId === teamId && esToque(e));
    if (!suyos.length) continue;
    conToques += 1;
    xs.push(...suyos.map((e) => e.x));
  }

  if (xs.length < MIN_TOQUES) return null;
  const alturaX = xs.reduce((s, x) => s + x, 0) / xs.length;
  const fuera = xs.filter((x) => x < ULTIMO_TERCIO).length / xs.length;

  /* Quién ataca el hueco: una segunda pasada, ya con su altura media. */
  const nombreDe = new Map<string, { nombre: string; puesto: string }>();
  for (const p of partidos) {
    for (const j of p.jugadores) if (j.teamId === teamId && j.id) nombreDe.set(j.id, { nombre: j.nombre, puesto: j.puesto });
    const titular = p.jugadores.some((j) => j.id === quien.id && j.teamId === teamId && j.titular);
    if (!titular) continue;
    const ev = p.eventos;
    let hasta = { parte: -1, segundo: -Infinity };
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
      if (e.jugadorId !== quien.id || e.teamId !== teamId || !esToque(e) || e.x >= alturaX) continue;
      if (e.parte === hasta.parte && e.segundo <= hasta.segundo) continue;
      hasta = { parte: e.parte, segundo: e.segundo + VENTANA_S };
      bajadas += 1;
      const vistos = new Set<string>();
      for (let k = i + 1; k < ev.length; k++) {
        const f = ev[k];
        if (f.parte !== e.parte || f.segundo > e.segundo + VENTANA_S) break;
        if (f.teamId !== teamId || f.segundo < e.segundo) continue;
        let id = "";
        let tipo: "area" | "espacio" | null = null;
        if (f.jugadorId && f.jugadorId !== quien.id && esToque(f) && enArea(f)) {
          id = f.jugadorId;
          tipo = "area";
        } else if (
          f.tipo === "Pass" && f.ok && f.receptorId && f.receptorId !== quien.id &&
          f.finX != null && f.finX >= ULTIMO_TERCIO && f.finX - f.x >= ESPACIO_X
        ) {
          id = f.receptorId;
          tipo = f.finY != null && enArea({ x: f.finX, y: f.finY }) ? "area" : "espacio";
        }
        if (!id || !tipo || vistos.has(id)) continue;
        vistos.add(id);
        const a = atacantes.get(id) ?? { id, nombre: "", puesto: "", veces: 0, enArea: 0, alEspacio: 0 };
        a.veces += 1;
        if (tipo === "area") a.enArea += 1;
        else a.alEspacio += 1;
        atacantes.set(id, a);
      }
    }
  }

  const otros = [...ref.values()].filter((v) => v.length >= MIN_TOQUES_REF);
  const fuerasRef = otros.map((v) => v.filter((x) => x < ULTIMO_TERCIO).length / v.length);
  const referencia = otros.length >= 3
    ? {
        n: otros.length,
        medianaFuera: mediana(fuerasRef),
        medianaX: mediana(otros.map((v) => v.reduce((s, x) => s + x, 0) / v.length)),
        percentil: percentil(fuera, fuerasRef),
      }
    : null;

  const lista = [...atacantes.values()]
    .map((a) => ({ ...a, nombre: nombreDe.get(a.id)?.nombre ?? "", puesto: nombreDe.get(a.id)?.puesto ?? "" }))
    .filter((a) => a.nombre)
    .sort((a, b) => b.veces - a.veces || b.enArea - a.enArea)
    .slice(0, 2);

  return {
    nombreOpta: quien.nombre,
    partidos: conToques,
    toques: xs.length,
    alturaX,
    fuera,
    referencia,
    baja: referencia ? fuera > referencia.medianaFuera + MARGEN_BAJA : fuera >= 0.5,
    bajadas,
    atacantes: lista,
  };
}

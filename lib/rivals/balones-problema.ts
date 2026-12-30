/*
|--------------------------------------------------------------------------
| ¿A QUÉ RIVAL APRETAR? BALONES QUE YA SON UN PROBLEMA (30/12/2026, idea de X)
|--------------------------------------------------------------------------
|
| Cómo juega · cada pase completado del rival que empieza y acaba en su campo
| (x < 50; sin saques de banda ni córners; los de puerta sí): lo que se le
| puede apretar en la salida. Es «balón problema» si en
| los 5 s siguientes al pase:
|
| - el receptor la pierde (desposeído, regate fallado, control malo),
| - la despeja,
| - falla su siguiente pase (fallado, bloqueado o en fuera de juego), o
| - el contrario se la quita antes de que juegue (intercepción, recuperación
|   o entrada).
|
| Si el receptor juega bien, le hacen falta o no pasa nada en 5 s, no lo es.
| Sin tracking no se sabe a qué distancia estaba el que presiona: es lo que le
| pasa al balón, no la presión que tenía.
|
| Por jugador (id de Opta, el mismo en todos sus partidos): balones recibidos,
| problemas y su %; por pasador, cuántos de esos balones da; por pareja, dónde
| se dan (media del origen y del destino) y sus jugadas (partido y minuto).
|
| Cuentas puras, sin React.
*/

import { reloj, rotuloJugador, type Ev, type Partido } from "@/lib/sala/modelo";
import type { PartidoLado } from "@/lib/rivals/posesiones-sala";

/** Segundos tras el pase en los que se mira qué pasa. */
export const VENTANA_S = 5;
/** Balones recibidos mínimos para entrar en la lista de receptores. */
export const MIN_RECIBIDOS = 12;
/** Balones dados mínimos para entrar en la de pasadores. */
export const MIN_DADOS = 12;

const ROBA = new Set(["Interception", "BallRecovery", "Tackle"]);
const PARADA = new Set(["Corner", "FreeKick", "Foul", "Card", "OffsideProvoked"]);
const PASES = new Set(["Pass", "BlockedPass", "OffsidePass"]);

export type ComoProblema = "pierde" | "despeja" | "pase" | "robo";
export const TEXTO_PROBLEMA: Record<ComoProblema, string> = { pierde: "la pierde", despeja: "la despeja", pase: "falla el pase", robo: "se la quitan" };

export type Jugada = { partido: string; contra: string; fecha: string; minuto: string; como: ComoProblema; x: number; y: number; fx: number; fy: number };

export type FilaJugador = { id: string; nombre: string; dorsal: string; balones: number; problemas: number; pct: number };
export type Pareja = { de: string; a: string; deNombre: string; aNombre: string; balones: number; problemas: number; pct: number; x: number; y: number; fx: number; fy: number; jugadas: Jugada[] };

export type BalonesProblema = {
  partidos: number;
  balones: number;
  problemas: number;
  pct: number;
  receptores: FilaJugador[];
  pasadores: FilaJugador[];
  parejas: Pareja[];
};

/** ¿Qué pasa con el balón que recibe `receptor` en el pase del índice i? */
export function queLePasa(p: Partido, i: number): ComoProblema | null {
  const pase = p.eventos[i];
  const lado = pase.lado;
  const rec = pase.receptor;
  for (let k = i + 1; k < p.eventos.length; k++) {
    const e: Ev = p.eventos[k];
    if (e.parte !== pase.parte || e.min - pase.min > VENTANA_S / 60) return null;
    if (PARADA.has(e.tipo)) return null;
    if (e.lado !== lado) {
      if (ROBA.has(e.tipo)) return "robo";
      if (e.tipo === "Clearance") return null;
      continue;
    }
    if (e.jugador !== rec) {
      /* Otro compañero juega antes que él: el balón siguió vivo. */
      if (PASES.has(e.tipo) || e.tipo === "TakeOn") return null;
      continue;
    }
    if (PASES.has(e.tipo)) return e.tipo === "Pass" && e.ok ? null : "pase";
    if (e.tipo === "Clearance") return "despeja";
    if (e.tipo === "Dispossessed" || (e.tipo === "TakeOn" && !e.ok) || (e.tipo === "BallTouch" && !e.ok)) return "pierde";
    if (["Goal", "AttemptSaved", "Miss", "Post"].includes(e.tipo)) return null;
  }
  return null;
}

export function balonesProblema(lista: PartidoLado[]): BalonesProblema | null {
  if (!lista.length) return null;
  const rec = new Map<string, FilaJugador>();
  const pas = new Map<string, FilaJugador>();
  const par = new Map<string, Pareja & { sx: number; sy: number; sfx: number; sfy: number }>();
  let balones = 0, problemas = 0;
  const fila = (m: Map<string, FilaJugador>, p: Partido, id: string) => {
    let f = m.get(id);
    if (!f) {
      const j = p.jugadores.get(id);
      f = { id, nombre: rotuloJugador(p, id) || j?.corto || "?", dorsal: j?.dorsal ?? "", balones: 0, problemas: 0, pct: 0 };
      m.set(id, f);
    }
    return f;
  };
  for (const { p, lado, contra, fecha } of lista) {
    p.eventos.forEach((e, i) => {
      if (e.lado !== lado || e.tipo !== "Pass" || !e.ok || !e.receptor || e.fx == null || e.fy == null) return;
      if (e.x >= 50 || e.fx >= 50 || e.saque === "banda" || e.saque === "corner") return;
      const como = queLePasa(p, i);
      balones++;
      const r = fila(rec, p, e.receptor), d = fila(pas, p, e.jugador);
      r.balones++;
      d.balones++;
      const k = `${e.jugador}>${e.receptor}`;
      let q = par.get(k);
      if (!q) {
        q = { de: e.jugador, a: e.receptor, deNombre: d.nombre, aNombre: r.nombre, balones: 0, problemas: 0, pct: 0, x: 0, y: 0, fx: 0, fy: 0, jugadas: [], sx: 0, sy: 0, sfx: 0, sfy: 0 };
        par.set(k, q);
      }
      q.balones++;
      q.sx += e.x;
      q.sy += e.y;
      q.sfx += e.fx;
      q.sfy += e.fy;
      if (!como) return;
      problemas++;
      r.problemas++;
      d.problemas++;
      q.problemas++;
      q.jugadas.push({ partido: p.id, contra, fecha, minuto: reloj(e.reloj, e.parte), como, x: e.x, y: e.y, fx: e.fx, fy: e.fy });
    });
  }
  if (!balones) return null;
  const cierra = (m: Map<string, FilaJugador>, min: number) =>
    [...m.values()]
      .map((f) => ({ ...f, pct: f.balones ? f.problemas / f.balones : 0 }))
      .filter((f) => f.balones >= min)
      .sort((a, b) => b.pct - a.pct || b.balones - a.balones);
  const parejas = [...par.values()]
    .filter((q) => q.problemas >= 2)
    .map(({ sx, sy, sfx, sfy, ...q }) => ({ ...q, pct: q.problemas / q.balones, x: sx / q.balones, y: sy / q.balones, fx: sfx / q.balones, fy: sfy / q.balones }))
    .sort((a, b) => b.problemas - a.problemas || b.pct - a.pct);
  return {
    partidos: lista.length,
    balones,
    problemas,
    pct: problemas / balones,
    receptores: cierra(rec, MIN_RECIBIDOS),
    pasadores: [...pas.values()]
      .map((f) => ({ ...f, pct: f.balones ? f.problemas / f.balones : 0 }))
      .filter((f) => f.balones >= MIN_DADOS && f.problemas > 0)
      .sort((a, b) => b.problemas - a.problemas || b.pct - a.pct),
    parejas,
  };
}

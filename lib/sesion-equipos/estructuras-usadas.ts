/*
| LAS ESTRUCTURAS QUE MÁS USÁIS (15/12/2026). Petición del analista: «cuando
| voy a estructuras, que ponga por defecto las más usadas acorde al número de
| jugadores».
|
| Se cuenta lo guardado: cada equipo de cada tarea «con estructura», con los
| jugadores que tenía (los porteros van aparte desde el 16/11/2026, así que
| son jugadores de campo). Medido el 15/12/2026 en 69 tareas: con 10, el
| 1-4-2-3-1 42 veces; con 6, el 1-2-3-1 10; con 5, el 1-2-2-1; con 8, el
| 1-3-3-2. Es decir, el dibujo se elige por sus huecos DE CAMPO: el «1» del
| portero no cuenta (antes la lista «Para 10» daba los de 10 con el portero,
| que tienen 9 huecos y dejaban el contador en rojo).
*/

import {
  ESTRUCTURAS,
  estructuraPara,
  huecosDeCampo,
  normalizaEstructura,
} from "@/lib/sesion-equipos/estructura";
import type { AlmacenEquipos, TareaEquipos } from "@/lib/sesion-equipos/modelo";

export type UsoEstructura = {
  estructura: string;
  veces: number;
  /** La fecha de la última vez («2026-12-12»), para desempatar. */ ultima: string;
};
/** Por número de jugadores del equipo, sus dibujos de más a menos usados. */
export type UsoEstructuras = Map<number, UsoEstructura[]>;

/** Cuántas veces se usó cada dibujo con cada número de jugadores, en todo lo guardado. */
export function usoDeEstructuras(
  almacen: Pick<AlmacenEquipos, "sesiones"> | null | undefined,
): UsoEstructuras {
  const cuenta = new Map<number, Map<string, UsoEstructura>>();
  for (const s of almacen?.sesiones ?? []) {
    const fecha = s.fecha ?? s.creadaEn?.slice(0, 10) ?? "";
    for (const t of s.tareas ?? []) {
      if (!t.conEstructura) continue;
      for (const e of t.equipos ?? []) {
        const estructura = normalizaEstructura(e.estructura ?? "");
        if (!estructura) continue;
        /* `sitio` nunca lleva porteros (van aparte desde el 16/11): n = jugadores de campo, como en el desplegable. */
        const n = Object.values(t.sitio ?? {}).filter((d) => d === e.id).length;
        if (n < 2) continue;
        const m = cuenta.get(n) ?? new Map<string, UsoEstructura>();
        cuenta.set(n, m);
        const u = m.get(estructura) ?? { estructura, veces: 0, ultima: "" };
        u.veces++;
        if (fecha > u.ultima) u.ultima = fecha;
        m.set(estructura, u);
      }
    }
  }
  const salida: UsoEstructuras = new Map();
  for (const [n, m] of cuenta)
    salida.set(
      n,
      [...m.values()].sort(
        (a, b) => b.veces - a.veces || b.ultima.localeCompare(a.ultima),
      ),
    );
  return salida;
}

/** Los dibujos usados con `jugadores` en el equipo, de más a menos. */
export const masUsadas = (uso: UsoEstructuras, jugadores: number) =>
  uso.get(jugadores) ?? [];

/** El dibujo de la lista cuyos huecos de campo son justo `jugadores` (con portero, el primero de su tamaño). */
export function estructuraDeCampo(jugadores: number) {
  if (jugadores >= 10) return "1-4-3-3";
  return (
    ESTRUCTURAS.find((e) => e.portero && huecosDeCampo(e.valor) === jugadores)
      ?.valor ?? estructuraPara(jugadores + 1)
  );
}

/** La que toca por defecto: la más usada con ese número; si nunca se usó, la de la lista que cuadra con sus huecos de campo. */
export function estructuraPreferida(uso: UsoEstructuras, jugadores: number) {
  return (
    masUsadas(uso, jugadores)[0]?.estructura ??
    estructuraDeCampo(jugadores || 7)
  );
}

/** ¿El dibujo cuadra con el equipo? Sus huecos de campo son los jugadores que tiene. */
export const cuadraCon = (estructura: string | undefined, jugadores: number) =>
  Boolean(estructura) && huecosDeCampo(estructura) === jugadores;

/**
 * Tras proponer equipos, cambiar su número o encender «con estructura»: cada
 * equipo sin dibujo, o con uno que ya no cuadra con los jugadores que tiene,
 * recibe el más usado para su tamaño. El que cuadra se respeta (puede ser
 * elegido a mano). Con `antes` (la tarea antes del cambio), el equipo que
 * sigue con los mismos jugadores conserva su dibujo aunque no cuadre: lo
 * escogió alguien así. Sin jugadores todavía, se deja como está (o el de 10).
 */
export function conEstructurasPreferidas(
  tarea: TareaEquipos,
  uso: UsoEstructuras,
  antes?: TareaEquipos,
): TareaEquipos {
  if (!tarea.conEstructura) return tarea;
  const tamanoAntes = (id: string) =>
    antes ? Object.values(antes.sitio).filter((d) => d === id).length : -1;
  let cambia = false;
  const equipos = tarea.equipos.map((e) => {
    const n = Object.values(tarea.sitio).filter((d) => d === e.id).length;
    if (e.estructura && n > 0 && tamanoAntes(e.id) === n) return e;
    if (!n) {
      if (e.estructura) return e;
      cambia = true;
      return { ...e, estructura: estructuraPreferida(uso, 10) };
    }
    if (cuadraCon(e.estructura, n)) return e;
    const estructura = estructuraPreferida(uso, n);
    if (normalizaEstructura(e.estructura ?? "") === estructura) return e;
    cambia = true;
    /* Dibujo nuevo: los huecos y puntos de antes eran de otro. */
    return {
      ...e,
      estructura,
      orden: undefined,
      posiciones: undefined,
      pares: undefined,
      autoOrden: undefined,
    };
  });
  return cambia ? { ...tarea, equipos } : tarea;
}

"use client";

/**
 * LO ELEGIDO, COMPARTIDO ENTRE LECTURAS (10/11/2026).
 *
 * «Un equipo de un vistazo» junta tres lecturas (de un vistazo con Wyscout,
 * jornada a jornada y sus remates con Opta). Cada una tenía su propio
 * selector de equipo y, al pasar de una a otra, se volvía al próximo rival.
 * Aquí se guarda el último equipo elegido —por su nombre, porque los ids de
 * Opta y los nombres de Wyscout no son los mismos— para que la lectura
 * siguiente abra con él. Vive lo que la pestaña: no se guarda en ningún sitio.
 */

import { useSyncExternalStore } from "react";

let equipo = "";
const avisos = new Set<() => void>();

export function ponEquipoElegido(nombre: string) {
  if (nombre === equipo) return;
  equipo = nombre;
  avisos.forEach((f) => f());
}

const suscribe = (f: () => void) => {
  avisos.add(f);
  return () => {
    avisos.delete(f);
  };
};

/** El último equipo elegido en cualquiera de las lecturas («» si ninguno). */
export function useEquipoElegido(): string {
  return useSyncExternalStore(
    suscribe,
    /* Sin elección aún, el `?equipo=` del enlace (17/11/2026): la portada abre así «Un equipo de un vistazo» aunque sea en otra pestaña. */
    () => equipo || (typeof window === "undefined" ? "" : (new URLSearchParams(window.location.search).get("equipo") ?? "")),
    () => "",
  );
}

/*
| EL PARTIDO PEDIDO PARA «NUESTROS REMATES» (27/12/2026, jueces de fútbol: «Ver
| nuestros remates» de las tres claves llevaba a los remates de la temporada).
| La clave lo deja aquí antes de cambiar de área y los remates abren con ese
| partido elegido en su selector «Partido». Se lee una vez al montar.
*/
let partidoRemates = "";
export function ponPartidoRemates(clave: string) {
  partidoRemates = clave;
}
export function partidoRematesPedido(): string {
  return partidoRemates;
}

"use client";

/*
| «MI LISTA» DEL BUSCADOR (04/12/2026): los jugadores marcados con la
| estrella, con una nota libre. Vive en este aparato (localStorage,
| «buscador:lista:v1») y se lee con useSyncExternalStore, como
| lib/module-usage.ts, para no tocar localStorage en el render del servidor.
| Se guarda una foto del jugador (nombre, equipo, liga…) para que se vea aunque
| los filtros de ahora no lo saquen.
*/

import { useMemo, useSyncExternalStore } from "react";

import type { Jugador } from "@/lib/buscador/modelo";

const CLAVE = "buscador:lista:v1";

export type Guardado = { id: string; nombre: string; equipo: string; liga: string; ligaCorto: string; posicion: string; edad: number | null; min: number; nota: string; anadido: string };

const oyentes = new Set<() => void>();
function suscribe(aviso: () => void) {
  oyentes.add(aviso);
  window.addEventListener("storage", aviso);
  return () => {
    oyentes.delete(aviso);
    window.removeEventListener("storage", aviso);
  };
}
function lee() {
  try {
    return localStorage.getItem(CLAVE) ?? "[]";
  } catch {
    return "[]";
  }
}
const vacio = () => "[]";

function parsea(raw: string): Guardado[] {
  try {
    const x = JSON.parse(raw);
    return Array.isArray(x) ? x.filter((g) => g && typeof g.id === "string") : [];
  } catch {
    return [];
  }
}

/** Devuelve si se ha podido guardar (revisión 04/12: en modo privado o sin sitio avisaba «guardado» sin estarlo). */
function escribe(lista: Guardado[]): boolean {
  let ok = true;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista));
  } catch {
    ok = false;
  }
  oyentes.forEach((o) => o());
  return ok;
}

/** El día de aquí (no el de UTC: de 0 a 2 h salía el de ayer). */
export const hoyLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function useListaCorta() {
  const raw = useSyncExternalStore(suscribe, lee, vacio);
  const lista = useMemo(() => parsea(raw), [raw]);
  const ids = useMemo(() => new Set(lista.map((g) => g.id)), [lista]);
  return { lista, ids };
}

/** Pone o quita la estrella. «guardado»: si queda en la lista; «ok»: si se ha podido escribir. */
export function conmutaGuardado(j: Jugador): { guardado: boolean; ok: boolean } {
  const lista = parsea(lee());
  if (lista.some((g) => g.id === j.id)) return { guardado: false, ok: escribe(lista.filter((g) => g.id !== j.id)) };
  return { guardado: true, ok: escribe([...lista, { id: j.id, nombre: j.nombre, equipo: j.equipo, liga: j.liga, ligaCorto: j.ligaCorto, posicion: j.posicion, edad: j.edad, min: j.min, nota: "", anadido: hoyLocal() }]) };
}

export function quitaGuardado(id: string) {
  escribe(parsea(lee()).filter((g) => g.id !== id));
}

export function notaGuardado(id: string, nota: string) {
  escribe(parsea(lee()).map((g) => (g.id === id ? { ...g, nota: nota.slice(0, 1000) } : g)));
}

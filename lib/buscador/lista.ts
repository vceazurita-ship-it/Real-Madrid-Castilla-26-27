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

function escribe(lista: Guardado[]) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(lista));
  } catch {
    /* Modo privado o sin sitio: la lista no se guarda, pero la pantalla sigue. */
  }
  oyentes.forEach((o) => o());
}

export function useListaCorta() {
  const raw = useSyncExternalStore(suscribe, lee, vacio);
  const lista = useMemo(() => parsea(raw), [raw]);
  const ids = useMemo(() => new Set(lista.map((g) => g.id)), [lista]);
  return { lista, ids };
}

/** Pone o quita la estrella. Devuelve true si queda guardado. */
export function conmutaGuardado(j: Jugador): boolean {
  const lista = parsea(lee());
  if (lista.some((g) => g.id === j.id)) {
    escribe(lista.filter((g) => g.id !== j.id));
    return false;
  }
  escribe([...lista, { id: j.id, nombre: j.nombre, equipo: j.equipo, liga: j.liga, ligaCorto: j.ligaCorto, posicion: j.posicion, edad: j.edad, min: j.min, nota: "", anadido: new Date().toISOString().slice(0, 10) }]);
  return true;
}

export function quitaGuardado(id: string) {
  escribe(parsea(lee()).filter((g) => g.id !== id));
}

export function notaGuardado(id: string, nota: string) {
  escribe(parsea(lee()).map((g) => (g.id === id ? { ...g, nota: nota.slice(0, 1000) } : g)));
}

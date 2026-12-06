"use client";

/**
 * LA PÍLDORA DE AVISOS (06/12/2026, segunda vuelta de expertos: «los avisos
 * flotantes tapan cabeceras, selectores y tarjetas» en casi todas las áreas).
 *
 * Lo que no responde a algo que se acabe de hacer en esta pantalla (un vídeo
 * pendiente de volver a montar, un encargo del ordenador del club que ha
 * terminado, un análisis externo de ABP nuevo) ya no sale como tarjeta encima
 * del contenido: se apunta aquí y lo enseña una píldora pequeña abajo a la
 * izquierda (components/ui/PildoraAvisos.tsx) que se despliega al tocarla.
 * Vive en memoria mientras la pestaña está abierta; cerrar uno lo quita.
 */

import { useSyncExternalStore } from "react";

export type AvisoPildora = {
  /** Lo identifica: el mismo id dos veces no se repite. */
  id: string;
  titulo: string;
  texto?: string;
  /** A dónde lleva «Ver». */
  href?: string;
  tono: "ok" | "aviso" | "error";
};

let lista: AvisoPildora[] = [];
const oyentes = new Set<() => void>();

const avisa = () => oyentes.forEach((o) => o());

export function ponEnPildora(aviso: AvisoPildora) {
  lista = [aviso, ...lista.filter((a) => a.id !== aviso.id)].slice(0, 12);
  avisa();
}

export function quitaDePildora(id?: string) {
  lista = id ? lista.filter((a) => a.id !== id) : [];
  avisa();
}

const suscribe = (o: () => void) => {
  oyentes.add(o);
  return () => {
    oyentes.delete(o);
  };
};

const VACIA: AvisoPildora[] = [];

export function useAvisosPildora() {
  return useSyncExternalStore(
    suscribe,
    () => lista,
    () => VACIA,
  );
}

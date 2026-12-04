/*
| CSV DEL BUSCADOR (04/12/2026): lo que se ve, para abrirlo en Excel en
| castellano: separador «;», decimales con coma y BOM para que lea los acentos.
*/

import { META, METRICAS_EQUIPO, PERFILES, puestoEs, type Resultado, type ResultadoEquipo } from "@/lib/buscador/modelo";

type Celda = string | number | null | undefined;

const celda = (x: Celda, dec = 1) => {
  if (x == null || (typeof x === "number" && !Number.isFinite(x))) return "";
  const t = typeof x === "number" ? x.toLocaleString("es-ES", { maximumFractionDigits: dec, useGrouping: false }) : String(x);
  return /[;"\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

export function aCsv(cabecera: string[], filas: Celda[][], dec = 1) {
  return "﻿" + [cabecera.map((c) => celda(c)), ...filas.map((f) => f.map((x) => celda(x, dec)))].map((f) => f.join(";")).join("\r\n");
}

/** Descarga el texto como archivo (se llama desde un clic, nunca en el render). */
export function descarga(nombre: string, texto: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Jugadores: datos, índice, bloques (percentil) y las métricas de los perfiles que salen (valor por 90′ o %). */
export function csvJugadores(lista: Resultado[], parecido?: Map<string, number>) {
  const roles = [...new Set(lista.map((r) => r.j.rol).filter(Boolean))];
  const bloques = [...new Map(roles.flatMap((rol) => PERFILES[rol!].map((b) => [b.k, b.nombre] as const))).entries()];
  const metricas = [...new Set(roles.flatMap((rol) => PERFILES[rol!].flatMap((b) => b.metricas.map(([k]) => k))))];
  const cab = [
    "Puesto en la lista",
    "Jugador",
    "Equipo",
    "Liga",
    "Puesto",
    "Edad",
    "Minutos",
    "Partidos",
    "Pie",
    "Índice",
    "Índice sin ajustar",
    ...(parecido ? ["Parecido (%)"] : []),
    ...bloques.map(([, n]) => `${n} (percentil)`),
    ...metricas.map((k) => META.get(k)?.nombre ?? k),
  ];
  const filas = lista.map((r, i) => [
    i + 1,
    r.j.nombre,
    r.j.equipo,
    r.j.ligaCorto,
    puestoEs(r.j.posicion.split(",")[0]),
    r.j.edad,
    r.j.min,
    r.j.pj,
    r.j.pie,
    r.ajustado,
    r.indice,
    ...(parecido ? [parecido.has(r.j.id) ? parecido.get(r.j.id)! * 100 : null] : []),
    ...bloques.map(([k]) => r.bloques.find((b) => b.k === k)?.p ?? null),
    ...metricas.map((k) => r.j.v[k] ?? null),
  ]);
  return aCsv(cab, filas, 2);
}

export function csvEquipos(lista: ResultadoEquipo[]) {
  const perfiles = lista[0]?.perfiles ?? [];
  const metricas = Object.keys(lista[0]?.v ?? {});
  const cab = ["Puesto en la lista", "Equipo", "Liga", "Partidos", "Índice", "Índice sin ajustar", ...perfiles.map((p) => `${p.nombre} (percentil)`), ...metricas.map((k) => METRICAS_EQUIPO.find((m) => m.id === k)?.nombre ?? k)];
  const filas = lista.map((r, i) => [i + 1, r.nombre, r.ligaCorto, r.pj, r.ajustado, r.indice, ...perfiles.map((p) => r.perfiles.find((x) => x.k === p.k)?.p ?? null), ...metricas.map((k) => r.v[k] ?? null)]);
  return aCsv(cab, filas, 2);
}

/** El nombre del archivo con la fecha del día (en el clic). */
export const nombreArchivo = (base: string) => {
  const d = new Date();
  return `${base}-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.csv`;
};

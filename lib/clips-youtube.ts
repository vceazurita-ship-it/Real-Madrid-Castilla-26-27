/**
 * SUBIR EL VÍDEO DE UN JUGADOR RIVAL A NUESTRO CANAL (29/11/2026).
 *
 * Petición del analista: «que lo pueda subir directamente a nuestro canal de
 * YouTube, a la lista de reproducción de ese rival, con el formato nombre
 * equipo rival "-" dorsal y nombre del jugador, y se conecte directamente a la
 * ficha individual de Plantillas rivales del jugador en el enlace de YouTube».
 *
 * Aquí sólo las decisiones, sin red: qué fila de la hoja de plantillas rivales
 * es ese jugador de Opta, cómo se titula el vídeo, a qué lista va (la casada a
 * mano en `youtube-listas-rivales`, la que se parezca por nombre o una nueva
 * «<EQUIPO> INDIVIDUAL», que es como se llaman en el canal) y cómo queda la
 * fila con el enlace (campo VIDEO, el «Vídeo de YouTube» de la ficha). Se
 * prueba en Node sin subir nada.
 */

import { casaNombre } from "@/lib/data-analisis/once";
import { casaEquipo } from "@/lib/opta-eventos";
import { buscaLista, desnuda, type ListaCanal, type ListasRivales } from "@/lib/rivals/youtube-listas";

/** Una fila de la hoja RIVALES tal como la da /api/rivals?action=rivalesPlantillas. */
export type FilaRival = Record<string, unknown>;

export type FichaRival = { id: string; nombre: string; dorsal: string; equipo: string; fila: FilaRival };

const texto = (v: unknown) => String(v ?? "").trim();

export const nombreDeFila = (f: FilaRival) => texto(f["NOMBRE DEPORTIVO"]) || texto(f.JUGADOR);

function aFicha(f: FilaRival): FichaRival {
  const dorsal = texto(f.DORSAL);
  return { id: texto(f.ID_JUGADOR), nombre: nombreDeFila(f), dorsal: /^\d{1,3}$/.test(dorsal) ? dorsal : "", equipo: texto(f.NOMBRE_EQUIPO), fila: f };
}

/** Los equipos de la hoja. */
export const equiposDeHoja = (filas: FilaRival[]) => [...new Set(filas.map((f) => texto(f.NOMBRE_EQUIPO)).filter(Boolean))];

/** El equipo de la hoja que es ese equipo de Opta (o null). */
export function equipoDeHoja(equipoOpta: string, filas: FilaRival[]) {
  const equipos = equiposDeHoja(filas);
  return casaEquipo(equipoOpta, equipos.map((e) => ({ teamId: e, equipo: e })));
}

/** Los jugadores de ese equipo en la hoja, por dorsal. */
export function plantillaDe(equipoHoja: string, filas: FilaRival[]): FichaRival[] {
  return filas
    .filter((f) => texto(f.NOMBRE_EQUIPO) === equipoHoja && texto(f.ID_JUGADOR))
    .map(aFicha)
    .sort((a, b) => (Number(a.dorsal) || 999) - (Number(b.dorsal) || 999) || a.nombre.localeCompare(b.nombre));
}

/**
 * La ficha de un jugador de Opta en la hoja: el equipo por nombre y el
 * jugador por nombre (sin tildes, y si no, por un apellido que deje uno solo:
 * casaNombre). Con duda, null: se elige a mano.
 */
export function casaFichaRival(nombreOpta: string, equipoOpta: string, filas: FilaRival[]): FichaRival | null {
  const equipo = equipoDeHoja(equipoOpta, filas);
  if (!equipo) return null;
  const suyos = plantillaDe(equipo, filas);
  const porDeportivo = casaNombre(nombreOpta, suyos, (f) => f.nombre);
  if (porDeportivo) return porDeportivo;
  const porCompleto = casaNombre(nombreOpta, suyos, (f) => texto(f.fila.JUGADOR));
  if (porCompleto) return porCompleto;
  /*
  | Al revés: Opta abrevia («D. Martínez») y la hoja no. Los que casan por
  | apellido y, si son varios, el único cuyo nombre empieza por esa inicial.
  */
  const opta = [nombreOpta];
  const inversos = suyos.filter((f) => casaNombre(f.nombre, opta, (x) => x) || casaNombre(texto(f.fila.JUGADOR), opta, (x) => x));
  if (inversos.length === 1) return inversos[0];
  const inicial = /^([a-z])\.?\s/.exec(desnuda(nombreOpta))?.[1];
  const conInicial = inicial ? inversos.filter((f) => desnuda(f.nombre).startsWith(inicial)) : [];
  return conInicial.length === 1 ? conInicial[0] : null;
}

/** «Real Jaén - 9 Juanma» (sin dorsal, «Real Jaén - Juanma»). */
export function tituloYoutube(f: Pick<FichaRival, "equipo" | "dorsal" | "nombre">) {
  return `${f.equipo.trim()} - ${[f.dorsal.trim(), f.nombre.trim()].filter(Boolean).join(" ")}`.replace(/[<>]/g, "").slice(0, 100);
}

export function descripcionYoutube(f: Pick<FichaRival, "equipo" | "nombre">, segundos?: number) {
  return [
    `${f.nombre} (${f.equipo}): sus fortalezas y los rasgos de su puesto, con sus acciones de los últimos partidos (vídeo de Opta).`,
    segundos ? `Duración: ${Math.floor(segundos / 60)}:${String(Math.round(segundos % 60)).padStart(2, "0")}.` : "",
    "RMCF Castilla · Análisis del rival",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Como se llaman las listas por rival en el canal: «CD TERUEL INDIVIDUAL». */
export const nombreListaNueva = (equipo: string) => `${equipo.trim().toUpperCase()} INDIVIDUAL`;

/** La clave con la que Scout individual guarda la lista casada a mano (components/rivals/VideosDelCanal.tsx). */
export const claveListaEquipo = (equipo: string) => desnuda(equipo).replace(/\s+/g, "-");

export type ListaElegida = { id: string; nombre: string; como: "a-mano" | "por-nombre" } | { crear: string; como: "nueva" };

/**
 * A qué lista va: la casada a mano para ese rival (si sigue existiendo y no es
 * «Ninguna»), la que se parezca por nombre (las listas de jornada «J12 · …»
 * no: son del colectivo) o una nueva «<EQUIPO> INDIVIDUAL».
 */
export function eligeLista(listas: ListaCanal[], equipo: string, casadas?: ListasRivales | null): ListaElegida {
  const aMano = casadas?.porEquipo?.[claveListaEquipo(equipo)];
  const puesta = aMano ? listas.find((l) => l.id === aMano) : null;
  if (puesta) return { id: puesta.id, nombre: puesta.nombre, como: "a-mano" };
  const exacta = listas.find((l) => desnuda(l.nombre) === desnuda(nombreListaNueva(equipo)));
  if (exacta) return { id: exacta.id, nombre: exacta.nombre, como: "por-nombre" };
  /* Primero las que se llaman «… INDIVIDUAL»; luego cualquiera que no sea de una jornada. */
  const sinJornada = listas.filter((l) => !/^\s*j\s*\d+\b/i.test(l.nombre));
  const parecida = buscaLista(sinJornada.filter((l) => /individual/i.test(l.nombre)), equipo) ?? buscaLista(sinJornada, equipo);
  if (parecida) return { id: parecida.id, nombre: parecida.nombre, como: "por-nombre" };
  return { crear: nombreListaNueva(equipo), como: "nueva" };
}

/** La fila de la ficha con el enlace de YouTube puesto (lo que se manda a guardarRivalJugador). */
export const filaConVideo = (fila: FilaRival, url: string): FilaRival => ({ ...fila, VIDEO: url });

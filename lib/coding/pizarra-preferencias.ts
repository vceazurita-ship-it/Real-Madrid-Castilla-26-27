/**
 * CODING · las preferencias de la pizarra de vídeo (02/01/2027).
 *
 * Lo que no es de un dibujo sino de cómo pinta el analista —«Animar dibujos»,
 * las paletas, la letra y el fondo de los rótulos, la marca de agua, los aros
 * de «Unir jugadores», el último relleno elegido— se guarda en el navegador
 * (`localStorage`), no en la sesión: así vale para todos los partidos y no
 * cambia lo que ve otro analista con la misma sesión abierta.
 *
 * Es un almacén mínimo para `useSyncExternalStore`: leerlo en el render es
 * puro (la instantánea sólo cambia cuando se escribe), y el montaje del
 * vídeo, que corre fuera de React, lo lee con `leePreferenciasPizarra()`.
 */
import { useSyncExternalStore } from "react";

import {
  PALETAS_TEL,
  PREFERENCIAS_TEL,
  type PaletaTel,
  type PreferenciasTel,
} from "@/lib/coding/telestracion";

const CLAVE = "coding:pizarra:preferencias";

let cache: PreferenciasTel | null = null;
const oyentes = new Set<() => void>();

function sana(crudo: unknown): PreferenciasTel {
  if (!crudo || typeof crudo !== "object") return PREFERENCIAS_TEL;

  const dato = crudo as Partial<PreferenciasTel>;
  const base = PREFERENCIAS_TEL;
  const de = <T,>(valor: unknown, validos: readonly T[], respaldo: T): T =>
    validos.includes(valor as T) ? (valor as T) : respaldo;

  const propias: PaletaTel[] = Array.isArray(dato.paletasPropias)
    ? dato.paletasPropias
        .filter((una) => una && typeof una === "object" && typeof una.id === "string")
        .map((una) => ({
          id: una.id,
          nombre: typeof una.nombre === "string" ? una.nombre : "Mi paleta",
          colores: Array.isArray(una.colores)
            ? una.colores.filter((color): color is string => typeof color === "string").slice(0, 10)
            : [],
        }))
    : [];

  return {
    animar: typeof dato.animar === "boolean" ? dato.animar : base.animar,
    conoAnimado: typeof dato.conoAnimado === "boolean" ? dato.conoAnimado : base.conoAnimado,
    conoLineas: typeof dato.conoLineas === "boolean" ? dato.conoLineas : base.conoLineas,
    paleta: typeof dato.paleta === "string" ? dato.paleta : base.paleta,
    paletasPropias: propias,
    letra: de(dato.letra, ["club", "app", "sistema", "serif"] as const, base.letra),
    rotuloFondo: de(dato.rotuloFondo, ["oscuro", "ninguno", "color"] as const, base.rotuloFondo),
    rotuloBorde: typeof dato.rotuloBorde === "boolean" ? dato.rotuloBorde : base.rotuloBorde,
    marca: typeof dato.marca === "boolean" ? dato.marca : base.marca,
    marcaEsquina: de(dato.marcaEsquina, ["si", "sd", "ii", "id"] as const, base.marcaEsquina),
    aros: de(dato.aros, ["tv", "foco"] as const, base.aros),
    aroColor: typeof dato.aroColor === "string" ? dato.aroColor : base.aroColor,
    rellenoEstilo: de(
      dato.rellenoEstilo,
      ["sombra", "rayado", "borde", "foco"] as const,
      base.rellenoEstilo,
    ),
    borde: typeof dato.borde === "boolean" ? dato.borde : base.borde,
  };
}

/** Lo guardado en este navegador (o lo de partida). Vale fuera de React. */
export function leePreferenciasPizarra(): PreferenciasTel {
  if (cache) return cache;

  if (typeof window === "undefined") return PREFERENCIAS_TEL;

  try {
    const crudo = window.localStorage.getItem(CLAVE);

    cache = sana(crudo ? JSON.parse(crudo) : null);
  } catch {
    cache = PREFERENCIAS_TEL;
  }

  return cache;
}

/** Cambia una o varias preferencias y avisa a quien las esté enseñando. */
export function cambiaPreferenciasPizarra(cambios: Partial<PreferenciasTel>) {
  cache = { ...leePreferenciasPizarra(), ...cambios };

  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(cache));
  } catch {
    /* Navegación privada o almacén lleno: vale para esta pestaña y ya. */
  }

  oyentes.forEach((avisa) => avisa());
}

function suscribe(avisa: () => void) {
  oyentes.add(avisa);

  /* Otra pestaña cambió las preferencias: se releen. */
  const deFuera = (evento: StorageEvent) => {
    if (evento.key !== CLAVE) return;

    cache = null;
    avisa();
  };

  window.addEventListener("storage", deFuera);

  return () => {
    oyentes.delete(avisa);
    window.removeEventListener("storage", deFuera);
  };
}

const enServidor = () => PREFERENCIAS_TEL;

export function usePreferenciasPizarra(): PreferenciasTel {
  return useSyncExternalStore(suscribe, leePreferenciasPizarra, enServidor);
}

/** Todas las paletas: las de fábrica y las propias. */
export function paletasDe(prefs: PreferenciasTel): PaletaTel[] {
  return [...PALETAS_TEL, ...prefs.paletasPropias];
}

/** La paleta activa (o la clásica si la elegida ya no existe). */
export function paletaActiva(prefs: PreferenciasTel): PaletaTel {
  return paletasDe(prefs).find((una) => una.id === prefs.paleta) ?? PALETAS_TEL[0];
}

/** Añade un color a «Mi paleta» (la crea si hace falta) y la deja elegida. */
export function anadeColorPropio(color: string) {
  const prefs = leePreferenciasPizarra();
  const mia = prefs.paletasPropias.find((una) => una.id === "propia");
  const colores = [...(mia?.colores ?? []).filter((uno) => uno.toLowerCase() !== color.toLowerCase()), color].slice(-10);

  const propias = mia
    ? prefs.paletasPropias.map((una) => (una.id === "propia" ? { ...una, colores } : una))
    : [...prefs.paletasPropias, { id: "propia", nombre: "Mi paleta", colores }];

  cambiaPreferenciasPizarra({ paletasPropias: propias, paleta: "propia" });
}

/** Vacía «Mi paleta». */
export function vaciaPaletaPropia() {
  const prefs = leePreferenciasPizarra();

  cambiaPreferenciasPizarra({
    paletasPropias: prefs.paletasPropias.filter((una) => una.id !== "propia"),
    paleta: prefs.paleta === "propia" ? "clasica" : prefs.paleta,
  });
}

/**
 * La familia de los rótulos tal y como la quiere `ctx.font`.
 *
 * La del club llega de `next/font` (con hash) y la trae quien llama; la de la
 * app (Geist) se lee del `body`, así que esto se llama en el bucle de pintado
 * o en un manejador, nunca en el render.
 */
export function familiaDeLetra(letra: PreferenciasTel["letra"], familiaClub: string): string {
  if (letra === "sistema") return "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  if (letra === "serif") return "Georgia, 'Times New Roman', serif";

  if (letra === "app" && typeof document !== "undefined") {
    const deLaApp = getComputedStyle(document.body).fontFamily;

    if (deLaApp) return deLaApp;
  }

  return familiaClub;
}

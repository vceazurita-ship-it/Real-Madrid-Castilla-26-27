"use client";

/**
 * Condicional (03/12/2026): el GPS del partido por momentos del juego. La
 * pantalla vive en `components/condicional/PantallaCondicional.tsx` y los datos
 * los escribe `scripts/condicional/gps-partido.mjs`.
 */

import { PantallaCondicional } from "@/components/condicional/PantallaCondicional";

export default function CondicionalPage() {
  return <PantallaCondicional />;
}

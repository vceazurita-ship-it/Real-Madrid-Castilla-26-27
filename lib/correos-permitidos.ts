/**
 * ¿SALE ESTE CORREO AUTOMÁTICO? · lado servidor de la web (25/12/2026).
 *
 * El gemelo de scripts/correo-permitido.cjs para las rutas de la app: lee
 * `ajustes:correos` (Ajustes → «Correos automáticos») con 5 minutos de
 * memoria. Seguro por defecto: sin documento, con la lista vacía o si la base
 * no contesta, NO sale. Al guardar desde Ajustes se olvida la memoria
 * (`olvidaCorreosPermitidos`), así el cambio vale en el acto en este proceso.
 */

import { readDoc } from "@/lib/docStore";
import { CLAVE_AJUSTES_CORREOS, normalizaActivos, type DocCorreos } from "@/lib/correos-automaticos";

const MEMORIA_MS = 5 * 60_000;

let memoria: { activos: string[]; hasta: number } | null = null;

/** Los tipos encendidos; lanza si la base no contesta. */
export async function correosActivos(): Promise<{ activos: string[]; actualizado: string | null }> {
  const { data } = await readDoc<DocCorreos>(CLAVE_AJUSTES_CORREOS);
  const activos = normalizaActivos(data?.activos);

  memoria = { activos, hasta: Date.now() + MEMORIA_MS };

  return { activos, actualizado: typeof data?.actualizado === "string" ? data.actualizado : null };
}

/**
 * Igual que `correoPermitido`, pero distingue «apagado» (false) de «no se ha
 * podido leer la base» (null). Lo usa /api/correos/permitido para contestar
 * 503 y que el Apps Script reintente en vez de saltarse el envío.
 */
export async function correoPermitidoOIncierto(tipo: string): Promise<boolean | null> {
  try {
    if (!memoria || Date.now() >= memoria.hasta) await correosActivos();

    return memoria?.activos.includes(tipo) ?? false;
  } catch (error) {
    console.error(`[correos] no se ha podido leer Ajustes para «${tipo}»`, error);

    return null;
  }
}

/** ¿Está encendido el correo automático `tipo`? Ante la duda, no. */
export async function correoPermitido(tipo: string): Promise<boolean> {
  return (await correoPermitidoOIncierto(tipo)) === true;
}

export function olvidaCorreosPermitidos() {
  memoria = null;
}

export const frasePara = (tipo: string) => `correo automático «${tipo}» desactivado en Ajustes: no se envía`;

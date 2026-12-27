/**
 * LA VERSIÓN VIGENTE DEL CÓDIGO DE JUGADORES (sacada de proxy.ts el 27/12/2026
 * para que la use también lib/acceso/guardia.ts: una sola regla).
 *
 * Con 5 minutos de memoria: al cambiar el código en Ajustes, las sesiones
 * viejas caen en ≤ 5 min. `undefined` = aún no se ha podido leer (base caída
 * en un arranque en frío): no se echa a nadie.
 */
import { readDoc } from "@/lib/docStore";

let version: { valor: string | null | undefined; hasta: number } = { valor: undefined, hasta: 0 };

export async function versionVigente(): Promise<string | null | undefined> {
  if (Date.now() < version.hasta) return version.valor;
  try {
    const { data } = await readDoc<{ jugadores?: { version?: string } }>("secreto:acceso");
    version = { valor: data?.jugadores?.version ?? null, hasta: Date.now() + 5 * 60_000 };
  } catch {
    /* Sin base de datos no se echa a nadie: se vuelve a mirar en un minuto. */
    version = { valor: version.valor, hasta: Date.now() + 60_000 };
  }
  return version.valor;
}

/**
 * ¿Sigue valiendo la sesión de jugador con esta versión? Código cambiado o
 * quitado en Ajustes: no. Si no se sabe (la base no contesta), sí: 21/11/2026,
 * la reserva se cae a ratos.
 */
export function jugadorSigueValiendo(suya: string | null, vigente: string | null | undefined) {
  return !(vigente !== undefined && (!vigente || (suya && suya !== vigente)));
}

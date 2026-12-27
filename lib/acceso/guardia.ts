/**
 * LA PUERTA, OTRA VEZ, DENTRO DE CADA RUTA (27/12/2026, radar semanal h3).
 *
 * proxy.ts decide quién pasa; esto repite la MISMA decisión dentro de la ruta,
 * por si un día el proxy no corre (un cambio de `matcher`, un fallo de Next
 * como los de 2025) y una ruta que escribe o que da datos de jugadores queda
 * abierta. No hay reglas nuevas: usa las funciones del proxy (rutaPublica,
 * esInterna, rolDe, leeSesionJugador, apiVetadaJugador, versionVigente) y la
 * de lib/admin/sesion.ts para distinguir al administrador. Ningún secreto se
 * firma ni se lee aquí.
 *
 *   const corte = await exigeSesion(request);
 *   if (corte) return corte;
 *
 * Por defecto el jugador entra donde le deja rutas.ts (lo que su lista negra
 * no veta); `{ jugador: false }` lo echa siempre y `{ jugador: true }` lo deja
 * siempre. Las máquinas con `x-plataforma-interna` pasan, como en el proxy.
 *
 * Sólo servidor.
 */
import { NextResponse } from "next/server";

import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";
import { apiVetadaJugador, rutaPublica } from "@/lib/acceso/rutas";
import { CABECERA_INTERNA, COOKIE_JUGADOR, esInterna, leeSesionJugador, rolDe } from "@/lib/acceso/sesion";
import { jugadorSigueValiendo, versionVigente } from "@/lib/acceso/version-vigente";

export type Sesion = { tipo: "admin" | "staff" | "jugador" | "interna" };

type LectorCookies = { get(nombre: string): { value: string } | undefined };

/** Un `Request` cualquiera o un `NextRequest` (que ya trae `cookies`). */
type Peticion = Request & { cookies?: LectorCookies };

/* Para un Request sin `cookies`: se lee la cabecera a mano (sin tocar el cuerpo). */
function cookiesDe(req: Peticion): LectorCookies {
  if (req.cookies && typeof req.cookies.get === "function") return req.cookies;
  const mapa = new Map<string, string>();
  for (const trozo of (req.headers.get("cookie") ?? "").split(";")) {
    const i = trozo.indexOf("=");
    if (i <= 0) continue;
    const nombre = trozo.slice(0, i).trim();
    if (!mapa.has(nombre)) {
      let valor = trozo.slice(i + 1).trim();
      try {
        valor = decodeURIComponent(valor);
      } catch {
        /* se queda tal cual */
      }
      mapa.set(nombre, valor);
    }
  }
  return { get: (nombre) => (mapa.has(nombre) ? { value: mapa.get(nombre)! } : undefined) };
}

/** Quién pide, con las mismas comprobaciones que proxy.ts. `null` = nadie. */
export async function sesionDe(req: Peticion): Promise<Sesion | null> {
  if (esInterna(req.headers.get(CABECERA_INTERNA))) return { tipo: "interna" };

  const cookies = cookiesDe(req);
  const rol = rolDe(cookies);

  if (rol === "staff") return { tipo: esAdmin(cookies.get(COOKIE_ADMIN)?.value) ? "admin" : "staff" };

  if (rol === "jugador") {
    const suya = leeSesionJugador(cookies.get(COOKIE_JUGADOR)?.value);
    return jugadorSigueValiendo(suya, await versionVigente()) ? { tipo: "jugador" } : null;
  }

  return null;
}

/**
 * `null` si puede seguir; si no, la respuesta que hay que devolver (401 sin
 * sesión, 403 jugador donde no le toca), igual que la del proxy.
 */
export async function exigeSesion(req: Peticion, opciones: { jugador?: boolean } = {}): Promise<NextResponse | null> {
  const url = new URL(req.url);
  const metodo = req.method.toUpperCase();

  /* Lo que el proxy deja abierto a propósito sigue abierto. */
  if (rutaPublica(url.pathname, metodo, url.searchParams)) return null;

  const sesion = await sesionDe(req);

  if (!sesion) return NextResponse.json({ ok: false, error: "Hay que entrar en la plataforma." }, { status: 401 });

  if (sesion.tipo !== "jugador") return null;

  const vetada = opciones.jugador === undefined ? apiVetadaJugador(url.pathname, metodo, url.searchParams.get("key")) : !opciones.jugador;

  return vetada ? NextResponse.json({ ok: false, error: "Esto no está en el acceso de jugadores." }, { status: 403 }) : null;
}

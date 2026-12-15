import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { PuertaJugadoresRival } from "@/components/laboratorio/PuertaJugadoresRival";
import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";

/** SÓLO EL ADMINISTRADOR (15/12/2026), como «Gol explicado»: sin su sesión el contenido ni se manda. */
export default async function JugadaQueRompeLayout({ children }: { children: ReactNode }) {
  const almacen = await cookies();

  if (!esAdmin(almacen.get(COOKIE_ADMIN)?.value)) return <PuertaJugadoresRival titulo="La jugada que rompe" />;

  return children;
}

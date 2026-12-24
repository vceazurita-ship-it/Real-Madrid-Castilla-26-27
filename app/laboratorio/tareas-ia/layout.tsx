import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { PuertaJugadoresRival } from "@/components/laboratorio/PuertaJugadoresRival";
import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";

/** SÓLO EL ADMINISTRADOR (24/12/2026, «que solo lo vea yo»): sin su sesión el contenido ni se manda. */
export default async function CreadorTareasLayout({ children }: { children: ReactNode }) {
  const almacen = await cookies();

  if (!esAdmin(almacen.get(COOKIE_ADMIN)?.value)) return <PuertaJugadoresRival titulo="Creador de tareas" />;

  return children;
}

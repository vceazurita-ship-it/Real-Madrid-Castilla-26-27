import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { PuertaJugadoresRival } from "@/components/laboratorio/PuertaJugadoresRival";
import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";

/** SÓLO EL ADMINISTRADOR (13/12/2026): sin su sesión el contenido ni se manda. */
export default async function ReplicaLayout({ children }: { children: ReactNode }) {
  const almacen = await cookies();

  if (!esAdmin(almacen.get(COOKIE_ADMIN)?.value)) return <PuertaJugadoresRival titulo="Réplica del partido" />;

  return children;
}

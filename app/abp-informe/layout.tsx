import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";

/**
 * EL INFORME DE ABP OFENSIVO ES DEL ADMINISTRADOR (07/12/2026).
 *
 * El analista: «que sea una sección que sólo pueda ver yo con mi usuario». El
 * menú no la enseña a nadie más (`soloAdmin` en components/ui/sidebar.tsx) y,
 * por si alguien teclea la dirección, aquí se mira la sesión de administrador
 * en el servidor: sin ella, a Ajustes, donde se entra (como /obras).
 */
export default async function AbpInformeLayout({ children }: { children: ReactNode }) {
  const almacen = await cookies();

  if (!esAdmin(almacen.get(COOKIE_ADMIN)?.value)) redirect("/ajustes");

  return children;
}

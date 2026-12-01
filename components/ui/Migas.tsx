"use client";

/*
|--------------------------------------------------------------------------
| MIGAS DE PAN (01/12/2026, navegación; experto de usabilidad)
|--------------------------------------------------------------------------
|
| Dónde se está, en la línea dorada de la cabecera: «Próximo rival › Cómo
| juega › Real Jaén» o «Balón parado › ABP del partido › En contra». Sale del
| mismo menú (`SECCIONES`), así que no hay que mantenerla aparte. La sección
| lleva a su primera pantalla y la entrada a la suya; el rival sólo sale en
| las pantallas que saben de rivales (las de `conRivalEnUrl`).
|
| Sólo desde escritorio: en el móvil la tira de la sección (NavSeccion) ya
| dice lo mismo y no queda sitio.
*/

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { ChevronRight } from "lucide-react";
import { SECCIONES, rutasDe, type Entrada, type Seccion } from "@/components/ui/sidebar";
import { pantallaDeJugador } from "@/lib/acceso/rutas";
import { useEsJugador } from "@/hooks/useRolPlataforma";
import { conRivalEnUrl, rivalEnCursoActual, rivalEnCursoServidor, suscribeRivalEnCurso } from "@/lib/rivals/rival-en-curso";

/** La sección y la entrada de una ruta: la que casa entera o la más larga que la contiene. */
export function dondeEsta(ruta: string): { seccion: Seccion; entrada: Entrada; pestana: string } | null {
  let mejor: { seccion: Seccion; entrada: Entrada; href: string } | null = null;

  for (const seccion of SECCIONES) {
    if (seccion.titulo === "Inicio" || seccion.titulo === "En obras") continue;

    for (const entrada of seccion.entradas) {
      if (entrada.obras || !entrada.href.startsWith("/")) continue;

      for (const href of rutasDe(entrada)) {
        const casa = ruta === href || ruta.startsWith(`${href}/`);

        if (casa && (!mejor || href.length > mejor.href.length)) mejor = { seccion, entrada, href };
      }
    }
  }

  if (!mejor) return null;

  const pestana = (mejor.entrada.pestanas?.length ?? 0) > 1 ? (mejor.entrada.pestanas!.find((p) => p.href === mejor!.href)?.label ?? "") : "";

  return { seccion: mejor.seccion, entrada: mejor.entrada, pestana };
}

/** El nombre de una pantalla en el menú (01/12/2026): la entrada que la lleva (o su pestaña), o `siNo`. */
export function nombreEnMenu(ruta: string, siNo: string): string {
  for (const seccion of SECCIONES) {
    for (const entrada of seccion.entradas) {
      if (entrada.href === ruta) return entrada.label;

      const pestana = entrada.pestanas?.find((p) => p.href === ruta);

      if (pestana) return pestana.titulo;
    }
  }

  return siNo;
}

/*
| EL ANTETÍTULO (01/12/2026, experto de usabilidad): la línea dorada encima del
| título de cada pantalla dice la sección del menú donde está, sacada de la
| ruta, para que la pantalla se llame igual en el menú, en las migas y en su
| cabecera. Si la ruta no está en el menú, se queda el texto que se le pase.
*/

/** El nombre de la sección del menú de una ruta («Próximo rival»), o null si no está en el menú. */
export function seccionDeRuta(ruta: string): string | null {
  return dondeEsta(ruta)?.seccion.titulo ?? null;
}

/** «RMCF Castilla · <sección del menú>» de la pantalla actual; `siNo` si la ruta no está en el menú. */
export function useAntetitulo(siNo = "RMCF Castilla"): string {
  const ruta = usePathname() ?? "/";
  const seccion = seccionDeRuta(ruta);

  return seccion ? `RMCF Castilla · ${seccion}` : siNo;
}

/** El antetítulo como texto, para las cabeceras escritas a mano en cada página. */
export function Antetitulo({ siNo }: { siNo?: string }) {
  return <>{useAntetitulo(siNo)}</>;
}

export function Migas({ siNo = "" }: { siNo?: string }) {
  const ruta = usePathname() ?? "/";
  const rival = useSyncExternalStore(suscribeRivalEnCurso, rivalEnCursoActual, rivalEnCursoServidor);
  const esJugador = useEsJugador();
  const sitio = dondeEsta(ruta);

  if (!sitio) return <>{siNo}</>;

  const { seccion, entrada, pestana } = sitio;
  /* 01/12/2026 (repaso de bugs): un jugador sólo puede ir a sus pantallas; si la sección no tiene ninguna, la miga va sin enlace. */
  const puede = (href: string) => !esJugador || pantallaDeJugador(href);
  const primera = seccion.entradas.find((e) => !e.obras && !e.soloAdmin && e.href.startsWith("/") && puede(e.href)) ?? null;
  /* El rival, sólo si esta pantalla lo lee (la ruta cambia al ponerle las llaves). */
  const nombreRival = rival?.equipo && conRivalEnUrl(ruta, rival) !== ruta ? rival.equipo : "";
  const separador = <ChevronRight className="h-3 w-3 shrink-0 opacity-60" aria-hidden />;
  const enlace = "truncate hover:underline underline-offset-2";

  return (
    <nav aria-label="Estás en" className="flex min-w-0 items-center gap-1.5 truncate tracking-[0.2em]">
      {primera ? (
        <Link prefetch={false} href={primera.href} className={enlace}>
          {seccion.titulo}
        </Link>
      ) : (
        <span className="truncate">{seccion.titulo}</span>
      )}
      {separador}
      {puede(entrada.href) ? (
        <Link prefetch={false} href={entrada.href} className={enlace} aria-current={!pestana && !nombreRival ? "page" : undefined}>
          {entrada.label}
        </Link>
      ) : (
        <span className="truncate">{entrada.label}</span>
      )}
      {pestana && (
        <>
          {separador}
          <span className="truncate" aria-current={!nombreRival ? "page" : undefined}>
            {pestana}
          </span>
        </>
      )}
      {nombreRival && (
        <>
          {separador}
          <span className="truncate" aria-current="page">
            {nombreRival}
          </span>
        </>
      )}
    </nav>
  );
}

"use client";

/**
 * LLEVAR A LO NUEVO DE UNA IDEA DE X (22/11/2026, petición del analista:
 * «que el enlace me lleve exactamente a ver lo nuevo, no sólo a la sección»).
 *
 * Si la dirección acaba en `#x-idea-<id>`, espera a que ese elemento aparezca
 * (las pantallas cargan sus datos después: hasta 20 s), baja hasta él y lo
 * resalta unos segundos con un marco dorado. Si no aparece, no hace nada:
 * la pantalla ya está abierta en su pestaña. Ver lib/x-ideas.ts (`anclaDe`).
 *
 * Revisión 24/11/2026:
 * - También con un enlace dentro de la misma pantalla (otra pestaña u otro
 *   ancla): Next navega con pushState, que no avisa con `hashchange`, así que
 *   se mira la dirección cada 600 ms (comparar una cadena, nada más).
 * - Una sola búsqueda a la vez: la nueva cancela la anterior y quita su marco.
 */

import { useEffect } from "react";
import { aviso } from "@/lib/avisos";

const PLAZO_MS = 20_000;
const RESALTE_MS = 4_500;
const MIRA_MS = 600;

export function ResaltaAncla() {
  useEffect(() => {
    let reloj: number | undefined;
    let quitaMarco: (() => void) | null = null;
    let ultima = "";

    const corta = () => {
      window.clearTimeout(reloj);
      quitaMarco?.();
      quitaMarco = null;
    };

    const busca = () => {
      corta();
      const ancla = decodeURIComponent(window.location.hash.slice(1));

      if (!/^x-idea-[A-Za-z0-9_-]+$/.test(ancla)) return;

      const empezo = Date.now();

      const prueba = () => {
        const el = document.getElementById(ancla);

        if (!el) {
          if (Date.now() - empezo < PLAZO_MS) reloj = window.setTimeout(prueba, 400);
          /* 04/12/2026: antes no hacía nada y parecía que el enlace no llevaba a ningún sitio. */
          else aviso.info("Lo nuevo de esa idea no sale con lo que hay abierto (otro rival, jugador o filtro): la pantalla es ésta.");
          return;
        }

        /* Si lo nuevo está dentro de un bloque plegado (<details>), se despliega antes de bajar (23/11/2026). */
        for (let d = el.closest("details"); d; d = d.parentElement?.closest("details") ?? null) {
          if (!d.open) d.open = true;
        }

        el.scrollIntoView({ behavior: "smooth", block: "center" });

        const antes = { outline: el.style.outline, offset: el.style.outlineOffset, transition: el.style.transition };

        el.style.transition = "outline-color 0.6s ease";
        el.style.outline = "3px solid #C8A96B";
        el.style.outlineOffset = "4px";

        quitaMarco = () => {
          el.style.outline = antes.outline;
          el.style.outlineOffset = antes.offset;
          el.style.transition = antes.transition;
        };
        reloj = window.setTimeout(() => {
          quitaMarco?.();
          quitaMarco = null;
        }, RESALTE_MS);
      };

      prueba();
    };

    const mira = () => {
      const ahora = window.location.pathname + window.location.search + window.location.hash;
      if (ahora === ultima) return;
      ultima = ahora;
      busca();
    };

    mira();
    const vigia = window.setInterval(mira, MIRA_MS);
    window.addEventListener("hashchange", mira);

    return () => {
      window.clearInterval(vigia);
      window.removeEventListener("hashchange", mira);
      corta();
    };
  }, []);

  return null;
}

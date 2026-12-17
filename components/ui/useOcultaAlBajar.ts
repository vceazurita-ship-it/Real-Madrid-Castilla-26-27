"use client";

/*
| LOS FLOTANTES SE APARTAN AL BAJAR (17/12/2026, el analista: «la píldora
| "2 avisos" y el menú ⋮ tapan contenido en el móvil»). En pantallas estrechas,
| mientras se baja por la página se esconden; vuelven al subir, al parar
| (~0,9 s sin desplazarse) o al llegar arriba. En el ordenador no cambian.
*/

import { useEffect, useState } from "react";

export function useOcultaAlBajar(ancho = 640): boolean {
  const [oculto, setOculto] = useState(false);
  useEffect(() => {
    let ultimo = window.scrollY;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const mira = () => {
      const y = window.scrollY;
      if (window.innerWidth >= ancho || y < 80) {
        setOculto(false);
      } else if (y > ultimo + 4) {
        setOculto(true);
      } else if (y < ultimo - 4) {
        setOculto(false);
      }
      ultimo = y;
      clearTimeout(reloj);
      reloj = setTimeout(() => setOculto(false), 900);
    };
    window.addEventListener("scroll", mira, { passive: true });
    return () => {
      window.removeEventListener("scroll", mira);
      clearTimeout(reloj);
    };
  }, [ancho]);
  return oculto;
}

"use client";

/*
|--------------------------------------------------------------------------
| PESTAÑAS DE UNA PANTALLA DE ANÁLISIS (14/10/2026)
|--------------------------------------------------------------------------
|
| Las pantallas de análisis eran un único scroll de diez paneles: lo que se
| buscaba (la lista, el campo) quedaba a tres pantallazos. Ahora cada una se
| parte en pocas vistas con nombre de pregunta, y la elegida va en la
| dirección (`?vista=`) para que un enlace o un «atrás» vuelva a ella.
|
| `usePestanaUrl` lee la vista de la dirección (tras hidratar) y al cambiarla
| la reescribe sin recargar ni añadir historial.
*/

import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";

export type OpcionPestana<K extends string> = {
  clave: K;
  label: string;
  /** Nombre más corto para el móvil: así la tira cabe entera sin cortarse. */
  corto?: string;
  icono?: ComponentType<{ size?: number; className?: string }>;
  /** Un número pequeño al lado (cuántos goles, cuántas faltas). */
  cuenta?: number | string;
};

const EVENTO_PESTANA = "rmcf-pestana-url";

function suscribe(aviso: () => void) {
  window.addEventListener("popstate", aviso);
  window.addEventListener(EVENTO_PESTANA, aviso);

  return () => {
    window.removeEventListener("popstate", aviso);
    window.removeEventListener(EVENTO_PESTANA, aviso);
  };
}

/*
| La vista sale de la dirección, pero NO en el primer render: el servidor no la
| ve, y si el cliente la leía al montar (`useState` con función) pintaba otra
| vista que el HTML del servidor y React lanzaba el error #418 de hidratación
| (visto en /laboratorio/perdidas con un enlace `?vista=`). Con
| `useSyncExternalStore` el servidor y la hidratación usan `defecto` y, ya
| montado, se lee la dirección sin ningún `setState` en un efecto.
*/
export function usePestanaUrl<K extends string>(parametro: string, claves: readonly K[], defecto: K): [K, (k: K) => void] {
  const pedida = useSyncExternalStore(
    suscribe,
    () => new URLSearchParams(window.location.search).get(parametro) ?? "",
    () => "",
  );

  const valor: K = claves.includes(pedida as K) ? (pedida as K) : defecto;

  const cambia = (k: K) => {
    try {
      const url = new URL(window.location.href);

      if (k === defecto) url.searchParams.delete(parametro);
      else url.searchParams.set(parametro, k);

      window.history.replaceState(window.history.state, "", url);
    } catch {
      /* Sin dirección que tocar (pruebas, vista previa): no hay nada que avisar. */
    }

    window.dispatchEvent(new Event(EVENTO_PESTANA));
  };

  return [valor, cambia];
}

/**
 * La tira de pestañas. Pegada arriba al hacer scroll (`sticky`) para que se
 * pueda cambiar de vista desde el fondo de una lista larga.
 */
export function Pestanas<K extends string>({
  opciones,
  valor,
  onCambia,
  etiqueta,
  pegada = true,
  final,
  repartidas = false,
}: {
  opciones: OpcionPestana<K>[];
  valor: K;
  onCambia: (k: K) => void;
  etiqueta: string;
  pegada?: boolean;
  /** Algo al final de la tira, fuera del scroll (p. ej. un menú «Más»), 16/11/2026. */
  final?: ReactNode;
  /** 27/12/2026 (jueces, /abp-microciclo): en el móvil, todas del mismo ancho y sin desplazar (para tiras de dos o tres). */
  repartidas?: boolean;
}) {
  /*
  | EL DEGRADADO, SÓLO DONDE HAY PESTAÑAS ESCONDIDAS (30/10/2026). Iba fijo en
  | el borde derecho: al centrar la elegida a 390 px, «¿Cuánto peligro tiene?»
  | quedaba cortada por la izquierda sin ninguna señal. Se mide al hacer
  | scroll y al cambiar de tamaño (en sus avisos, nunca dentro del efecto).
  */
  const tira = useRef<HTMLDivElement>(null);
  const [bordes, setBordes] = useState({ izq: false, der: false });

  useEffect(() => {
    const el = tira.current;

    if (!el) return;

    const mide = () => {
      const izq = el.scrollLeft > 2;
      const der = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;

      setBordes((b) => (b.izq === izq && b.der === der ? b : { izq, der }));
    };

    el.addEventListener("scroll", mide, { passive: true });

    const vigia = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(mide);

    vigia?.observe(el);

    return () => {
      el.removeEventListener("scroll", mide);
      vigia?.disconnect();
    };
  }, []);

  const mascara =
    bordes.izq && bordes.der
      ? "max-md:pr-8 max-md:[mask-image:linear-gradient(to_right,transparent,#000_12%,#000_85%,transparent)]"
      : bordes.izq
        ? "max-md:[mask-image:linear-gradient(to_right,transparent,#000_12%)]"
        : bordes.der
          ? "max-md:pr-8 max-md:[mask-image:linear-gradient(to_right,#000_85%,transparent)]"
          : "";

  return (
    <div style={pegada ? { top: "var(--alto-cabecera, 0px)" } : undefined} className={`${pegada ? "sticky z-20 -mx-4 bg-[#0B0F14] px-4 py-2 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10" : ""}`}>
      <div className={final ? "flex min-w-0 items-stretch gap-1 border-b border-white/10" : undefined}>
      <div ref={tira} role="tablist" aria-label={etiqueta} className={`flex min-w-0 gap-1 overflow-x-auto scrollbar-none ${final ? "flex-1" : "border-b border-white/10"} ${mascara}`}>
        {opciones.map(({ clave, label, corto, icono: Icono, cuenta }) => {
          const activa = clave === valor;

          return (
            <button
              key={clave}
              type="button"
              role="tab"
              aria-selected={activa}
              /* La elegida, a la vista en el móvil (29/10/2026): abriendo con
                 ?vista=coding quedaba cortada fuera de la tira. Sólo se mueve
                 la tira, nunca la página. */
              ref={
                activa
                  ? (b) => {
                      const tira = b?.parentElement;

                      if (tira && tira.scrollWidth > tira.clientWidth) tira.scrollLeft = b.offsetLeft - (tira.clientWidth - b.offsetWidth) / 2;
                    }
                  : undefined
              }
              onClick={() => onCambia(clave)}
              /* El subrayado va en `style`: la regla `* { border-color }` de
                 globals.css gana a las clases `border-*`, así que con
                 `border-[#C8A96B]` / `border-transparent` todas las pestañas
                 salían con la misma raya gris y la elegida no se distinguía
                 (19/10/2026). */
              style={{ borderBottomColor: activa ? "var(--rmcf-gold-ink, #C8A96B)" : "transparent" }}
              className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-2.5 text-sm font-semibold transition sm:px-3.5 ${repartidas ? "max-sm:min-w-0 max-sm:flex-1 max-sm:shrink max-sm:justify-center max-sm:px-1" : ""} ${
                activa ? "text-white" : "text-white/50 hover:text-white/80"
              }`}
            >
              {Icono ? <Icono size={14} className={activa ? "text-[#C8A96B]" : ""} /> : null}
              {corto ? (
                <>
                  <span className="sm:hidden">{corto}</span>
                  <span className="hidden sm:inline">{label}</span>
                </>
              ) : (
                label
              )}
              {cuenta !== undefined ? (
                <span className={`rounded-full px-1.5 py-px text-[10px] tabular-nums ${activa ? "bg-[#C8A96B]/20 text-[#C8A96B]" : "bg-white/[0.06] text-white/45"}`}>{cuenta}</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {final}
      </div>
    </div>
  );
}

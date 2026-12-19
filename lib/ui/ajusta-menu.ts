/**
 * QUE UN MENÚ DESPLEGABLE NO SE SALGA DE LA PANTALLA (12/12/2026).
 *
 * El analista, en el portátil: «el botón de Más abre unas opciones que se
 * salen de mi pantalla». Los menús van con `absolute left-0` o `right-0`
 * fijo, pero el botón cambia de sitio según el ancho (la barra se parte en
 * líneas). Al abrir, se mide el panel y, si se sale por un lado, se pega al
 * otro; si es más alto que lo que queda de pantalla, se corta con scroll.
 *
 * Uso: `<details onToggle={(e) => ajustaMenu(e.currentTarget)}>`; el panel es
 * el primer hijo que no es el `<summary>`.
 */
/** Dónde acaba el menú lateral a la vista (0 si está cerrado o fuera, como en el móvil). */
export function bordeDelMenu(): number {
  const menu = document.querySelector<HTMLElement>("[data-menu-lateral]");
  if (!menu) return 0;
  const r = menu.getBoundingClientRect();
  return r.width > 0 && r.left <= 1 && r.right > 0 ? r.right : 0;
}

export function ajustaMenu(details: HTMLDetailsElement, margen = 8) {
  const panel = [...details.children].find((h) => h.tagName !== "SUMMARY") as HTMLElement | undefined;
  if (!panel) return;
  if (!details.open) {
    panel.style.removeProperty("left");
    panel.style.removeProperty("right");
    panel.style.removeProperty("max-height");
    panel.style.removeProperty("overflow-y");
    return;
  }
  panel.style.removeProperty("left");
  panel.style.removeProperty("right");
  const W = document.documentElement.clientWidth;
  /*
  | 19/12/2026 (el analista, en el portátil: «en Sesión de hoy, al pinchar en
  | Tarea, la ventana queda por debajo del menú de la izquierda»): el borde
  | izquierdo no es el de la ventana sino el de la página, donde acaba el menú
  | lateral (que va por encima, z-40). El `<main>` empieza en 0 (el menú va
  | encima, con un hueco), así que se mide el propio menú: `data-menu-lateral`.
  */
  const izq = bordeDelMenu() + margen;
  const r = panel.getBoundingClientRect();
  if (r.right > W - margen) {
    panel.style.left = "auto";
    panel.style.right = "0px";
  } else if (r.left < izq) {
    panel.style.left = "0px";
    panel.style.right = "auto";
  }
  /* Si aún así no cabe a lo ancho (botón en medio), se encaja contra el borde. */
  const r2 = panel.getBoundingClientRect();
  if (r2.right > W - margen) panel.style.right = `${r2.right - (W - margen)}px`;
  if (r2.left < izq) {
    /* `left` se mide desde el <details> (relative), no desde la ventana. */
    panel.style.left = `${izq - details.getBoundingClientRect().left}px`;
    panel.style.right = "auto";
  }
  const libre = window.innerHeight - panel.getBoundingClientRect().top - margen;
  if (libre > 160 && panel.scrollHeight > libre) {
    panel.style.maxHeight = `${libre}px`;
    panel.style.overflowY = "auto";
  }
}

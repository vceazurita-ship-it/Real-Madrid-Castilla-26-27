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
  const r = panel.getBoundingClientRect();
  if (r.right > W - margen) {
    panel.style.left = "auto";
    panel.style.right = "0px";
  } else if (r.left < margen) {
    panel.style.left = "0px";
    panel.style.right = "auto";
  }
  /* Si aún así no cabe a lo ancho (botón en medio), se encaja contra el borde. */
  const r2 = panel.getBoundingClientRect();
  if (r2.right > W - margen) panel.style.right = `${r2.right - (W - margen)}px`;
  if (r2.left < margen) panel.style.left = `${margen - r2.left}px`;
  const libre = window.innerHeight - panel.getBoundingClientRect().top - margen;
  if (libre > 160 && panel.scrollHeight > libre) {
    panel.style.maxHeight = `${libre}px`;
    panel.style.overflowY = "auto";
  }
}

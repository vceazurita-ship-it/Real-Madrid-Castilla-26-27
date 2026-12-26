/**
 * «Dictado por voz»: encendido por defecto, se apaga por aparato (localStorage,
 * como el tema `rmcf-theme`). Lo leen el micro de los campos
 * (components/ui/DictadoGlobal.tsx) y su fila del menú ⋮ (BotonDictado.tsx).
 */

export const CLAVE_DICTADO = "rmcf-dictado";
const EVENTO = "rmcf-dictado-cambia";
/* Sin almacenamiento (modo privado), la elección vale para esta pestaña. */
let enMemoria: boolean | null = null;

export function dictadoEncendido(): boolean {
  try {
    return localStorage.getItem(CLAVE_DICTADO) !== "no";
  } catch {
    return enMemoria ?? true;
  }
}

export function ponDictado(encendido: boolean) {
  enMemoria = encendido;
  try {
    if (encendido) localStorage.removeItem(CLAVE_DICTADO);
    else localStorage.setItem(CLAVE_DICTADO, "no");
  } catch {
    /* queda en memoria */
  }
  window.dispatchEvent(new Event(EVENTO));
}

/** Para useSyncExternalStore: cambia en esta pestaña y en las demás. */
export function suscribeDictado(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener("storage", aviso);
  };
}

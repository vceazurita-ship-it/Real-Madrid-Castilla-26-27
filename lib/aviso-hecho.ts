"use client";

/**
 * EL AVISO DE «YA ESTÁ» (29/10/2026).
 *
 * Lo pidió el analista: cualquier trabajo largo se lanza, se sigue con otra
 * cosa y, al terminar, sale un aviso —donde se esté de la app— sin tener que
 * volver a la pantalla a mirar. Un toast con estilo y, si la pestaña no está
 * a la vista y el navegador lo permite, la notificación del sistema.
 *
 * `avisaHecho` es para quien termine algo en el navegador o vea terminar un
 * encargo del ordenador del club (components/ui/AvisoEncargos.tsx).
 */

import { toast } from "sonner";

import { ponEnPildora } from "@/lib/avisos-pildora";

export type AvisoHecho = {
  titulo: string;
  texto?: string;
  ok: boolean;
  /** A dónde lleva «Ver». */
  href?: string;
  /** Para no repetir el mismo aviso en dos pestañas. */
  clave?: string;
  /**
   * Un botón propio en vez de «Ver» (02/11/2026): «Reintentar» un envío que
   * ha fallado o «Abrir WhatsApp» cuando ya están los enlaces.
   */
  accion?: { label: string; onClick: () => void };
  /**
   * Para un aviso que no responde a nada que se acabe de hacer (05/12/2026,
   * jueces de la portada): abajo, sin tapar la cabecera, y que se vaya solo
   * antes. Si no se dice, arriba y 15 s, como siempre.
   */
  discreto?: boolean;
  /**
   * 06/12/2026 (segunda vuelta de expertos: los avisos flotantes tapaban
   * contenido en casi todas las pantallas): en vez de tarjeta, a la píldora
   * de abajo a la izquierda (lib/avisos-pildora.ts), que se despliega al
   * tocarla. Con la pestaña escondida sigue saliendo la notificación del sistema.
   */
  enPildora?: boolean;
};

const YA = "rmcf-avisado:";

function yaAvisado(clave: string) {
  try {
    if (localStorage.getItem(YA + clave)) return true;

    localStorage.setItem(YA + clave, String(Date.now()));
  } catch {}

  return false;
}

/** ¿Ya se enseñó este aviso en este aparato? Sin apuntarlo (04/12/2026, avisos de clips). */
export function avisoVisto(clave: string) {
  try {
    return Boolean(localStorage.getItem(YA + clave));
  } catch {
    return false;
  }
}

/** Lo apunta como visto: no vuelve a salir en este aparato. */
export function marcaAvisoVisto(clave: string) {
  try {
    localStorage.setItem(YA + clave, String(Date.now()));
  } catch {}
}

/** Pide permiso para la notificación del sistema (sólo si aún no se ha contestado). */
export function pidePermisoAvisos() {
  if (typeof Notification !== "undefined" && Notification.permission === "default") {
    void Notification.requestPermission().catch(() => undefined);
  }
}

async function delSistema({ titulo, texto, href, clave }: AvisoHecho) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

  const opciones = { body: texto ?? "", icon: "/logo.png", badge: "/logo.png", tag: clave ?? titulo, data: { url: href ?? "/" } };

  try {
    const registro = await navigator.serviceWorker?.getRegistration();

    if (registro) await registro.showNotification(titulo, opciones);
    else new Notification(titulo, opciones);
  } catch {}
}

export function avisaHecho(aviso: AvisoHecho) {
  if (aviso.clave && yaAvisado(aviso.clave)) return;

  if (aviso.enPildora) {
    ponEnPildora({
      id: aviso.clave ?? `${aviso.titulo}|${aviso.texto ?? ""}`,
      titulo: aviso.titulo,
      texto: aviso.texto,
      href: aviso.href,
      tono: aviso.ok ? "ok" : "error",
    });

    if (document.visibilityState !== "visible") void delSistema(aviso);

    return;
  }

  (aviso.ok ? toast.success : toast.error)(aviso.titulo, {
    description: aviso.texto,
    duration: aviso.discreto ? 6_000 : 15_000,
    ...(aviso.discreto ? { position: "bottom-center" as const } : {}),
    ...(aviso.accion
      ? { action: aviso.accion }
      : aviso.href
      ? {
          action: {
            label: "Ver",
            onClick: () => {
              window.location.href = aviso.href!;
            },
          },
        }
      : {}),
  });

  navigator.vibrate?.(200);

  if (document.visibilityState !== "visible") void delSistema(aviso);
}

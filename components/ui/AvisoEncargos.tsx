"use client";

/**
 * AVISO AL TERMINAR LOS ENCARGOS DEL ORDENADOR DEL CLUB (29/10/2026).
 *
 * Los botones de Ajustes (quiniela, BeSoccer, Wyscout, carpeta, análisis del
 * partido y del entrenamiento) los hace el vigía y pueden tardar horas. Antes
 * había que volver a Ajustes a mirar; ahora este vigilante, montado en toda la
 * app para el administrador, mira el documento de encargos y, cuando uno pasa
 * de en marcha a hecho, avisa estés donde estés (`avisaHecho`).
 *
 * Mira cada 20 s mientras hay algo pedido o en marcha y cada 2 min si no.
 *
 * 02/12/2026 (el analista, montando los vídeos de Keita y Marco Siverio: «me
 * debería avisar»): con la pestaña escondida también mira, cada minuto, mientras
 * haya algo en marcha (si no, nada: al volver mira en el acto); y el aviso sale
 * cuando cambia `hechoEn`, aunque el siguiente encargo de la cola ya haya
 * empezado (antes, Keita hecho + Marco empezando entre dos miradas = sin aviso).
 */

import { useEffect, useRef } from "react";

import { useAdmin } from "@/hooks/useAdmin";
import { avisaHecho, pidePermisoAvisos } from "@/lib/aviso-hecho";
import { TAREAS, estadoEncargo, type Mantenimiento, type Tarea } from "@/lib/mantenimiento";

const NOMBRE: Record<Tarea, string> = {
  quiniela: "Resultados de la quiniela",
  rivales: "Jornada de BeSoccer",
  wyscout: "Datos de Wyscout",
  carpeta: "Carpeta de análisis del rival",
  partido: "Análisis del partido",
  entreno: "Análisis de entrenamiento",
  opta: "Datos de Opta",
  x: "Ideas desde X",
  "x-idea": "Idea de X en la app",
  "hudl-clips": "Clips de Hudl de los rivales",
  "clips-video": "Vídeos editados del Laboratorio",
};

export function AvisoEncargos() {
  const { admin } = useAdmin();

  /* Lo que estaba pedido o en marcha la última vez que se miró. */
  const activos = useRef<Set<Tarea>>(new Set());

  const visto = useRef(false);

  /* Lo que se ha visto en marcha y aún no se ha avisado, y el último `hechoEn` de cada encargo. */
  const pendientes = useRef<Set<Tarea>>(new Set());
  const ultimoHecho = useRef<Map<Tarea, string>>(new Map());

  useEffect(() => {
    if (!admin) return;

    let parado = false;
    let reloj: number | undefined;
    /* Una sola vuelta viva (03/12/2026, revisión): volver a la pestaña con una petición en vuelo abría un segundo bucle. */
    let vuelta = 0;

    const mira = async () => {
      window.clearTimeout(reloj);

      if (parado) return;

      const mia = ++vuelta;

      let hayActivos = activos.current.size > 0;

      const aLaVista = document.visibilityState === "visible";

      if (aLaVista || hayActivos) {
        try {
          const r = await fetch("/api/mantenimiento", { cache: "no-store" });
          const leido = (await r.json()) as { ok?: boolean; estado?: Mantenimiento };

          if (leido.ok && leido.estado) {
            const ahora = new Set<Tarea>();

            for (const tarea of TAREAS) {
              const encargo = leido.estado[tarea];
              const estado = estadoEncargo(tarea, encargo);

              const activo = estado === "pedido" || estado === "en-marcha";
              const hecho = encargo?.hechoEn ?? "";
              const nuevoHecho = visto.current && hecho !== "" && hecho !== (ultimoHecho.current.get(tarea) ?? "");

              if (hecho) ultimoHecho.current.set(tarea, hecho);
              if (activo) ahora.add(tarea);

              if (nuevoHecho && encargo && pendientes.current.has(tarea)) {
                /* Si sigue activo es el siguiente de la cola: se sigue vigilando. */
                if (!activo) pendientes.current.delete(tarea);
                avisaHecho({
                  titulo: encargo.ok === false ? `${NOMBRE[tarea]}: no ha salido` : `${NOMBRE[tarea]}: hecho`,
                  texto: encargo.resultado?.replace(/^RESUMEN:\s*/i, "").slice(0, 160),
                  ok: encargo.ok !== false,
                  /* 22/11/2026: una idea de X que ha salido lleva a verla (la pantalla, su pestaña y el elemento resaltado). */
                  /* 29/11/2026: y un vídeo editado del Laboratorio, a su sección. */
                  href: (tarea === "x-idea" || tarea === "clips-video") && encargo.ok !== false && encargo.enlace?.startsWith("/") && !encargo.enlace.startsWith("//") ? encargo.enlace : "/ajustes",
                  clave: `${tarea}:${encargo.hechoEn}`,
                });
              }

              if (activo) pendientes.current.add(tarea);
              else if (!nuevoHecho) pendientes.current.delete(tarea);
            }

            /* Algo recién lanzado: es el momento de pedir el aviso del sistema. */
            if (ahora.size > activos.current.size) pidePermisoAvisos();

            activos.current = ahora;
            visto.current = true;
            hayActivos = ahora.size > 0;
          }
        } catch {}
      }

      /* Otra vuelta empezó mientras ésta esperaba: la reprograma ella. */
      if (mia !== vuelta || parado) return;

      /* Escondida y sin nada en marcha, no se mira: al volver a la pestaña, sí. */
      if (!aLaVista && !hayActivos) return;

      reloj = window.setTimeout(mira, !aLaVista ? 60_000 : hayActivos ? 20_000 : 120_000);
    };

    const alVolver = () => document.visibilityState === "visible" && void mira();

    void mira();
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      parado = true;
      window.clearTimeout(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [admin]);

  return null;
}

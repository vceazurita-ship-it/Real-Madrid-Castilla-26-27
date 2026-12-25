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
 *
 * 04/12/2026 (el analista: «no sé cuándo y cómo me avisa en los cambios del
 * clip rivales cuando tiene que volver a montar»): los vídeos editados del
 * Laboratorio avisan por vídeo, no por encargo. Al entrar, y cada vez que el
 * ordenador del club acaba un montaje, se leen los avisos de
 * `opta:clips-avisos` (lib/clips-avisos.ts): lo PENDIENTE de montar y lo
 * recién MONTADO o que no ha salido, cada estado una sola vez por aparato.
 * Los correos salen de /api/opta/clips-edicion y de scripts/clips-montaje.mjs.
 *
 * 06/12/2026 (segunda vuelta de expertos: «Pendiente de volver a montar… te
 * aviso por correo» tapaba cabeceras y tarjetas): todo lo que avisa este
 * vigilante va a la píldora de abajo a la izquierda (PildoraAvisos), que se
 * despliega al tocarla. El vigilante no cambia: mismas vueltas, mismas claves.
 */

import { useEffect, useRef } from "react";

import { PildoraAvisos } from "@/components/ui/PildoraAvisos";
import { useAdmin } from "@/hooks/useAdmin";
import { avisaHecho, avisoVisto, marcaAvisoVisto, pidePermisoAvisos } from "@/lib/aviso-hecho";
import { ponEnPildora } from "@/lib/avisos-pildora";
import { avisosParaVer, normalizaDocAvisos, pantallaDe, textoAviso } from "@/lib/clips-avisos";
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

/**
 * Los avisos de los vídeos editados que aún no se han visto en este aparato.
 * Devuelve cuántos acabados ha enseñado (para no repetir el aviso genérico).
 */
async function revisaClips(): Promise<number> {
  try {
    const r = await fetch("/api/opta/clips-edicion?avisos=1", { cache: "no-store" });
    const j = (await r.json()) as { ok?: boolean; avisos?: unknown };
    if (!r.ok || !j.ok) return 0;
    const { pendientes, acabados } = avisosParaVer(normalizaDocAvisos(j.avisos), Date.now());
    const nuevosPend = pendientes.filter((a) => !avisoVisto(a.visto));
    const nuevosAcab = acabados.filter((a) => !avisoVisto(a.visto));

    if (nuevosAcab.length) {
      const fallos = nuevosAcab.filter((a) => a.estado === "fallo").length;
      nuevosAcab.forEach((a) => marcaAvisoVisto(a.visto));
      avisaHecho({
        titulo: fallos
          ? `Vídeos editados: ${fallos === nuevosAcab.length ? "no han salido" : `${nuevosAcab.length - fallos} montados, ${fallos} sin salir`}`
          : nuevosAcab.length === 1
          ? "Vídeo editado: montado"
          : `Vídeos editados: ${nuevosAcab.length} montados`,
        texto: textoAviso(nuevosAcab),
        ok: !fallos,
        href: pantallaDe(nuevosAcab),
        enPildora: true,
      });
    }

    if (nuevosPend.length) {
      nuevosPend.forEach((a) => marcaAvisoVisto(a.visto));
      ponEnPildora({
        id: `clips-pendientes:${nuevosPend.map((a) => a.visto).join(",")}`,
        titulo: nuevosPend.length === 1 ? "Pendiente de volver a montar" : `${nuevosPend.length} vídeos pendientes de volver a montar`,
        texto: `${textoAviso(nuevosPend)}. ${
          nuevosPend.some((a) => a.intentoEn)
            ? `El ordenador del club no ha podido: ${nuevosPend.find((a) => a.intentoEn)?.texto ?? "sin Opta"}. Vuelve a pulsar «Volver a montar» cuando esté.`
            : "Los monta el ordenador del club (hace falta el Chrome de Opta abierto); te aviso aquí al acabar (y por correo si «Clips» está activo en Ajustes → Correos automáticos)."
        }`,
        href: pantallaDe(nuevosPend),
        tono: "aviso",
      });
    }

    return nuevosAcab.length;
  } catch {
    return 0;
  }
}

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

              /* Los vídeos editados avisan por vídeo; si no hay nada que contar por vídeo, el aviso de siempre. */
              if (nuevoHecho && encargo && tarea === "clips-video") {
                const vigilado = pendientes.current.has(tarea);
                if (!activo) pendientes.current.delete(tarea);
                const generico = {
                  titulo: encargo.ok === false ? `${NOMBRE[tarea]}: no ha salido` : `${NOMBRE[tarea]}: hecho`,
                  texto: encargo.resultado?.replace(/^RESUMEN:\s*/i, "").slice(0, 160),
                  ok: encargo.ok !== false,
                  href: encargo.ok !== false && encargo.enlace?.startsWith("/") && !encargo.enlace.startsWith("//") ? encargo.enlace : "/ajustes",
                  clave: `${tarea}:${encargo.hechoEn}`,
                  enPildora: true,
                };
                void revisaClips().then((n) => {
                  if (!n && vigilado) avisaHecho(generico);
                });
              } else if (nuevoHecho && encargo && pendientes.current.has(tarea)) {
                /* Si sigue activo es el siguiente de la cola: se sigue vigilando. */
                if (!activo) pendientes.current.delete(tarea);
                avisaHecho({
                  titulo: encargo.ok === false ? `${NOMBRE[tarea]}: no ha salido` : `${NOMBRE[tarea]}: hecho`,
                  texto: encargo.resultado?.replace(/^RESUMEN:\s*/i, "").slice(0, 160),
                  ok: encargo.ok !== false,
                  /* 22/11/2026: una idea de X que ha salido lleva a verla (la pantalla, su pestaña y el elemento resaltado). */
                  href: tarea === "x-idea" && encargo.ok !== false && encargo.enlace?.startsWith("/") && !encargo.enlace.startsWith("//") ? encargo.enlace : "/ajustes",
                  clave: `${tarea}:${encargo.hechoEn}`,
                  enPildora: true,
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

    /* Al entrar: lo pendiente de montar y lo recién montado que aún no se ha visto. */
    void revisaClips();
    void mira();
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      parado = true;
      window.clearTimeout(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [admin]);

  /* 06/12/2026: los avisos de aquí (y los de análisis externos de ABP) van a la píldora de abajo a la izquierda, sin tapar contenido. */
  return admin ? <PildoraAvisos /> : null;
}

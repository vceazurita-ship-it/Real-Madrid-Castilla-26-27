"use client";

/**
 * MIS TAREAS, PARA CUALQUIER PIEZA DE LA APP (31/10/2026).
 *
 * Los dos documentos de la agenda (`lib/portada/mis-tareas.ts`) y los días con
 * sesión de la hoja de registro. Lo usan la pestaña «Mis tareas» de la portada
 * y el aviso de pendientes del layout; como pueden estar montados a la vez,
 * cada uno avisa al otro (`EVENTO_CAMBIO`) cuando lo suyo queda guardado, y
 * el otro relee: así no se pisan con una versión vieja.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { loadRegistro, type RegistroTarea } from "@/lib/abp/registro";
import { traeJson } from "@/lib/hojaCsv";
import type { FilaPlan, RastrosServidor, RastrosTareas } from "@/lib/portada/tareas-auto";
import {
  CLAVE_HECHAS,
  CLAVE_PROPIAS,
  EVENTO_CAMBIO,
  HECHAS_VACIAS,
  KIND_AGENDA,
  PROPIAS_VACIAS,
  normalizaPropias,
  sesionesDeRegistro,
  type DocPropias,
  type Hechas,
} from "@/lib/portada/mis-tareas";

/* Una lectura de la hoja por pestaña: la portada y el aviso comparten esta. */
let registroEnCamino: Promise<RegistroTarea[] | null> | null = null;

function cargaRegistro() {
  registroEnCamino ??= loadRegistro()
    .then((r) => r.tareas)
    .catch(() => {
      registroEnCamino = null;

      return null;
    });

  return registroEnCamino;
}

/*
| Las pruebas de lo hecho (29/11/2026, `lib/portada/tareas-auto.ts`): el
| resumen del servidor (unos KB, `/api/mis-tareas/rastros`, sólo admin) y la
| hoja RIVALES, que la portada ya pide por `traeJson`. Una vez por pestaña y,
| como mucho, cada cinco minutos.
*/
const VIDA_RASTROS = 5 * 60_000;

let rastrosEnCamino: { en: number; promesa: Promise<Omit<RastrosTareas, "registro"> | null> } | null = null;

function cargaRastros() {
  if (rastrosEnCamino && Date.now() - rastrosEnCamino.en < VIDA_RASTROS) return rastrosEnCamino.promesa;

  const servidor = fetch("/api/mis-tareas/rastros", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<RastrosServidor | null>) : null))
    .catch(() => null);

  const rivales = traeJson<unknown>("/api/rivals?action=rivales")
    .then((d) => (Array.isArray(d) ? (d as FilaPlan[]) : null))
    .catch(() => null);

  const promesa = Promise.all([servidor, rivales]).then(([s, rivales]) => (s || rivales ? { ...(s ?? {}), rivales } : null));

  rastrosEnCamino = { en: Date.now(), promesa };

  return promesa;
}

/**
 * Los días con sesión según la hoja de registro de tareas. `null` mientras
 * llega o si no llega (a los 12 s se deja de esperar): entonces la agenda
 * supone la semana de siempre.
 *
 * Y, desde el 29/11/2026, `rastros`: las pruebas de lo hecho, para que las
 * tareas se marquen solas. `listo` espera también por ellas (el aviso no
 * debe enseñar como pendiente lo que la regla ya da por hecho).
 */
export function useSesionesDelMicro(activo = true) {
  const [registro, setRegistro] = useState<RegistroTarea[] | null>(null);
  const [servidor, setServidor] = useState<Omit<RastrosTareas, "registro"> | null>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    if (!activo) return;

    let vivo = true;

    const reloj = setTimeout(() => vivo && setListo(true), 12_000);

    void Promise.all([
      cargaRegistro().then((r) => {
        if (vivo) setRegistro(r);
      }),
      cargaRastros().then((r) => {
        if (vivo) setServidor(r);
      }),
    ]).then(() => {
      clearTimeout(reloj);

      if (vivo) setListo(true);
    });

    return () => {
      vivo = false;
      clearTimeout(reloj);
    };
  }, [activo]);

  const sesiones = useMemo(() => (registro ? sesionesDeRegistro(registro) : null), [registro]);

  const rastros = useMemo<RastrosTareas | null>(() => (registro || servidor ? { ...(servidor ?? {}), registro } : null), [registro, servidor]);

  return { sesiones, listo, rastros };
}

export function useMisTareas() {
  const h = useRemoteDoc<Hechas>({ key: CLAVE_HECHAS, kind: KIND_AGENDA, fallback: HECHAS_VACIAS });
  const p = useRemoteDoc<DocPropias>({ key: CLAVE_PROPIAS, kind: KIND_AGENDA, fallback: PROPIAS_VACIAS });

  const doc = useMemo(() => normalizaPropias(p.value), [p.value]);

  const yo = useId();

  /* 0 nada; 1 cambiado por mí; 2 ya en la cola. Al quedar guardado, se avisa. */
  const avisar = useRef(0);

  const { reload: releeH } = h;
  const { reload: releeP } = p;

  useEffect(() => {
    const otro = (e: Event) => {
      if ((e as CustomEvent<string>).detail === yo) return;

      releeH();
      releeP();
    };

    window.addEventListener(EVENTO_CAMBIO, otro);

    return () => window.removeEventListener(EVENTO_CAMBIO, otro);
  }, [yo, releeH, releeP]);

  const pendiente = h.sinGuardar || p.sinGuardar;

  useEffect(() => {
    if (avisar.current === 1 && pendiente) avisar.current = 2;

    if (avisar.current === 2 && !pendiente) {
      avisar.current = 0;
      window.dispatchEvent(new CustomEvent(EVENTO_CAMBIO, { detail: yo }));
    }
  }, [pendiente, yo]);

  const { setValue: ponHechas } = h;
  const { setValue: ponDoc } = p;

  const cambiaHechas = useCallback(
    (f: (actual: Hechas) => Hechas) => {
      avisar.current = 1;
      ponHechas((actual) => f(actual ?? HECHAS_VACIAS));
    },
    [ponHechas],
  );

  const cambiaDoc = useCallback(
    (f: (actual: DocPropias) => DocPropias) => {
      avisar.current = 1;
      ponDoc((actual) => f(normalizaPropias(actual)));
    },
    [ponDoc],
  );

  return {
    hechas: h.value ?? HECHAS_VACIAS,
    doc,
    cambiaHechas,
    cambiaDoc,
    cargando: h.status === "loading" || p.status === "loading",
    guardando: pendiente || h.status === "saving" || p.status === "saving",
    error: h.status === "error" || p.status === "error",
  };
}

"use client";

/*
|--------------------------------------------------------------------------
| EL RIVAL, ANTES QUE LA HOJA (14/12/2026, jueces de la ronda del área rival)
|--------------------------------------------------------------------------
|
| «Cómo juega», «Sus jugadores en vídeo» y «Sus centros» esperaban a la hoja
| RIVALES (`/api/rivals?action=rivales`) para saber siquiera a quién se mira:
| con el servidor recién levantado eso son 30-70 s de esqueleto. Lo esencial
| —quién es el rival— llega antes por dos sitios ligeros:
|
| 1. `?equipo=` de la dirección (la tira de accesos lo pone siempre);
| 2. el próximo partido del calendario de BeSoccer (`castilla:calendario`,
|    un documento pequeño con copia en el aparato).
|
| Con eso la pantalla pinta escudo, nombre, jornada y los bloques que salen de
| Wyscout y Opta, y la hoja completa el resto cuando llegue.
*/

import { useMemo, useSyncExternalStore } from "react";

import { useAhora, useCalendario } from "@/hooks/useCalendario";
import { proximoPartido } from "@/lib/castilla/calendario";
import { nombreEquipo } from "@/lib/equipos";

const suscribeNada = () => () => {};
const leeEquipo = () => new URLSearchParams(window.location.search).get("equipo") ?? "";
/* `?rival=<ID>` sin nombre: el enlace pide otro partido que sólo sabe la hoja; el calendario no vale. */
const leeSoloId = () => {
  const q = new URLSearchParams(window.location.search);

  return q.has("rival") && !q.get("equipo");
};
const sinEquipo = () => "";
const noSoloId = () => false;

export type RivalRapido = {
  /** El nombre del rival, o "" si todavía no se sabe. */
  equipo: string;
  /** De dónde sale: la dirección o el calendario. */
  origen: "enlace" | "calendario" | "";
  /** Nuestra jornada contra él, si sale del calendario. */
  jornada: number | null;
  /** «casa» o «fuera», si sale del calendario. */
  lado: "casa" | "fuera" | null;
  /** «2026-12-20T18:45», tal cual BeSoccer, si sale del calendario. */
  cuando: string;
};

export function useRivalRapido(): RivalRapido {
  const enlazado = useSyncExternalStore(suscribeNada, leeEquipo, sinEquipo);
  const soloId = useSyncExternalStore(suscribeNada, leeSoloId, noSoloId);
  const { partidos } = useCalendario();
  const ahora = useAhora();

  return useMemo(() => {
    const proximo = proximoPartido(partidos, ahora);

    if (enlazado) {
      const delCalendario = proximo && nombreEquipo(proximo.rival).toLowerCase() === nombreEquipo(enlazado).toLowerCase() ? proximo : null;

      return {
        equipo: enlazado,
        origen: "enlace",
        jornada: delCalendario?.jornada ?? null,
        lado: delCalendario?.lado ?? null,
        cuando: delCalendario?.cuando ?? "",
      };
    }

    if (!proximo || soloId) return { equipo: "", origen: "", jornada: null, lado: null, cuando: "" };

    return {
      equipo: nombreEquipo(proximo.rival),
      origen: "calendario",
      jornada: proximo.jornada || null,
      lado: proximo.lado,
      cuando: proximo.cuando,
    };
  }, [enlazado, soloId, partidos, ahora]);
}

export default useRivalRapido;

"use client";

/**
 * «Este es el ordenador principal» (31/10/2026): se marca en el ordenador del
 * club, donde corre el vigía y están las grabaciones tácticas. Se guarda en
 * este navegador; en los demás aparatos sigue apagado.
 */

import { HardDrive } from "lucide-react";
import { toast } from "sonner";

import { FilaInterruptor } from "@/components/ajustes/Interruptores";
import { marcaOrdenadorPrincipal, useOrdenadorPrincipal } from "@/hooks/useOrdenadorPrincipal";

export function InterruptorOrdenadorPrincipal() {
  const principal = useOrdenadorPrincipal();

  const cambia = () => {
    marcaOrdenadorPrincipal(!principal);

    toast.success(
      !principal
        ? "Este navegador queda como el del ordenador principal"
        : "Este navegador ya no es el del ordenador principal",
    );
  };

  /* 25/12/2026: fila del kit dentro del bloque «Este aparato» de Ajustes → Automático y correos. */
  return (
    <FilaInterruptor
      icono={<HardDrive size={15} className="shrink-0 text-[#C8A96B]" aria-hidden />}
      titulo="Este es el ordenador principal"
      linea={principal ? "Encendido en este navegador: Vídeo Análisis enseña «Grabación táctica»." : "Apagado en este navegador."}
      info="El del club, donde están las grabaciones tácticas de los partidos. Encendido, Vídeo Análisis de Partidos enseña el botón «Grabación táctica», que abre el vídeo en el reproductor de este ordenador. Se recuerda sólo en este navegador."
      encendido={principal}
      onCambia={cambia}
    />
  );
}

export default InterruptorOrdenadorPrincipal;

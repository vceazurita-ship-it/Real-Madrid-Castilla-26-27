"use client";

import { Mic, MicOff } from "lucide-react";
import { useSyncExternalStore } from "react";

import { ItemMenuFlotante } from "@/components/ui/MenuFlotante";
import { aviso } from "@/lib/avisos";
import { dictadoEncendido, ponDictado, suscribeDictado } from "@/lib/dictado/preferencia";

/**
 * «Dictado por voz» en el menú ⋮ de herramientas (26/12/2026): enciende o
 * apaga el micro que sale junto a cada campo de texto (DictadoGlobal.tsx).
 * Encendido por defecto; la elección se guarda en este aparato. Está aquí y
 * no en Ajustes porque Ajustes es sólo del administrador.
 */
export function BotonDictado() {
  const encendido = useSyncExternalStore(suscribeDictado, dictadoEncendido, () => true);

  return (
    <ItemMenuFlotante
      icono={encendido ? <Mic className="h-4 w-4" aria-hidden /> : <MicOff className="h-4 w-4" aria-hidden />}
      titulo={encendido ? "Dictado por voz: sí" : "Dictado por voz: no"}
      pista={encendido ? "Micro junto a cada campo de texto · tocar para quitarlo" : "Tocar para poner el micro en los campos de texto"}
      onClick={() => {
        ponDictado(!encendido);
        if (!encendido) aviso.exito("Dictado por voz puesto", "Toca un campo de texto y sale el micro al lado.");
      }}
    />
  );
}

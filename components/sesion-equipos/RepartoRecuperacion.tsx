"use client";

/*
| EL REPARTO MD+1 / MD+2 QUE LLEGA DE /training (02/01/2027, idea de X
| 2126262767661289537-1). Con «?reparto=md» en la dirección se lee (sólo
| lectura) `training:recuperacion` y, si hay envío para la fecha de la sesión,
| se ofrece crear una tarea con los tres equipos (Recupera, Sesión completa,
| Compensa). Quien la crea es la pantalla, con su `cambiaSesion` de siempre
| (entra en deshacer y en el autoguardado).
*/

import { useEffect, useState } from "react";
import { X } from "lucide-react";

import { ESTADO, Pastilla } from "@/components/ui/kit";
import { tareaDeReparto, type ResultadoReparto } from "@/lib/sesion-equipos/reparto-recuperacion";
import type { SesionEquipos } from "@/lib/sesion-equipos/modelo";
import { CLAVE_DOC_RECUPERACION, GRUPOS, type DocRecuperacion, type EnvioReparto } from "@/lib/training/recuperacion";

export function RepartoRecuperacion({ fecha, sesion, onCrear }: { fecha: string | null; sesion: SesionEquipos | null; onCrear: (r: ResultadoReparto) => void }) {
  const [pedido, setPedido] = useState(false);
  const [envio, setEnvio] = useState<EnvioReparto | null>(null);
  const [cerrado, setCerrado] = useState(false);

  /* La dirección se lee tras montar: en el servidor no la hay. */
  useEffect(() => {
    const id = setTimeout(() => setPedido(new URLSearchParams(window.location.search).get("reparto") === "md"), 0);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!pedido || !fecha) return;
    let vivo = true;
    fetch(`/api/docs?key=${encodeURIComponent(CLAVE_DOC_RECUPERACION)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((r: { data?: DocRecuperacion | null }) => {
        if (vivo) setEnvio(r?.data?.dias?.[fecha]?.envio ?? null);
      })
      .catch(() => {
        if (vivo) setEnvio(null);
      });
    return () => {
      vivo = false;
    };
  }, [pedido, fecha]);

  if (!pedido || cerrado || !envio) return null;

  const cuenta = GRUPOS.map((g) => `${envio.grupos[g.k]?.length ?? 0} ${g.k === "recupera" ? "recuperan" : g.k === "compensa" ? "compensan" : "completa"}`).join(" · ");

  return (
    <div className="mt-4 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.06] p-3">
      <Pastilla color={ESTADO.bajo}>Reparto {envio.md} de Disponibilidad</Pastilla>
      <span className="min-w-0 text-sm font-semibold text-white">{cuenta}</span>
      <span className="ml-auto flex items-center gap-2">
        {sesion ? (
          <button
            type="button"
            onClick={() => {
              onCrear(tareaDeReparto(envio, sesion.jugadores));
              setCerrado(true);
            }}
            className="inline-flex min-h-[36px] items-center rounded-xl bg-[#C8A96B] px-3 text-xs font-semibold text-[#0B0F14] transition hover:bg-[#d8bd85]"
          >
            Crear la tarea con los tres grupos
          </button>
        ) : (
          <span className="text-xs text-white/60">Crea la sesión del día y se podrá volcar aquí.</span>
        )}
        <button type="button" aria-label="Cerrar el aviso del reparto" onClick={() => setCerrado(true)} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/50 hover:text-white">
          <X size={15} />
        </button>
      </span>
    </div>
  );
}
